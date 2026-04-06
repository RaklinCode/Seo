const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { all, get, run } = require('../db');
const auth = require('../middleware/auth');
const crawler = require('../services/crawler');
const analyzer = require('../services/analyzer');

const router = express.Router();

// All routes require authentication
router.use(auth);

// POST /audits/sites/:siteId/audit — trigger a new audit
router.post('/sites/:siteId/audit', async (req, res) => {
  try {
    const { siteId } = req.params;

    // Verify user owns the site
    const site = get('SELECT * FROM sites WHERE id = ? AND user_id = ?', [siteId, req.user.id]);
    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    // Step 1: Crawl the site
    const signals = await crawler.crawl(site.url);

    // Step 2: Analyze with AI
    const analysis = await analyzer.analyze(signals);

    // Step 3: Save audit
    const auditId = uuidv4();
    run(`
      INSERT INTO audits (id, site_id, score, summary, categories_json, issues_json, quick_wins_json, code_suggestions_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      auditId,
      siteId,
      analysis.overallScore,
      analysis.summary,
      JSON.stringify(analysis.categories),
      JSON.stringify(analysis.issues),
      JSON.stringify(analysis.quickWins),
      JSON.stringify(analysis.codeSuggestions)
    ]);

    const audit = get('SELECT * FROM audits WHERE id = ?', [auditId]);

    res.status(201).json({
      audit: {
        ...audit,
        categories: JSON.parse(audit.categories_json),
        issues: JSON.parse(audit.issues_json),
        quick_wins: JSON.parse(audit.quick_wins_json),
        code_suggestions: JSON.parse(audit.code_suggestions_json || '[]'),
      },
    });
  } catch (err) {
    console.error('Audit error:', err);
    res.status(500).json({ error: 'Audit failed: ' + err.message });
  }
});

// GET /audits/sites/:siteId/audits — list audit history
router.get('/sites/:siteId/audits', (req, res) => {
  try {
    const { siteId } = req.params;

    // Verify user owns the site
    const site = get('SELECT * FROM sites WHERE id = ? AND user_id = ?', [siteId, req.user.id]);
    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    const audits = all(`
      SELECT a.*
      FROM audits a
      WHERE a.site_id = ?
      ORDER BY a.created_at DESC
    `, [siteId]);

    const parsed = audits.map((audit) => ({
      ...audit,
      categories: JSON.parse(audit.categories_json || '[]'),
      issues: JSON.parse(audit.issues_json || '[]'),
      quick_wins: JSON.parse(audit.quick_wins_json || '[]'),
      code_suggestions: JSON.parse(audit.code_suggestions_json || '[]'),
    }));

    res.json({ audits: parsed });
  } catch (err) {
    console.error('List audits error:', err);
    res.status(500).json({ error: 'Failed to list audits' });
  }
});

module.exports = router;
