/**
 * CMS Integration Routes — /api/cms
 *
 * Manages CMS connections per site and allows pushing SEO fixes
 * directly to connected CMS platforms (WordPress, Shopify, Webflow).
 */

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { all, get, run } = require('../db');
const auth = require('../middleware/auth');
const cms = require('../services/cms');

const router = express.Router();

// All routes require authentication
router.use(auth);

// ──────────────────────────────────────────
// Platform Discovery
// ──────────────────────────────────────────

/**
 * GET /api/cms/platforms
 * List available CMS platforms and their configuration fields.
 */
router.get('/platforms', (req, res) => {
  res.json({ platforms: cms.listPlatforms() });
});

// ──────────────────────────────────────────
// Connection Management
// ──────────────────────────────────────────

/**
 * GET /api/cms/sites/:siteId/connections
 * List all CMS connections for a site.
 */
router.get('/sites/:siteId/connections', (req, res) => {
  try {
    const { siteId } = req.params;

    // Verify ownership
    const site = get('SELECT * FROM sites WHERE id = ? AND user_id = ?', [siteId, req.user.id]);
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const connections = all('SELECT * FROM cms_connections WHERE site_id = ? ORDER BY created_at DESC', [siteId]);

    // Strip credentials from response
    const safe = connections.map(c => ({
      id: c.id,
      site_id: c.site_id,
      platform: c.platform,
      status: c.status,
      last_sync: c.last_sync,
      created_at: c.created_at,
      // Redact credentials — only show platform-specific display info
      info: getConnectionDisplayInfo(c),
    }));

    res.json({ connections: safe });
  } catch (err) {
    console.error('List CMS connections error:', err);
    res.status(500).json({ error: 'Failed to list CMS connections' });
  }
});

/**
 * POST /api/cms/sites/:siteId/connect
 * Create a new CMS connection after verifying credentials.
 *
 * Body: { platform: 'wordpress', credentials: { ... } }
 */
router.post('/sites/:siteId/connect', async (req, res) => {
  try {
    const { siteId } = req.params;
    const { platform, credentials } = req.body;

    // Validate
    const site = get('SELECT * FROM sites WHERE id = ? AND user_id = ?', [siteId, req.user.id]);
    if (!site) return res.status(404).json({ error: 'Site not found' });

    if (!platform || !credentials) {
      return res.status(400).json({ error: 'platform and credentials are required' });
    }

    // Check if already connected to this platform
    const existing = get('SELECT id FROM cms_connections WHERE site_id = ? AND platform = ?', [siteId, platform]);
    if (existing) {
      return res.status(409).json({ error: `Already connected to ${platform}. Disconnect first to reconnect.` });
    }

    // Test the connection
    let adapter;
    try {
      adapter = cms.getAdapter(platform);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }

    const testResult = await adapter.testConnection(site.url, credentials);
    if (!testResult.success) {
      return res.status(400).json({
        error: 'Connection test failed',
        details: testResult.error,
      });
    }

    // Save connection (credentials encrypted in a real app — stored as JSON here for dev)
    const connId = uuidv4();
    run(
      'INSERT INTO cms_connections (id, site_id, platform, credentials_json, status) VALUES (?, ?, ?, ?, ?)',
      [connId, siteId, platform, JSON.stringify(credentials), 'connected']
    );

    res.status(201).json({
      connection: {
        id: connId,
        site_id: siteId,
        platform,
        status: 'connected',
        info: testResult.info,
      },
      message: `Successfully connected to ${platform}`,
    });
  } catch (err) {
    console.error('CMS connect error:', err);
    res.status(500).json({ error: 'Failed to connect CMS: ' + err.message });
  }
});

/**
 * POST /api/cms/connections/:connId/test
 * Re-test an existing connection.
 */
router.post('/connections/:connId/test', async (req, res) => {
  try {
    const conn = getConnectionForUser(req.params.connId, req.user.id);
    if (!conn) return res.status(404).json({ error: 'Connection not found' });

    const site = get('SELECT * FROM sites WHERE id = ?', [conn.site_id]);
    const credentials = JSON.parse(conn.credentials_json);
    const adapter = cms.getAdapter(conn.platform);

    const result = await adapter.testConnection(site.url, credentials);

    if (result.success) {
      run('UPDATE cms_connections SET status = ? WHERE id = ?', ['connected', conn.id]);
    } else {
      run('UPDATE cms_connections SET status = ? WHERE id = ?', ['error', conn.id]);
    }

    res.json(result);
  } catch (err) {
    console.error('CMS test error:', err);
    res.status(500).json({ error: 'Connection test failed: ' + err.message });
  }
});

