const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { all, get, run } = require('../db');
const auth = require('../middleware/auth');

const router = express.Router();

// All routes require authentication
router.use(auth);

// GET /sites — list user's sites with last audit score
router.get('/', (req, res) => {
  try {
    const sites = all(`
      SELECT
        s.*,
        (SELECT a.score FROM audits a WHERE a.site_id = s.id ORDER BY a.created_at DESC LIMIT 1) AS last_audit_score,
        (SELECT a.created_at FROM audits a WHERE a.site_id = s.id ORDER BY a.created_at DESC LIMIT 1) AS last_audit_date
      FROM sites s
      WHERE s.user_id = ?
      ORDER BY s.created_at DESC
    `, [req.user.id]);

    res.json({ sites });
  } catch (err) {
    console.error('List sites error:', err);
    res.status(500).json({ error: 'Failed to list sites' });
  }
});

// GET /sites/:id — get a single site
router.get('/:id', (req, res) => {
  try {
    const site = get('SELECT * FROM sites WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);

    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    res.json({ site });
  } catch (err) {
    console.error('Get site error:', err);
    res.status(500).json({ error: 'Failed to get site' });
  }
});

// POST /sites — add a new site
router.post('/', (req, res) => {
  try {
    const { url, name } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    const id = uuidv4();

    run(
      'INSERT INTO sites (id, user_id, url, name) VALUES (?, ?, ?, ?)',
      [id, req.user.id, url, name || null]
    );

    const site = get('SELECT * FROM sites WHERE id = ?', [id]);

    res.status(201).json({ site });
  } catch (err) {
    console.error('Add site error:', err);
    res.status(500).json({ error: 'Failed to add site' });
  }
});

// DELETE /sites/:id — remove site (only if user owns it)
router.delete('/:id', (req, res) => {
  try {
    const site = get('SELECT * FROM sites WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);

    if (!site) {
      return res.status(404).json({ error: 'Site not found' });
    }

    // Delete related audits and the site (CASCADE handles this but we do it explicitly)
    run('DELETE FROM audits WHERE site_id = ?', [site.id]);
    run('DELETE FROM sites WHERE id = ?', [site.id]);

    res.json({ message: 'Site deleted successfully' });
  } catch (err) {
    console.error('Delete site error:', err);
    res.status(500).json({ error: 'Failed to delete site' });
  }
});

module.exports = router;
