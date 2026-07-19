import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { initSchema, dbRun, dbGet, dbAll } from './db.js';
import { translateText } from './translateService.js';

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'foreignreading-secret-key-12345';

// Enable CORS and JSON parsing
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Initialize Database Schema on startup
initSchema().catch(err => {
  console.error('Database schema initialization failed:', err);
});

// ==========================================
// AUTHENTICATION MIDDLEWARE
// ==========================================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[2]; // Format: "Bearer token" or "Bearer <token>"
  
  // Also handle standard Bearer format just in case
  const cleanToken = token || (authHeader && authHeader.split(' ')[1]);

  if (!cleanToken) {
    return res.status(401).json({ error: 'Access token missing' });
  }

  jwt.verify(cleanToken, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: 'Access token invalid or expired' });
    }
    req.user = { id: decoded.id, username: decoded.username };
    next();
  });
};

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

// Register
app.post('/api/v1/auth/register', async (req, res) => {
  const { username, email, password, nativeLanguage } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Username, email and password are required' });
  }

  try {
    // Check if user exists
    const existing = await dbGet('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
    if (existing) {
      return res.status(409).json({ error: 'Username or email already exists' });
    }

    const userId = uuidv4();
    const passwordHash = await bcrypt.hash(password, 10);
    const nativeLang = nativeLanguage || 'it';

    // Insert User
    await dbRun(
      'INSERT INTO users (id, username, email, password_hash, native_language) VALUES (?, ?, ?, ?, ?)',
      [userId, username, email, passwordHash, nativeLang]
    );

    // Insert Default User Settings
    const defaultLanguages = JSON.stringify([{ code: 'en', level: 'A1', dailyGoal: 10 }]);
    await dbRun(
      'INSERT INTO user_settings (user_id, learning_languages, theme, font_family, font_size, line_height, margins, auto_save) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [userId, defaultLanguages, 'dark', 'sans-serif', 18, 1.6, 'normal', 0]
    );

    // Generate JWT
    const token = jwt.sign({ id: userId, username }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      token,
      user: { id: userId, username, email, nativeLanguage: nativeLang }
    });
  } catch (err) {
    res.status(500).json({ error: 'Registration failed: ' + err.message });
  }
});

// Login
app.post('/api/v1/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    const user = await dbGet('SELECT * FROM users WHERE username = ? OR email = ?', [username, username]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        nativeLanguage: user.native_language
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Login failed: ' + err.message });
  }
});

// Get User Profile & Settings
app.get('/api/v1/auth/me', authenticateToken, async (req, res) => {
  try {
    const user = await dbGet('SELECT id, username, email, native_language FROM users WHERE id = ?', [req.user.id]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const settings = await dbGet('SELECT * FROM user_settings WHERE user_id = ?', [req.user.id]);
    
    // Parse JSON
    if (settings) {
      settings.learning_languages = JSON.parse(settings.learning_languages || '[]');
      settings.auto_save = !!settings.auto_save;
    }

    res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        nativeLanguage: user.native_language
      },
      settings
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile: ' + err.message });
  }
});

