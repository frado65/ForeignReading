import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.resolve(__dirname, 'database.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Failed to connect to SQLite database:', err);
  } else {
    console.log('Connected to SQLite database at:', dbPath);
  }
});

// Enable foreign keys
db.run('PRAGMA foreign_keys = ON;');

// Helper to run query with promise
export const dbRun = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) {
        console.error('SQL run error:', err, 'SQL:', sql, 'Params:', params);
        reject(err);
      } else {
        resolve({ lastID: this.lastID, changes: this.changes });
      }
    });
  });
};

// Helper to get single row
export const dbGet = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        console.error('SQL get error:', err, 'SQL:', sql, 'Params:', params);
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
};

// Helper to get all rows
export const dbAll = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        console.error('SQL all error:', err, 'SQL:', sql, 'Params:', params);
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
};

// Initialize schema
export const initSchema = async () => {
  console.log('Initializing database schema...');

  // Users Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      native_language TEXT DEFAULT 'it',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // User Settings Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      learning_languages TEXT DEFAULT '[]', -- JSON string of [{code: 'en', level: 'B1', dailyGoal: 20}]
      theme TEXT DEFAULT 'dark',
      font_family TEXT DEFAULT 'sans-serif',
      font_size INTEGER DEFAULT 18,
      line_height REAL DEFAULT 1.6,
      margins TEXT DEFAULT 'normal',
      auto_save INTEGER DEFAULT 0 -- 0=false, 1=true
    )
  `);

  // Documents Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      source_language TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Reading Progress Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS reading_progress (
      document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      last_paragraph_index INTEGER DEFAULT 0,
      progress_percentage REAL DEFAULT 0.0,
      reading_time_seconds INTEGER DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Vocabulary Table (personal word dictionary)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS vocabulary (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      word TEXT NOT NULL, -- Surface form selected
      lemma TEXT NOT NULL, -- Base dictionary form
      translation TEXT NOT NULL, -- Target translation
      context TEXT, -- Context sentence
      document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
      status TEXT DEFAULT 'learning', -- new, learning, familiar, known
      encounter_count INTEGER DEFAULT 1,
      ease_factor REAL DEFAULT 2.5,
      interval_days INTEGER DEFAULT 0,
      repetitions INTEGER DEFAULT 0,
      next_review_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, word, lemma)
    )
  `);

  // Review History Table (log of spaced repetition reviews)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS review_history (
      id TEXT PRIMARY KEY,
      vocabulary_id TEXT REFERENCES vocabulary(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      rating TEXT NOT NULL, -- again, hard, good, easy
      reviewed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Translations Cache Table
  await dbRun(`
    CREATE TABLE IF NOT EXISTS translations_cache (
      word TEXT NOT NULL,
      source_lang TEXT NOT NULL,
      target_lang TEXT NOT NULL,
      translation TEXT NOT NULL, -- JSON string of translation info
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (word, source_lang, target_lang)
    )
  `);

  // Reading Sessions Table (for analytics calendar)
  await dbRun(`
    CREATE TABLE IF NOT EXISTS reading_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
      date TEXT NOT NULL, -- YYYY-MM-DD
      duration_seconds INTEGER NOT NULL,
      UNIQUE(user_id, document_id, date)
    )
  `);

  // Indexes to speed up queries
  await dbRun(`CREATE INDEX IF NOT EXISTS idx_vocabulary_user ON vocabulary(user_id)`);
  await dbRun(`CREATE INDEX IF NOT EXISTS idx_vocabulary_word ON vocabulary(word)`);
  await dbRun(`CREATE INDEX IF NOT EXISTS idx_review_history_vocab ON review_history(vocabulary_id)`);
  await dbRun(`CREATE INDEX IF NOT EXISTS idx_reading_sessions_user_date ON reading_sessions(user_id, date)`);

  console.log('Database schema initialized.');
};

export default db;