/**
 * DELETE /api/cms/connections/:connId
 * Remove a CMS connection.
 */
router.delete('/connections/:connId', (req, res) => {
  try {
    const conn = getConnectionForUser(req.params.connId, req.user.id);
    if (!conn) return res.status(404).json({ error: 'Connection not found' });

    run('DELETE FROM cms_fixes WHERE cms_connection_id = ?', [conn.id]);
    run('DELETE FROM cms_connections WHERE id = ?', [conn.id]);

    res.json({ message: 'CMS connection removed' });
  } catch (err) {
    console.error('CMS disconnect error:', err);
    res.status(500).json({ error: 'Failed to disconnect CMS' });
  }
});

// ──────────────────────────────────────────
// Content Fetching
// ──────────────────────────────────────────

/**
 * GET /api/cms/connections/:connId/content
 * Fetch content from the connected CMS.
 */
router.get('/connections/:connId/content', async (req, res) => {
  try {
    const conn = getConnectionForUser(req.params.connId, req.user.id);
    if (!conn) return res.status(404).json({ error: 'Connection not found' });

    const site = get('SELECT * FROM sites WHERE id = ?', [conn.site_id]);
    const credentials = JSON.parse(conn.credentials_json);
    const adapter = cms.getAdapter(conn.platform);

    const content = await adapter.fetchContent(site.url, credentials);

    // Update last_sync
    run('UPDATE cms_connections SET last_sync = datetime(\'now\'), status = \'connected\' WHERE id = ?', [conn.id]);

    res.json({ content, count: content.length });
  } catch (err) {
    console.error('CMS fetch content error:', err);
    run('UPDATE cms_connections SET status = \'error\' WHERE id = ?', [req.params.connId]);
    res.status(500).json({ error: 'Failed to fetch CMS content: ' + err.message });
  }
});

// ──────────────────────────────────────────
// Fix Management
// ──────────────────────────────────────────

/**
 * POST /api/cms/connections/:connId/fixes
 * Queue one or more SEO fixes to apply via the CMS API.
 *
 * Body: { fixes: [{ fix_type, target_id, target_type, target_url, old_value, new_value, ... }] }
 */