// ==========================================
// USER SETTINGS ROUTES
// ==========================================
app.put('/api/v1/user/settings', authenticateToken, async (req, res) => {
  const { learningLanguages, theme, fontFamily, fontSize, lineHeight, margins, autoSave } = req.body;

  try {
    const current = await dbGet('SELECT user_id FROM user_settings WHERE user_id = ?', [req.user.id]);
    
    const learningLangStr = learningLanguages ? JSON.stringify(learningLanguages) : '[]';
    const autoSaveInt = autoSave ? 1 : 0;

    if (current) {
      await dbRun(
        `UPDATE user_settings SET 
          learning_languages = ?, 
          theme = ?, 
          font_family = ?, 
          font_size = ?, 
          line_height = ?, 
          margins = ?, 
          auto_save = ?
         WHERE user_id = ?`,
        [learningLangStr, theme, fontFamily, fontSize, lineHeight, margins, autoSaveInt, req.user.id]
      );
    } else {
      await dbRun(
        `INSERT INTO user_settings (user_id, learning_languages, theme, font_family, font_size, line_height, margins, auto_save)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.user.id, learningLangStr, theme, fontFamily, fontSize, lineHeight, margins, autoSaveInt]
      );
    }

    res.json({ success: true, message: 'Settings updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update settings: ' + err.message });
  }
});

// ==========================================
// DOCUMENT ROUTES
// ==========================================

// Get All Documents
app.get('/api/v1/documents', authenticateToken, async (req, res) => {
  try {
    const docs = await dbAll(
      `SELECT d.id, d.title, d.source_language, d.created_at, 
              p.progress_percentage, p.last_paragraph_index, p.reading_time_seconds
       FROM documents d
       LEFT JOIN reading_progress p ON d.id = p.document_id AND d.user_id = p.user_id
       WHERE d.user_id = ?
       ORDER BY d.created_at DESC`,
      [req.user.id]
    );
    res.json(docs);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch documents: ' + err.message });
  }
});

// Get Single Document
app.get('/api/v1/documents/:id', authenticateToken, async (req, res) => {
  try {
    const doc = await dbGet('SELECT * FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const progress = await dbGet('SELECT * FROM reading_progress WHERE document_id = ? AND user_id = ?', [req.params.id, req.user.id]);

    res.json({
      document: doc,
      progress: progress || { last_paragraph_index: 0, progress_percentage: 0.0, reading_time_seconds: 0 }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch document details: ' + err.message });
  }
});

// Create/Import Document
app.post('/api/v1/documents', authenticateToken, async (req, res) => {
  const { title, content, sourceLanguage } = req.body;
  if (!title || !content || !sourceLanguage) {
    return res.status(400).json({ error: 'Title, content and source language are required' });
  }

  try {
    const docId = uuidv4();
    await dbRun(
      'INSERT INTO documents (id, user_id, title, content, source_language) VALUES (?, ?, ?, ?, ?)',
      [docId, req.user.id, title, content, sourceLanguage]
    );

    // Init progress
    await dbRun(
      'INSERT INTO reading_progress (document_id, user_id, last_paragraph_index, progress_percentage, reading_time_seconds) VALUES (?, ?, ?, ?, ?)',
      [docId, req.user.id, 0, 0.0, 0]
    );

    res.status(201).json({ id: docId, title, sourceLanguage });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save document: ' + err.message });
  }
});

// Update Document (Title and Content)
app.put('/api/v1/documents/:id', authenticateToken, async (req, res) => {
  const { title, content } = req.body;
  if (typeof title !== 'string' || typeof content !== 'string' || !title.trim() || !content.trim()) {
    return res.status(400).json({ error: 'Title and content are required' });
  }

  try {
    const normalizedTitle = title.trim();
    const result = await dbRun(
      'UPDATE documents SET title = ?, content = ? WHERE id = ? AND user_id = ?',
      [normalizedTitle, content, req.params.id, req.user.id]
    );

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Document not found or unauthorized' });
    }

    res.json({ success: true, document: { id: req.params.id, title: normalizedTitle, content } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update document: ' + err.message });
  }
});

// Delete Document
app.delete('/api/v1/documents/:id', authenticateToken, async (req, res) => {
  try {
    const result = await dbRun('DELETE FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Document not found or unauthorized' });
    }
    res.json({ success: true, message: 'Document deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete document: ' + err.message });
  }
});

// Update Progress & Log Session
app.put('/api/v1/documents/:id/progress', authenticateToken, async (req, res) => {
  const { lastParagraphIndex, progressPercentage, additionalReadingTimeSeconds } = req.body;
  const docId = req.params.id;

  try {
    // 1. Update cumulative progress
    const progress = await dbGet('SELECT * FROM reading_progress WHERE document_id = ? AND user_id = ?', [docId, req.user.id]);
    
    const newTime = (progress ? progress.reading_time_seconds : 0) + (additionalReadingTimeSeconds || 0);

    if (progress) {
      await dbRun(
        `UPDATE reading_progress SET 
          last_paragraph_index = ?, 
          progress_percentage = ?, 
          reading_time_seconds = ?,
          updated_at = CURRENT_TIMESTAMP
         WHERE document_id = ? AND user_id = ?`,
        [lastParagraphIndex, progressPercentage, newTime, docId, req.user.id]
      );
    } else {
      await dbRun(
        `INSERT INTO reading_progress (document_id, user_id, last_paragraph_index, progress_percentage, reading_time_seconds) 
         VALUES (?, ?, ?, ?, ?)`,
        [docId, req.user.id, lastParagraphIndex, progressPercentage, newTime]
      );
    }

    // 2. Track reading session for calendar statistics
    if (additionalReadingTimeSeconds && additionalReadingTimeSeconds > 0) {
      const todayStr = new Date().toISOString().split('T')[0];
      const session = await dbGet(
        'SELECT duration_seconds FROM reading_sessions WHERE user_id = ? AND document_id = ? AND date = ?',
        [req.user.id, docId, todayStr]
      );

      if (session) {
        await dbRun(
          'UPDATE reading_sessions SET duration_seconds = duration_seconds + ? WHERE user_id = ? AND document_id = ? AND date = ?',
          [additionalReadingTimeSeconds, req.user.id, docId, todayStr]
        );
      } else {
        const sessionId = uuidv4();
        await dbRun(
          'INSERT INTO reading_sessions (id, user_id, document_id, date, duration_seconds) VALUES (?, ?, ?, ?, ?)',
          [sessionId, req.user.id, docId, todayStr, additionalReadingTimeSeconds]
        );
      }
    }

    res.json({ success: true, cumulativeTime: newTime });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update progress: ' + err.message });
  }
});

// ==========================================
// TRANSLATION ENDPOINT
// ==========================================
app.post('/api/v1/translations', authenticateToken, async (req, res) => {
  const { text, sourceLanguage, targetLanguage } = req.body;
  if (!text) {
    return res.status(400).json({ error: 'Text to translate is required' });
  }

  const sLang = sourceLanguage || 'auto';
  // Fallback target lang to user's native language or standard 'it'
  let tLang = targetLanguage;
  if (!tLang) {
    try {
      const user = await dbGet('SELECT native_language FROM users WHERE id = ?', [req.user.id]);
      tLang = user ? user.native_language : 'it';
    } catch {
      tLang = 'it';
    }
  }

  try {
    const result = await translateText(text, sLang, tLang);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Translation failed: ' + err.message });
  }
});

// ==========================================
// VOCABULARY ENDPOINTS
// ==========================================

// Get Vocabulary Entries
app.get('/api/v1/vocabulary', authenticateToken, async (req, res) => {
  const { language, status, search } = req.query;

  let query = 'SELECT * FROM vocabulary WHERE user_id = ?';
  const params = [req.user.id];

  if (language) {
    // Find documents or determine from entries. Since vocabulary doesn't save language directly, 
    // let's fetch documents to map languages, OR let's add language column to vocabulary.
    // Wait! Let's filter in JS or add a join. Since the documents have source_language:
    query = `
      SELECT v.*, d.source_language as language 
      FROM vocabulary v
      LEFT JOIN documents d ON v.document_id = d.id
      WHERE v.user_id = ?
    `;
    // We filter by language inside the WHERE clause:
    if (language !== 'all') {
      query += ' AND d.source_language = ?';
      params.push(language);
    }
  }

  if (status && status !== 'all') {
    if (language) {
      query += ' AND v.status = ?';
    } else {
      query += ' AND status = ?';
    }
    params.push(status);
  }

  if (search) {
    const likeVal = `%${search}%`;
    if (language || status) {
      query += ' AND (v.word LIKE ? OR v.lemma LIKE ? OR v.translation LIKE ?)';
    } else {
      query += ' AND (word LIKE ? OR lemma LIKE ? OR translation LIKE ?)';
    }
    params.push(likeVal, likeVal, likeVal);
  }

  if (!language) {
    // Just select language from doc as well
    query = `
      SELECT v.*, d.source_language as language 
      FROM vocabulary v
      LEFT JOIN documents d ON v.document_id = d.id
      WHERE v.user_id = ?
    `;
  }

  query += ' ORDER BY v.created_at DESC';

  try {
    const vocab = await dbAll(query, params);
    res.json(vocab);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch vocabulary: ' + err.message });
  }
});

// Save Vocabulary Word
app.post('/api/v1/vocabulary', authenticateToken, async (req, res) => {
  const { word, lemma, translation, context, documentId, status } = req.body;
  if (!word || !lemma || !translation) {
    return res.status(400).json({ error: 'Word, lemma and translation are required' });
  }

  const normalizedWord = word.trim();
  const normalizedLemma = lemma.trim();

  try {
    // Check if word + lemma combination is already saved by this user
    const existing = await dbGet(
      'SELECT id, encounter_count FROM vocabulary WHERE user_id = ? AND word = ? AND lemma = ?',
      [req.user.id, normalizedWord, normalizedLemma]
    );

    if (existing) {
      // Increment encounter count
      const newCount = existing.encounter_count + 1;
      await dbRun(
        'UPDATE vocabulary SET encounter_count = ?, context = ?, translation = ?, document_id = ? WHERE id = ?',
        [newCount, context || null, translation, documentId || null, existing.id]
      );
      const updated = await dbGet('SELECT * FROM vocabulary WHERE id = ?', [existing.id]);
      return res.json({ success: true, isNew: false, entry: updated });
    }

    // Insert new vocabulary entry
    const vocabId = uuidv4();
    const initialStatus = status || 'learning';
    
    await dbRun(
      `INSERT INTO vocabulary (id, user_id, word, lemma, translation, context, document_id, status, encounter_count, ease_factor, interval_days, repetitions)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 2.5, 0, 0)`,
      [vocabId, req.user.id, normalizedWord, normalizedLemma, translation, context || null, documentId || null, initialStatus]
    );

    const inserted = await dbGet('SELECT * FROM vocabulary WHERE id = ?', [vocabId]);
    res.status(201).json({ success: true, isNew: true, entry: inserted });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save vocabulary: ' + err.message });
  }
});

// Update Vocabulary Details
app.put('/api/v1/vocabulary/:id', authenticateToken, async (req, res) => {
  const { translation, status, intervalDays, easeFactor, repetitions, nextReviewAt } = req.body;
  const vocabId = req.params.id;

  try {
    const existing = await dbGet('SELECT id FROM vocabulary WHERE id = ? AND user_id = ?', [vocabId, req.user.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Vocabulary entry not found' });
    }

    const updates = [];
    const params = [];

    if (translation !== undefined) {
      updates.push('translation = ?');
      params.push(translation);
    }
    if (status !== undefined) {
      updates.push('status = ?');
      params.push(status);
    }
    if (intervalDays !== undefined) {
      updates.push('interval_days = ?');
      params.push(intervalDays);
    }
    if (easeFactor !== undefined) {
      updates.push('ease_factor = ?');
      params.push(easeFactor);
    }
    if (repetitions !== undefined) {
      updates.push('repetitions = ?');
      params.push(repetitions);
    }
    if (nextReviewAt !== undefined) {
      updates.push('next_review_at = ?');
      params.push(nextReviewAt);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No update parameters provided' });
    }

    params.push(vocabId, req.user.id);
    await dbRun(
      `UPDATE vocabulary SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
      params
    );

    const updated = await dbGet('SELECT * FROM vocabulary WHERE id = ?', [vocabId]);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update vocabulary: ' + err.message });
  }
});

