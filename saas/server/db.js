const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'seo-saas.db');

let db = null;

/**
 * Initialize and return the SQLite database.
 * Uses sql.js (pure JS, no native compilation needed).
 */
async function getDb() {
  if (db) return db;

  const SQL = await initSqlJs();

  // Load existing database or create new one.
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  // Enable foreign keys.
  db.run('PRAGMA foreign_keys = ON;');

  // Create tables.
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT,
      stripe_customer_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      url TEXT NOT NULL,
      name TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audits (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      score INTEGER,
      summary TEXT,
      categories_json TEXT,
      issues_json TEXT,
      quick_wins_json TEXT,
      code_suggestions_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cms_connections (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      credentials_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'connected',
      last_sync TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cms_fixes (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      cms_connection_id TEXT NOT NULL,
      fix_type TEXT NOT NULL,
      target_id TEXT,
      target_url TEXT,
      old_value TEXT,
      new_value TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      result_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      applied_at TEXT,
      FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE,
      FOREIGN KEY (cms_connection_id) REFERENCES cms_connections(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sites_user_id ON sites(user_id);
    CREATE INDEX IF NOT EXISTS idx_audits_site_id ON audits(site_id);
    CREATE INDEX IF NOT EXISTS idx_cms_connections_site_id ON cms_connections(site_id);
    CREATE INDEX IF NOT EXISTS idx_cms_fixes_site_id ON cms_fixes(site_id);
  `);

  // Migration: add code_suggestions_json column if missing (for existing databases)
  try {
    const cols = db.exec("PRAGMA table_info(audits)");
    const colNames = cols.length > 0 ? cols[0].values.map((r) => r[1]) : [];
    if (!colNames.includes('code_suggestions_json')) {
      db.run("ALTER TABLE audits ADD COLUMN code_suggestions_json TEXT");
    }
  } catch (e) {
    // Column already exists or table doesn't exist yet — safe to ignore
  }

  save();
  return db;
}

/**
 * Persist the in-memory database to disk.
 */
function save() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

/**
 * Helper: run a query and return all rows as objects.
 */
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

/**
 * Helper: run a query and return the first row as object, or null.
 */
function get(sql, params = []) {
  const rows = all(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

/**
 * Helper: execute a write statement (INSERT, UPDATE, DELETE).
 */
function run(sql, params = []) {
  db.run(sql, params);
  save();
}

module.exports = { getDb, save, all, get, run };