router.post('/connections/:connId/fixes', (req, res) => {
  try {
    const conn = getConnectionForUser(req.params.connId, req.user.id);
    if (!conn) return res.status(404).json({ error: 'Connection not found' });

    const { fixes } = req.body;
    if (!Array.isArray(fixes) || fixes.length === 0) {
      return res.status(400).json({ error: 'fixes array is required' });
    }

    const created = [];
    for (const fix of fixes) {
      const fixId = uuidv4();
      run(
        `INSERT INTO cms_fixes (id, site_id, cms_connection_id, fix_type, target_id, target_url, old_value, new_value, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [fixId, conn.site_id, conn.id, fix.fix_type, fix.target_id || null, fix.target_url || null, fix.old_value || null, fix.new_value, 'pending']
      );
      created.push({ id: fixId, fix_type: fix.fix_type, target_id: fix.target_id, status: 'pending' });
    }

    res.status(201).json({ fixes: created, message: `${created.length} fix(es) queued` });
  } catch (err) {
    console.error('Queue CMS fixes error:', err);
    res.status(500).json({ error: 'Failed to queue fixes' });
  }
});

/**
 * POST /api/cms/connections/:connId/apply
 * Apply all pending fixes (or specific fix IDs) immediately via the CMS API.
 *
 * Body: { fixIds?: string[] } — if omitted, applies all pending fixes
 */
router.post('/connections/:connId/apply', async (req, res) => {
  try {
    const conn = getConnectionForUser(req.params.connId, req.user.id);
    if (!conn) return res.status(404).json({ error: 'Connection not found' });

    const credentials = JSON.parse(conn.credentials_json);
    const adapter = cms.getAdapter(conn.platform);
    const site = get('SELECT * FROM sites WHERE id = ?', [conn.site_id]);

    let fixes;
    if (req.body.fixIds && Array.isArray(req.body.fixIds)) {
      const placeholders = req.body.fixIds.map(() => '?').join(',');
      fixes = all(
        `SELECT * FROM cms_fixes WHERE cms_connection_id = ? AND id IN (${placeholders}) AND status = 'pending'`,
        [conn.id, ...req.body.fixIds]
      );
    } else {
      fixes = all("SELECT * FROM cms_fixes WHERE cms_connection_id = ? AND status = 'pending'", [conn.id]);
    }

    if (fixes.length === 0) {
      return res.json({ results: [], message: 'No pending fixes to apply' });
    }

    const results = [];
    for (const fix of fixes) {
      try {
        const result = await adapter.applyFix(site.url, credentials, fix);
        run(
          "UPDATE cms_fixes SET status = ?, result_message = ?, applied_at = datetime('now') WHERE id = ?",
          [result.success ? 'applied' : 'failed', result.message, fix.id]
        );
        results.push({ id: fix.id, ...result });
      } catch (err) {
        run(
          "UPDATE cms_fixes SET status = 'failed', result_message = ? WHERE id = ?",
          [err.message, fix.id]
        );
        results.push({ id: fix.id, success: false, message: err.message });
      }
    }

    const succeeded = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;

    res.json({
      results,
      summary: { total: results.length, succeeded, failed },
    });
  } catch (err) {
    console.error('Apply CMS fixes error:', err);
    res.status(500).json({ error: 'Failed to apply fixes: ' + err.message });
  }
});

/**
 * POST /api/cms/connections/:connId/push-fix
 * Apply a single fix immediately (convenience endpoint).
 *
 * Body: { fix_type, target_id, target_type, target_url, old_value, new_value, ... }
 */
router.post('/connections/:connId/push-fix', async (req, res) => {
  try {
    const conn = getConnectionForUser(req.params.connId, req.user.id);
    if (!conn) return res.status(404).json({ error: 'Connection not found' });

    const { fix_type, target_id, new_value } = req.body;
    if (!fix_type || !new_value) {
      return res.status(400).json({ error: 'fix_type and new_value are required' });
    }

    const credentials = JSON.parse(conn.credentials_json);
    const adapter = cms.getAdapter(conn.platform);
    const site = get('SELECT * FROM sites WHERE id = ?', [conn.site_id]);

    const result = await adapter.applyFix(site.url, credentials, req.body);

    // Log the fix
    const fixId = uuidv4();
    run(
      `INSERT INTO cms_fixes (id, site_id, cms_connection_id, fix_type, target_id, target_url, old_value, new_value, status, result_message, applied_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      [fixId, conn.site_id, conn.id, fix_type, target_id || null, req.body.target_url || null, req.body.old_value || null, new_value, result.success ? 'applied' : 'failed', result.message]
    );

    res.json({ fix_id: fixId, ...result });
  } catch (err) {
    console.error('Push fix error:', err);
    res.status(500).json({ error: 'Failed to push fix: ' + err.message });
  }
});

/**
 * GET /api/cms/sites/:siteId/fixes
 * List fix history for a site.
 */
router.get('/sites/:siteId/fixes', (req, res) => {
  try {
    const { siteId } = req.params;
    const site = get('SELECT * FROM sites WHERE id = ? AND user_id = ?', [siteId, req.user.id]);
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const fixes = all(
      'SELECT f.*, c.platform FROM cms_fixes f JOIN cms_connections c ON f.cms_connection_id = c.id WHERE f.site_id = ? ORDER BY f.created_at DESC LIMIT 100',
      [siteId]
    );

    res.json({ fixes });
  } catch (err) {
    console.error('List CMS fixes error:', err);
    res.status(500).json({ error: 'Failed to list fixes' });
  }
});

// ──────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────

/**
 * Find a CMS connection, verifying the user owns the parent site.
 */
function getConnectionForUser(connId, userId) {
  return get(`
    SELECT c.* FROM cms_connections c
    JOIN sites s ON c.site_id = s.id
    WHERE c.id = ? AND s.user_id = ?
  `, [connId, userId]);
}

/**
 * Extract non-sensitive display info from a connection row.
 */
function getConnectionDisplayInfo(conn) {
  try {
    const creds = JSON.parse(conn.credentials_json);
    switch (conn.platform) {
      case 'wordpress':
        return { username: creds.username || '(redacted)' };
      case 'shopify':
        return { storeDomain: creds.storeDomain || '(redacted)' };
      case 'webflow':
        return { siteId: creds.siteId || '(redacted)' };
      default:
        return {};
    }
  } catch {
    return {};
  }
}

module.exports = router;