// Delete Vocabulary Word
app.delete('/api/v1/vocabulary/:id', authenticateToken, async (req, res) => {
  try {
    const result = await dbRun('DELETE FROM vocabulary WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Vocabulary entry not found' });
    }
    res.json({ success: true, message: 'Word removed from vocabulary' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete vocabulary entry: ' + err.message });
  }
});

// ==========================================
// SPACED REPETITION (REVIEW) ROUTES
// ==========================================

// Get due vocabulary reviews
app.get('/api/v1/reviews/due', authenticateToken, async (req, res) => {
  const limit = parseInt(req.query.limit) || 20;
  const lang = req.query.language;

  let query = `
    SELECT v.*, d.source_language as language 
    FROM vocabulary v
    LEFT JOIN documents d ON v.document_id = d.id
    WHERE v.user_id = ? AND v.next_review_at <= datetime('now') AND v.status != 'known'
  `;
  const params = [req.user.id];

  if (lang && lang !== 'all') {
    query += ' AND d.source_language = ?';
    params.push(lang);
  }

  query += ' ORDER BY v.next_review_at ASC LIMIT ?';
  params.push(limit);

  try {
    const dueCards = await dbAll(query, params);
    res.json(dueCards);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch due review cards: ' + err.message });
  }
});

// Rate / answer a card (SM-2 Spaced Repetition logic)
app.post('/api/v1/reviews/:vocabId/answer', authenticateToken, async (req, res) => {
  const { rating } = req.body; // 'again', 'hard', 'good', 'easy'
  const vocabId = req.params.vocabId;

  if (!['again', 'hard', 'good', 'easy'].includes(rating)) {
    return res.status(400).json({ error: 'Invalid rating. Must be: again, hard, good, easy' });
  }

  try {
    const card = await dbGet('SELECT * FROM vocabulary WHERE id = ? AND user_id = ?', [vocabId, req.user.id]);
    if (!card) {
      return res.status(404).json({ error: 'Card not found' });
    }

    // Map ratings to quality values 0-5
    // again = 1, hard = 3, good = 4, easy = 5
    let q = 4;
    if (rating === 'again') q = 1;
    else if (rating === 'hard') q = 3;
    else if (rating === 'good') q = 4;
    else if (rating === 'easy') q = 5;

    let repetitions = card.repetitions;
    let easeFactor = card.ease_factor;
    let intervalDays = card.interval_days;

    // Apply SuperMemo-2 logic
    if (q >= 3) {
      if (repetitions === 0) {
        intervalDays = 1;
      } else if (repetitions === 1) {
        intervalDays = 4; // SM-2 standard is 6, but 4 is popular for language apps
      } else {
        intervalDays = Math.ceil(intervalDays * easeFactor);
      }
      repetitions += 1;
    } else {
      // Forgot word
      repetitions = 0;
      intervalDays = 1; // review tomorrow
    }

    // Update ease factor
    // EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    easeFactor = easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    if (easeFactor < 1.3) {
      easeFactor = 1.3;
    }

    // Update status based on progress
    let status = card.status;
    if (rating === 'again') {
      status = 'learning'; // regress
    } else if (repetitions >= 5) {
      status = 'known';
    } else if (repetitions >= 3) {
      status = 'familiar';
    } else if (repetitions >= 1) {
      status = 'learning';
    }

    // Calculate next review datetime
    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + intervalDays);
    // Format to SQLite compatible ISO string
    const nextReviewStr = nextReview.toISOString().replace('T', ' ').substring(0, 19);

    // Save update
    await dbRun(
      `UPDATE vocabulary SET 
        repetitions = ?, 
        ease_factor = ?, 
        interval_days = ?, 
        status = ?, 
        next_review_at = ? 
       WHERE id = ?`,
      [repetitions, easeFactor, intervalDays, status, nextReviewStr, vocabId]
    );

    // Log history
    const historyId = uuidv4();
    await dbRun(
      'INSERT INTO review_history (id, vocabulary_id, user_id, rating) VALUES (?, ?, ?, ?)',
      [historyId, vocabId, req.user.id, rating]
    );

    const updatedCard = await dbGet('SELECT * FROM vocabulary WHERE id = ?', [vocabId]);
    res.json({ success: true, card: updatedCard });
  } catch (err) {
    res.status(500).json({ error: 'Review logging failed: ' + err.message });
  }
});

