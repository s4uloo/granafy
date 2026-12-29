const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'granafy.db'));

// Habilita WAL para melhor performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ── Schema ───────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    email       TEXT    NOT NULL UNIQUE,
    password    TEXT    NOT NULL,
    avatar      TEXT,
    created_at  TEXT    DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id          TEXT    PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description TEXT    NOT NULL,
    amount      REAL    NOT NULL,
    type        TEXT    NOT NULL CHECK(type IN ('income','expense')),
    date        TEXT    NOT NULL,
    category    TEXT    NOT NULL DEFAULT 'outros',
    created_at  TEXT    DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS budgets (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    alimentacao   REAL DEFAULT 1000,
    transporte    REAL DEFAULT 500,
    moradia       REAL DEFAULT 1500,
    saude         REAL DEFAULT 300,
    educacao      REAL DEFAULT 400,
    lazer         REAL DEFAULT 300,
    outros        REAL DEFAULT 500
  );

  CREATE TABLE IF NOT EXISTS goals (
    id          TEXT    PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT    NOT NULL,
    target      REAL    NOT NULL,
    saved       REAL    NOT NULL DEFAULT 0,
    created_at  TEXT    DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_tx_user  ON transactions(user_id);
  CREATE INDEX IF NOT EXISTS idx_tx_date  ON transactions(date);
  CREATE INDEX IF NOT EXISTS idx_goals_user ON goals(user_id);
`);

module.exports = db;