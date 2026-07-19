import { dbGet, dbRun } from './db.js';

/**
 * Normalizes text for cache lookups
 */
const normalizeText = (text) => {
  return text ? text.trim().replace(/\s+/g, ' ') : '';
};

/**
 * Queries Google Translate API (gtx free endpoint)
 * Requesting translations (dt=t), alternative translations & definitions (dt=bd), and transliterations (dt=rm).
 */
export const translateText = async (text, sourceLang = 'auto', targetLang = 'it') => {
  const normalized = normalizeText(text);
  if (!normalized) {
    throw new Error('Empty text provided for translation');
  }

  // 1. Check SQLite Cache
  try {
    const cached = await dbGet(
      'SELECT translation FROM translations_cache WHERE word = ? AND source_lang = ? AND target_lang = ?',
      [normalized.toLowerCase(), sourceLang, targetLang]
    );

    if (cached) {
      console.log(`Cache hit for translation of [${normalized}] from ${sourceLang} to ${targetLang}`);
      return JSON.parse(cached.translation);
    }
  } catch (err) {
    console.error('Failed to query translations cache:', err);
  }

  // 2. Fetch from Google Translate GTX Endpoint
  console.log(`Cache miss. Fetching translation for [${normalized}] from ${sourceLang} to ${targetLang}...`);
  
  // dt=t (translation), dt=bd (dictionary), dt=rm (transliteration)
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&dt=bd&dt=rm&q=${encodeURIComponent(normalized)}`;

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    if (!response.ok) {
      throw new Error(`Google Translate API returned status ${response.status}`);
    }

    const data = await response.json();

    // 3. Parse Google Translate output
    // data[0] contains the translations array.
    // data[1] contains the dictionary classifications (if single word).
    // data[2] contains the detected source language (if auto).
    
    let mainTranslation = '';
    let phonetic = '';
    const alternatives = [];
    const dictionary = [];

    // Extract main translation
    if (data[0] && Array.isArray(data[0])) {
      data[0].forEach((item) => {
        if (item && item[0]) {
          mainTranslation += item[0];
        }
        // Check for phonetic transliteration (usually in the last element of data[0])
        if (item && item[3]) {
          phonetic = item[3];
        }
      });
    }

    // Extract dictionary entries: data[1] is:
    // [ [ "noun", ["translation1", "translation2"], [ ["t1", ["synonym1", "synonym2"], confidence], ...], "word", 1], ... ]
    if (data[1] && Array.isArray(data[1])) {
      data[1].forEach((cat) => {
        const partOfSpeech = cat[0]; // e.g. "noun", "verb"
        const words = cat[1] || []; // e.g. ["correre", "gestire"]
        const termsInfo = cat[2] || []; // detailed translations & confidence
        
        const details = termsInfo.map(info => ({
          text: info[0],
          synonyms: info[1] || [],
          confidence: info[3] || 0
        }));

        dictionary.push({
          partOfSpeech,
          translations: words,
          details
        });

        // Add to general list of alternative translations
        words.forEach(w => {
          if (w.toLowerCase() !== mainTranslation.toLowerCase() && !alternatives.includes(w)) {
            alternatives.push(w);
          }
        });
      });
    }

    // Detected language
    const detectedLang = data[2] || sourceLang;

    const result = {
      sourceText: normalized,
      mainTranslation,
      detectedLanguage: detectedLang,
      phonetic,
      alternatives: alternatives.slice(0, 5), // Keep top 5
      dictionary
    };

    // 4. Save into Cache (using lowercased word as cache key for case-insensitivity)
    try {
      await dbRun(
        `INSERT INTO translations_cache (word, source_lang, target_lang, translation) 
         VALUES (?, ?, ?, ?)
         ON CONFLICT(word, source_lang, target_lang) DO UPDATE SET translation = excluded.translation`,
        [normalized.toLowerCase(), sourceLang, targetLang, JSON.stringify(result)]
      );
    } catch (err) {
      console.error('Failed to save to translations cache:', err);
    }

    return result;
  } catch (err) {
    console.error('Translation service failed:', err);
    throw err;
  }
};