// Get stats & calendar grid for reading/review logs
app.get('/api/v1/reviews/stats', authenticateToken, async (req, res) => {
  try {
    // 1. Get total words by state
    const vocabCounts = await dbAll(
      'SELECT status, COUNT(*) as count FROM vocabulary WHERE user_id = ? GROUP BY status',
      [req.user.id]
    );

    const counts = { learning: 0, familiar: 0, known: 0 };
    vocabCounts.forEach(c => {
      if (counts[c.status] !== undefined) counts[c.status] = c.count;
    });

    // Total words count
    const totalWords = await dbGet('SELECT COUNT(*) as total FROM vocabulary WHERE user_id = ?', [req.user.id]);
    counts.total = totalWords ? totalWords.total : 0;

    // 2. Count due cards
    const dueCount = await dbGet(
      "SELECT COUNT(*) as due FROM vocabulary WHERE user_id = ? AND next_review_at <= datetime('now') AND status != 'known'",
      [req.user.id]
    );
    counts.due = dueCount ? dueCount.due : 0;

    // 3. Get total reading session history
    const sessions = await dbAll(
      `SELECT date, SUM(duration_seconds) as duration 
       FROM reading_sessions 
       WHERE user_id = ? 
       GROUP BY date 
       ORDER BY date DESC LIMIT 365`,
      [req.user.id]
    );

    // 4. Get active reviews today
    const reviewsToday = await dbGet(
      `SELECT COUNT(*) as count 
       FROM review_history 
       WHERE user_id = ? AND date(reviewed_at) = date('now')`,
      [req.user.id]
    );

    // 5. Daily goals status (fetch from user settings)
    const settings = await dbGet('SELECT learning_languages FROM user_settings WHERE user_id = ?', [req.user.id]);
    const learningLangs = settings ? JSON.parse(settings.learning_languages || '[]') : [];
    
    // Sum goals
    const dailyGoalSeconds = learningLangs.reduce((acc, curr) => acc + (curr.dailyGoal || 10) * 60, 0);
    
    // Reading time today
    const todayStr = new Date().toISOString().split('T')[0];
    const timeToday = await dbGet(
      'SELECT SUM(duration_seconds) as total FROM reading_sessions WHERE user_id = ? AND date = ?',
      [req.user.id, todayStr]
    );
    
    res.json({
      counts,
      sessions,
      reviewsToday: reviewsToday ? reviewsToday.count : 0,
      dailyGoalSeconds: dailyGoalSeconds || 600, // default 10 minutes
      readingSecondsToday: timeToday && timeToday.total ? timeToday.total : 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Stats loading failed: ' + err.message });
  }
});

// Start listening
app.listen(PORT, () => {
  console.log(`Express server running on http://localhost:${PORT}`);
});
