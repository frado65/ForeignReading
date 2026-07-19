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

  let data;
  let usedFallback = false;

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error(`Google Translate API primary error response (status ${response.status}): ${errText}`);
      throw new Error(`Google Translate API returned status ${response.status}`);
    }

    data = await response.json();
  } catch (err) {
    console.warn(`Primary translation API failed. Attempting fallback for [${normalized}]...`);
    
    // Fallback: simpler endpoint with client=dict-chrome-ex and only dt=t
    const fallbackUrl = `https://translate.googleapis.com/translate_a/single?client=dict-chrome-ex&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(normalized)}`;
    
    try {
      const response = await fetch(fallbackUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });

      if (!response.ok) {
        throw new Error(`Google Translate API fallback returned status ${response.status}`);
      }

      data = await response.json();
      usedFallback = true;
      console.log(`Fallback translation API succeeded for [${normalized}]`);
    } catch (fallbackErr) {
      console.error('Both translation endpoints failed:', fallbackErr);
      throw err; // rethrow the original error
    }
  }

  // 3. Parse Google Translate output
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
      if (item && item[3]) {
        phonetic = item[3];
      }
    });
  }

  // Extract dictionary entries (only if primary succeeded since fallback doesn't request dt=bd)
  if (!usedFallback && data[1] && Array.isArray(data[1])) {
    data[1].forEach((cat) => {
      const partOfSpeech = cat[0];
      const words = cat[1] || [];
      const termsInfo = cat[2] || [];
      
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

      words.forEach(w => {
        if (w.toLowerCase() !== mainTranslation.toLowerCase() && !alternatives.includes(w)) {
          alternatives.push(w);
        }
      });
    });
  }

  const detectedLang = data[2] || sourceLang;

  const result = {
    sourceText: normalized,
    mainTranslation,
    detectedLanguage: detectedLang,
    phonetic,
    alternatives: alternatives.slice(0, 5),
    dictionary
  };

  // 4. Save into Cache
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
};
