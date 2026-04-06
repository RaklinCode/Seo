require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

// Initialize the database (sql.js — must call getDb() before use)
const { getDb } = require('./db');

// Import routes
const authRoutes      = require('./routes/auth');
const sitesRoutes     = require('./routes/sites');
const auditsRoutes    = require('./routes/audits');
const pluginRoutes    = require('./routes/plugin');
const cmsRoutes       = require('./routes/cms');

const app = express();
const PORT = process.env.PORT || 3001;

// --------------- Global Middleware ---------------

// Security headers
app.use(helmet());

// CORS — allow frontend origins
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true,
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 100 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});
app.use(limiter);

// Body parsing
// Lemon Squeezy webhook needs the raw body for HMAC signature verification.
app.use('/api/plugin/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '10mb' }));

// --------------- Routes ---------------

app.use('/api/auth',      authRoutes);
app.use('/api/sites',     sitesRoutes);
app.use('/api/audits',    auditsRoutes);
app.use('/api/plugin',    pluginRoutes);
app.use('/api/cms',       cmsRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// --------------- Error Handling ---------------

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// --------------- Start Server ---------------

async function start() {
  const { get, run } = require('./db');
  await getDb();

  // Ensure demo user exists
  const demoId = 'demo-user-001';
  if (!get('SELECT id FROM users WHERE id = ?', [demoId])) {
    run('INSERT OR IGNORE INTO users (id, email, password_hash, name) VALUES (?, ?, ?, ?)',
      [demoId, 'demo@test.com', 'no-password', 'Demo User']);
    // If email already exists under a different ID, update that row's id to demoId
    if (!get('SELECT id FROM users WHERE id = ?', [demoId])) {
      run('UPDATE users SET id = ? WHERE email = ?', [demoId, 'demo@test.com']);
    }
  }

  app.listen(PORT, () => {
    console.log(`AI SEO Optimizer API running on port ${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/api/health`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Shutting down...');
  process.exit(0);
});

module.exports = app;
