import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Play, Volume2, BookOpen, ChevronLeft, ChevronRight, Check, Plus, Edit2, Trash2 } from 'lucide-react';

const API_BASE = 'http://localhost:5000/api/v1';
const PARAGRAPHS_PER_PAGE = 10;

const getPageContentRange = (content, page) => {
  const parts = content.split(/(\n+)/);
  const paragraphCount = Math.ceil(parts.length / 2);
  const firstParagraph = Math.min(page * PARAGRAPHS_PER_PAGE, paragraphCount - 1);
  const lastParagraph = Math.min(firstParagraph + PARAGRAPHS_PER_PAGE, paragraphCount);

  let start = 0;
  for (let index = 0; index < firstParagraph * 2; index += 1) {
    start += parts[index].length;
  }

  let end = start;
  const lastPartIndex = (lastParagraph - 1) * 2;
  for (let index = firstParagraph * 2; index <= lastPartIndex; index += 1) {
    end += parts[index].length;
  }

  return { start, end, content: content.slice(start, end) };
};

export default function DocumentReader({ token, documentId, settings, onSelectDocument }) {
  const [docData, setDocData] = useState(null);
  const [vocabMap, setVocabMap] = useState({});
  const [activeToken, setActiveToken] = useState(null);
  const [popupData, setPopupData] = useState(null);
  const [popupPos, setPopupPos] = useState({ top: 0, left: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Custom definitions/notes
  const [editingTranslation, setEditingTranslation] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  // Layout configs
  const [fontSize, setFontSize] = useState(settings?.font_size || 18);
  const [fontFamily, setFontFamily] = useState(settings?.font_family || 'sans-serif');
  const [lineHeight, setLineHeight] = useState(settings?.line_height || 1.6);
  const [margins, setMargins] = useState(settings?.margins || 'normal');

  // Edit document states
  const [isEditingDocText, setIsEditingDocText] = useState(false);
  const [editableTitle, setEditableTitle] = useState('');
  const [editableContent, setEditableContent] = useState('');
  const [editingPage, setEditingPage] = useState(0);
  const [savingDocText, setSavingDocText] = useState(false);

  // Progress tracking
  const [paragraphIndex, setParagraphIndex] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);
  const readerRef = useRef(null);
  const timeAccumulator = useRef(0);
  const timerId = useRef(null);

  const progressStateRef = useRef({ currentPage: 0, paragraphIndex: 0 });
  useEffect(() => {
    progressStateRef.current = { currentPage, paragraphIndex };
  }, [currentPage, paragraphIndex]);

  // Load document and vocabulary
  const loadDocument = async () => {
    if (!documentId) return;
    setLoading(true);
    try {
      // 1. Fetch document text and progress
      const docRes = await fetch(`${API_BASE}/documents/${documentId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await docRes.json();
      setDocData(data.document);
      const lastParagraph = data.progress?.last_paragraph_index || 0;
      setParagraphIndex(lastParagraph);
      setCurrentPage(Math.floor(lastParagraph / PARAGRAPHS_PER_PAGE));

      // 2. Fetch vocabulary list to build map for word highlighting
      const vocabRes = await fetch(`${API_BASE}/vocabulary`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const vocabData = await vocabRes.json();
      
      const map = {};
      vocabData.forEach(entry => {
        // Map word surface form (lowercased) to entry
        map[entry.word.toLowerCase()] = entry;
      });
      setVocabMap(map);
    } catch (err) {
      console.error(err);
      setError('Impossibile caricare il documento.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDocText = async () => {
    if (!editableTitle.trim()) {
      alert('Il titolo non può essere vuoto.');
      return;
    }
    if (!editableContent.trim()) {
      alert('Il contenuto non può essere vuoto.');
      return;
    }
    setSavingDocText(true);
    try {
      const updatedTitle = editableTitle.trim();
      const originalContent = docData.content;
      const { start, end } = getPageContentRange(originalContent, editingPage);
      const updatedFullContent = `${originalContent.slice(0, start)}${editableContent}${originalContent.slice(end)}`;

      const res = await fetch(`${API_BASE}/documents/${documentId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title: updatedTitle,
          content: updatedFullContent
        })
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || 'Failed to update document');
      }

      setDocData(prev => ({
        ...prev,
        title: updatedTitle,
        content: updatedFullContent
      }));

      const updatedPageCount = Math.max(1, Math.ceil(updatedFullContent.split(/\n+/).length / PARAGRAPHS_PER_PAGE));
      const nextPage = Math.min(editingPage, updatedPageCount - 1);
      setCurrentPage(nextPage);
      setParagraphIndex(nextPage * PARAGRAPHS_PER_PAGE);
      setIsEditingDocText(false);
    } catch (err) {
      console.error(err);
      alert(`Errore durante il salvataggio del documento: ${err.message}`);
    } finally {
      setSavingDocText(false);
    }
  };

  useEffect(() => {
    loadDocument();
  }, [documentId, token]);

  // Keep track of active study time
  useEffect(() => {
    timeAccumulator.current = 0;
    timerId.current = setInterval(() => {
      timeAccumulator.current += 1;
    }, 1000);

    // Periodic progress saver (every 10 seconds)
    const saverId = setInterval(() => {
      saveProgress();
    }, 10000);

    return () => {
      clearInterval(timerId.current);
      clearInterval(saverId);
      saveProgress(); // Final save on leave
    };
  }, [documentId]);

  // Memoized tokenized content
  const parsedParagraphs = useMemo(() => {
    if (!docData) return [];
    const paragraphs = docData.content.split(/\n+/);
    return paragraphs.map((paraText, pIdx) => {
      const sentences = paraText.split(/(?<=[.?!])\s+/);
      return {
        pIdx,
        sentences: sentences.map((sentText, sIdx) => {
          const tokens = sentText.split(/(\b\w+(?:'\w+)?\b)/g);
          return {
            sIdx,
            sentText,
            tokens: tokens.map((tok, tIdx) => {
              const isWord = /\w+/.test(tok);
              const cleanWord = isWord ? tok.replace(/[^\w']/g, '') : null;
              return {
                tIdx,
                tok,
                isWord,
                cleanWord
              };
            })
          };
        })
      };
    });
  }, [docData]);

  const totalParagraphs = parsedParagraphs.length;
  const totalPages = Math.ceil(totalParagraphs / PARAGRAPHS_PER_PAGE) || 1;

  const saveProgress = async () => {
    if (!documentId || timeAccumulator.current === 0) return;

    const timeToSend = timeAccumulator.current;
    timeAccumulator.current = 0; // reset local count

    const { currentPage: currPage, paragraphIndex: currParaIdx } = progressStateRef.current;

    // Calculate progress percentage
    const totalPagesVal = Math.ceil(parsedParagraphs.length / PARAGRAPHS_PER_PAGE) || 1;
    const percentage = totalPagesVal > 1 
      ? Math.min(100, Math.round((currPage / (totalPagesVal - 1)) * 100))
      : 100;

    try {
      await fetch(`${API_BASE}/documents/${documentId}/progress`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          lastParagraphIndex: currParaIdx,
          progressPercentage: percentage,
          additionalReadingTimeSeconds: timeToSend
        })
      });
    } catch (err) {
      console.error('Failed to save reading progress:', err);
    }
  };

  // Scroll to last saved paragraph index
  useEffect(() => {
    if (docData && readerRef.current) {
      const paragraphs = readerRef.current.querySelectorAll('.reader-paragraph');
      const localIndex = paragraphIndex % PARAGRAPHS_PER_PAGE;
      if (paragraphs && paragraphs[localIndex]) {
        paragraphs[localIndex].scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [docData]);

  // TTS helper
  const handleSpeak = (text, lang) => {
    if ('speechSynthesis' in window) {
      // Cancel ongoing speech
      window.speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang || 'en-US';
      utterance.rate = 0.85; // slightly slower for language learners
      window.speechSynthesis.speak(utterance);
    } else {
      alert('Sintesi vocale non supportata da questo browser.');
    }
  };

  // Click on a word
  const handleTokenClick = async (e, word, sentenceContext) => {
    e.stopPropagation();
    
    // Clear selection so single click clears any active drag selection
    if (window.getSelection) {
      window.getSelection().removeAllRanges();
    }

    setActiveToken(word);
    setIsEditing(false);
    
    // Position popup near the clicked word
    const rect = e.target.getBoundingClientRect();
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const scrollLeft = window.scrollX || document.documentElement.scrollLeft;

    // Center above or below the word
    setPopupPos({
      top: rect.bottom + scrollTop + 8, // place slightly below the word
      left: Math.max(10, Math.min(window.innerWidth - 300, rect.left + scrollLeft - 130))
    });

    const isWordSaved = vocabMap[word.toLowerCase()];

    if (isWordSaved) {
      // Load saved vocabulary word instead of translating from scratch
      setPopupData({
        word: isWordSaved.word,
        translation: isWordSaved.translation,
        phonetic: '',
        alternatives: [],
        dictionary: [],
        context: isWordSaved.context,
        status: isWordSaved.status,
        savedId: isWordSaved.id
      });
      setEditingTranslation(isWordSaved.translation);
      
      // Speak immediately if auto-play is preferred
      handleSpeak(isWordSaved.word, docData?.source_language);
      return;
    }

    // Call API for translate
    setPopupData({ word, loading: true });
    
    try {
      const response = await fetch(`${API_BASE}/translations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          text: word,
          sourceLanguage: docData.source_language,
          targetLanguage: settings?.native_language || 'it'
        })
      });

      if (!response.ok) {
        throw new Error('Translation failed');
      }

      const data = await response.json();

      setPopupData({
        word,
        translation: data.mainTranslation,
        phonetic: data.phonetic || '',
        alternatives: data.alternatives || [],
        dictionary: data.dictionary || [],
        context: sentenceContext,
        status: null,
        savedId: null
      });
      setEditingTranslation(data.mainTranslation);

      // Speech synthesis
      handleSpeak(word, docData.source_language);

      // Auto save if enabled in settings
      if (settings?.auto_save) {
        saveToVocabDirectly(word, data.mainTranslation, sentenceContext);
      }
    } catch (err) {
      console.error(err);
      setPopupData({
        word,
        translation: 'Errore traduzione',
        error: true,
        context: sentenceContext
      });
    }
  };

  const fetchTranslationForPhrase = async (text, sentenceContext) => {
    setActiveToken(text);
    setIsEditing(false);
    
    // Check if it's a single word and if we have it saved in vocabulary
    const cleanWord = text.replace(/[^\w']/g, '').trim();
    const isWordSaved = vocabMap[cleanWord.toLowerCase()];

    if (isWordSaved && text.split(/\s+/).length === 1) {
      setPopupData({
        word: isWordSaved.word,
        translation: isWordSaved.translation,
        phonetic: '',
        alternatives: [],
        dictionary: [],
        context: isWordSaved.context,
        status: isWordSaved.status,
        savedId: isWordSaved.id
      });
      setEditingTranslation(isWordSaved.translation);
      handleSpeak(isWordSaved.word, docData?.source_language);
      return;
    }

    setPopupData({ word: text, loading: true });
    
    try {
      const response = await fetch(`${API_BASE}/translations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          text: text,
          sourceLanguage: docData.source_language,
          targetLanguage: settings?.native_language || 'it'
        })
      });

      if (!response.ok) {
        throw new Error('Translation failed');
      }

      const data = await response.json();

      setPopupData({
        word: text,
        translation: data.mainTranslation,
        phonetic: data.phonetic || '',
        alternatives: data.alternatives || [],
        dictionary: data.dictionary || [],
        context: sentenceContext,
        status: null,
        savedId: null
      });
      setEditingTranslation(data.mainTranslation);

      handleSpeak(text, docData.source_language);

      if (settings?.auto_save) {
        saveToVocabDirectly(text, data.mainTranslation, sentenceContext);
      }
    } catch (err) {
      console.error(err);
      setPopupData({
        word: text,
        translation: 'Errore traduzione',
        error: true,
        context: sentenceContext
      });
    }
  };

  const handleTextSelection = (e) => {
    if (e.target.closest('.translation-popup') || e.target.closest('.reader-settings-panel')) return;

    const selection = window.getSelection();
    if (!selection) return;

    const selectedText = selection.toString().trim();
    if (selectedText.length > 0) {
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        const scrollTop = window.scrollY || document.documentElement.scrollTop;
        const scrollLeft = window.scrollX || document.documentElement.scrollLeft;

        setPopupPos({
          top: rect.bottom + scrollTop + 8,
          left: Math.max(10, Math.min(window.innerWidth - 300, rect.left + scrollLeft - 130))
        });

        const anchorParent = selection.anchorNode.parentElement;
        const sentenceEl = anchorParent.closest('.reader-sentence') || anchorParent.closest('.reader-paragraph');
        const sentenceContext = sentenceEl ? sentenceEl.textContent.trim() : '';

        fetchTranslationForPhrase(selectedText, sentenceContext);
      }
    }
  };

  const saveToVocabDirectly = async (word, translation, context) => {
    try {
      const res = await fetch(`${API_BASE}/vocabulary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          word,
          lemma: word.toLowerCase(),
          translation,
          context,
          documentId,
          status: 'learning'
        })
      });

      if (res.ok) {
        const body = await res.json();
        const updatedMap = { ...vocabMap };
        updatedMap[word.toLowerCase()] = body.entry;
        setVocabMap(updatedMap);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Add word to vocabulary manually from popup
  const handleSaveWord = async () => {
    if (!popupData) return;
    
    try {
      const response = await fetch(`${API_BASE}/vocabulary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          word: popupData.word,
          lemma: popupData.word.toLowerCase(),
          translation: editingTranslation,
          context: popupData.context,
          documentId,
          status: 'learning'
        })
      });

      if (!response.ok) throw new Error();

      const data = await response.json();
      
      // Update local state
      const updatedMap = { ...vocabMap };
      updatedMap[popupData.word.toLowerCase()] = data.entry;
      setVocabMap(updatedMap);

      setPopupData(prev => ({
        ...prev,
        status: data.entry.status,
        savedId: data.entry.id,
        translation: editingTranslation
      }));
    } catch (err) {
      console.error('Failed to save word:', err);
    }
  };

  // Update vocab status in popup
  const handleUpdateStatus = async (newStatus) => {
    if (!popupData?.savedId) return;

    try {
      const response = await fetch(`${API_BASE}/vocabulary/${popupData.savedId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status: newStatus })
      });

      if (response.ok) {
        const updated = await response.json();
        const updatedMap = { ...vocabMap };
        updatedMap[popupData.word.toLowerCase()] = updated;
        setVocabMap(updatedMap);

        setPopupData(prev => ({ ...prev, status: newStatus }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Update translation in popup
  const handleSaveEditedTranslation = async () => {
    if (!popupData?.savedId) {
      // Just update locally, it'll save when user clicks "Salva"
      setPopupData(prev => ({ ...prev, translation: editingTranslation }));
      setIsEditing(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/vocabulary/${popupData.savedId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ translation: editingTranslation })
      });

      if (response.ok) {
        const updated = await response.json();
        const updatedMap = { ...vocabMap };
        updatedMap[popupData.word.toLowerCase()] = updated;
        setVocabMap(updatedMap);

        setPopupData(prev => ({ ...prev, translation: editingTranslation }));
        setIsEditing(false);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Remove word from vocabulary in popup
  const handleDeleteWord = async () => {
    if (!popupData?.savedId) return;

    try {
      const response = await fetch(`${API_BASE}/vocabulary/${popupData.savedId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.ok) {
        const updatedMap = { ...vocabMap };
        delete updatedMap[popupData.word.toLowerCase()];
        setVocabMap(updatedMap);

        setPopupData(prev => ({ ...prev, status: null, savedId: null }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Close popup
  useEffect(() => {
    const handleClose = () => {
      setActiveToken(null);
      setPopupData(null);
      if (window.getSelection) {
        window.getSelection().removeAllRanges();
      }
    };

    window.addEventListener('click', handleClose);
    return () => window.removeEventListener('click', handleClose);
  }, []);

  if (!documentId) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '15px' }}>
        <BookOpen size={48} style={{ color: 'var(--text-muted)' }} />
        <p style={{ color: 'var(--text-muted)' }}>Nessun documento aperto. Seleziona un testo dalla Dashboard.</p>
        <button className="btn btn-primary" onClick={() => onSelectDocument(null)}>
          Torna alla Libreria
        </button>
      </div>
    );
  }

  if (loading && !docData) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <p>Caricamento testo...</p>
      </div>
    );
  }

  const handlePrevPage = () => {
    if (currentPage > 0) {
      const prevPage = currentPage - 1;
      setCurrentPage(prevPage);
      setParagraphIndex(prevPage * PARAGRAPHS_PER_PAGE);
      if (readerRef.current) {
        readerRef.current.scrollTop = 0;
      }
    }
  };

  const handleNextPage = () => {
    if (currentPage < totalPages - 1) {
      const nextPage = currentPage + 1;
      setCurrentPage(nextPage);
      setParagraphIndex(nextPage * PARAGRAPHS_PER_PAGE);
      if (readerRef.current) {
        readerRef.current.scrollTop = 0;
      }
    }
  };

  // Render visible page content from memoized paragraphs
  const renderTextContent = () => {
    if (!docData || parsedParagraphs.length === 0) return null;

    const startIndex = currentPage * PARAGRAPHS_PER_PAGE;
    const endIndex = Math.min(startIndex + PARAGRAPHS_PER_PAGE, parsedParagraphs.length);
    const visibleParagraphs = parsedParagraphs.slice(startIndex, endIndex);

    return visibleParagraphs.map(({ pIdx, sentences }) => {
      return (
        <p 
          key={pIdx} 
          className="reader-paragraph"
          onClick={() => setParagraphIndex(pIdx)}
          style={{ opacity: paragraphIndex === pIdx ? 1 : 0.85 }}
        >
          {sentences.map(({ sIdx, tokens, sentText }) => {
            const sentenceContext = sentText.trim();

            return (
              <span key={sIdx} className="reader-sentence">
                {tokens.map(({ tIdx, tok, isWord, cleanWord }) => {
                  if (isWord) {
                    const lowerWord = cleanWord.toLowerCase();
                    const vocabEntry = vocabMap[lowerWord];
                    
                    let highlightClass = '';
                    if (vocabEntry) {
                      if (vocabEntry.status === 'learning') highlightClass = 'vocab-learning';
                      else if (vocabEntry.status === 'familiar') highlightClass = 'vocab-familiar';
                      else if (vocabEntry.status === 'known') highlightClass = 'vocab-known';
                    }

                    const isSelected = activeToken && (
                      activeToken.toLowerCase() === lowerWord ||
                      activeToken.toLowerCase().split(/\s+/).map(w => w.replace(/[^\w']/g, '').trim()).includes(lowerWord)
                    );

                    return (
                      <span
                        key={tIdx}
                        className={`reader-token ${highlightClass} ${isSelected ? 'active-selection' : ''}`}
                        onClick={(e) => handleTokenClick(e, cleanWord, sentenceContext)}
                        style={{ cursor: 'pointer', userSelect: 'text' }}
                      >
                        {tok}
                      </span>
                    );
                  } else {
                    return <span key={tIdx} className="punctuation">{tok}</span>;
                  }
                })}
                {' '}
              </span>
            );
          })}
        </p>
      );
    });
  };

  return (
    <>
      <div className="page-header" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <button className="btn btn-secondary" style={{ padding: '8px 12px' }} onClick={() => onSelectDocument(null)}>
            <ChevronLeft size={20} /> Libreria
          </button>
          <h1 style={{ fontSize: '1.6rem' }}>{docData?.title}</h1>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          {!isEditingDocText && (
            <button
              className="btn btn-secondary"
              onClick={() => {
                setEditableTitle(docData?.title || '');
                const pageRange = getPageContentRange(docData?.content || '', currentPage);
                setEditingPage(currentPage);
                setEditableContent(pageRange.content);
                setIsEditingDocText(true);
              }}
              title="Modifica il documento"
            >
              <Edit2 size={18} /> Modifica Testo
            </button>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => handleSpeak(docData?.content?.substring(0, 500), docData?.source_language)}
            title="Ascolta i primi paragrafi"
          >
            <Volume2 size={18} /> Ascolta Testo
          </button>
        </div>
      </div>

      <div className="reader-container">
        
        {/* Left Column: Text Panel & Pagination / Edit mode */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', width: '100%' }}>
          {isEditingDocText ? (
            <div className="glass-panel" style={{ padding: '30px', display: 'flex', flexDirection: 'column', gap: '20px', minHeight: '70vh' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Titolo Documento</label>
                <input
                  type="text"
                  className="form-control"
                  style={{ fontSize: '1.2rem', padding: '10px 15px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                  value={editableTitle}
                  onChange={(e) => setEditableTitle(e.target.value)}
                  placeholder="Inserisci il titolo..."
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Contenuto pagina {editingPage + 1}</label>
                <textarea
                  className="form-control"
                  style={{ flex: 1, minHeight: '40vh', padding: '15px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', fontFamily: 'inherit', fontSize: '1rem', lineHeight: '1.6', resize: 'vertical' }}
                  value={editableContent}
                  onChange={(e) => setEditableContent(e.target.value)}
                  placeholder="Scrivi o incolla il testo della pagina qui..."
                />
              </div>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setIsEditingDocText(false)}
                  disabled={savingDocText}
                >
                  Annulla
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleSaveDocText}
                  disabled={savingDocText}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                  {savingDocText ? 'Salvataggio...' : (
                    <>
                      <Check size={18} /> Salva Modifiche
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div
                ref={readerRef}
                className={`glass-panel reader-text-wrapper font-${fontFamily} size-${fontSize === 14 ? 'small' : fontSize === 22 ? 'large' : fontSize === 26 ? 'xlarge' : 'medium'} line-${lineHeight.toString().replace('.', '-')} margin-${margins}`}
                style={{ height: '70vh', overflowY: 'auto' }}
                onMouseUp={handleTextSelection}
                onTouchEnd={handleTextSelection}
              >
                {renderTextContent()}
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="glass-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 24px', borderRadius: '12px' }}>
                  <button
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '5px', opacity: currentPage === 0 ? 0.5 : 1, cursor: currentPage === 0 ? 'not-allowed' : 'pointer' }}
                    onClick={handlePrevPage}
                    disabled={currentPage === 0}
                  >
                    <ChevronLeft size={16} /> Precedente
                  </button>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    Pagina {currentPage + 1} di {totalPages}
                  </span>
                  <button
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '5px', opacity: currentPage === totalPages - 1 ? 0.5 : 1, cursor: currentPage === totalPages - 1 ? 'not-allowed' : 'pointer' }}
                    onClick={handleNextPage}
                    disabled={currentPage === totalPages - 1}
                  >
                    Successiva <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Reader Layout Controls Panel */}
        <div className="glass-panel reader-settings-panel">
          <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BookOpen size={18} /> Preferenze Lettore
          </h3>

          <div className="settings-group">
            <span className="settings-label">Tipo Carattere</span>
            <div className="settings-options">
              {['sans-serif', 'serif', 'dyslexic'].map(f => (
                <button
                  key={f}
                  className={`settings-opt-btn ${fontFamily === f ? 'active' : ''}`}
                  onClick={() => setFontFamily(f)}
                >
                  {f === 'sans-serif' ? 'Sans' : f === 'serif' ? 'Serif' : 'Dyslexic'}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-group">
            <span className="settings-label">Dimensione Testo</span>
            <div className="settings-options">
              {[14, 18, 22, 26].map(s => (
                <button
                  key={s}
                  className={`settings-opt-btn ${fontSize === s ? 'active' : ''}`}
                  onClick={() => setFontSize(s)}
                >
                  {s}px
                </button>
              ))}
            </div>
          </div>

          <div className="settings-group">
            <span className="settings-label">Spaziatura Righe</span>
            <div className="settings-options">
              {[1.4, 1.6, 1.8].map(lh => (
                <button
                  key={lh}
                  className={`settings-opt-btn ${lineHeight === lh ? 'active' : ''}`}
                  onClick={() => setLineHeight(lh)}
                >
                  {lh}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-group">
            <span className="settings-label">Margini Layout</span>
            <div className="settings-options">
              {['narrow', 'normal', 'wide'].map(m => (
                <button
                  key={m}
                  className={`settings-opt-btn ${margins === m ? 'active' : ''}`}
                  onClick={() => setMargins(m)}
                >
                  {m === 'narrow' ? 'Centro' : m === 'wide' ? 'Largo' : 'Normale'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginTop: '20px', fontSize: '0.8rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border-color)', paddingTop: '15px' }}>
            <p>💡 Fai clic su una qualsiasi parola del testo per visualizzarne istantaneamente la traduzione, la pronuncia e salvarla nel tuo vocabolario personale.</p>
          </div>
        </div>
      </div>

      {/* Floating Translate Popup */}
      {popupData && (
        <div 
          className="translation-popup"
          style={{ top: `${popupPos.top}px`, left: `${popupPos.left}px` }}
          onClick={(e) => e.stopPropagation()} // don't trigger window close
        >
          {popupData.loading ? (
            <div style={{ textAlign: 'center', padding: '10px 0', fontSize: '0.9rem' }}>
              Traduzione in corso...
            </div>
          ) : popupData.error ? (
            <div style={{ fontSize: '0.9rem', color: 'var(--color-danger)' }}>
              Errore di traduzione.
            </div>
          ) : (
            <>
              <div className="popup-header">
                <div>
                  <span className="popup-word">{popupData.word}</span>
                  {popupData.phonetic && <span className="popup-phonetic"> {popupData.phonetic}</span>}
                </div>
                
                <button 
                  className="btn btn-secondary" 
                  style={{ padding: '6px' }}
                  onClick={() => handleSpeak(popupData.word, docData?.source_language)}
                  title="Ascolta Pronuncia"
                >
                  <Volume2 size={16} />
                </button>
              </div>

              <div>
                <span className="settings-label">Traduzione</span>
                {isEditing ? (
                  <div style={{ display: 'flex', gap: '5px', marginTop: '4px' }}>
                    <input
                      type="text"
                      className="input-field"
                      style={{ padding: '6px 10px', fontSize: '0.9rem' }}
                      value={editingTranslation}
                      onChange={(e) => setEditingTranslation(e.target.value)}
                    />
                    <button className="btn btn-primary" style={{ padding: '6px 10px' }} onClick={handleSaveEditedTranslation}>
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                    <span className="popup-translation">{popupData.translation}</span>
                    <button className="btn" style={{ padding: '4px', background: 'transparent', color: 'var(--text-muted)' }} onClick={() => setIsEditing(true)}>
                      <Edit2 size={14} />
                    </button>
                  </div>
                )}
              </div>

              {popupData.dictionary && popupData.dictionary.length > 0 && (
                <div>
                  <span className="settings-label">Alternative</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                    {popupData.alternatives.slice(0, 3).map((alt, idx) => (
                      <span 
                        key={idx} 
                        style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.06)', padding: '2px 6px', borderRadius: '4px', cursor: 'pointer' }}
                        onClick={() => {
                          setEditingTranslation(alt);
                          if (popupData.savedId) {
                            setPopupData(prev => ({ ...prev, translation: alt }));
                          }
                        }}
                      >
                        {alt}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {popupData.context && (
                <div>
                  <span className="settings-label">Contesto</span>
                  <p className="popup-context" style={{ marginTop: '4px' }}>
                    {popupData.context}
                  </p>
                </div>
              )}

              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                {popupData.status ? (
                  <>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {['learning', 'familiar', 'known'].map(st => (
                        <button
                          key={st}
                          type="button"
                          className={`btn ${popupData.status === st ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ fontSize: '0.7rem', padding: '4px 8px', borderRadius: '4px' }}
                          onClick={() => handleUpdateStatus(st)}
                        >
                          {st === 'learning' ? 'Studio' : st === 'familiar' ? 'Nota' : 'Nota+'}
                        </button>
                      ))}
                    </div>
                    
                    <button className="btn btn-danger" style={{ padding: '6px' }} onClick={handleDeleteWord} title="Rimuovi dal Vocabolario">
                      <Trash2 size={14} />
                    </button>
                  </>
                ) : (
                  <button className="btn btn-primary" style={{ width: '100%' }} onClick={handleSaveWord}>
                    <Plus size={16} /> Salva nel Vocabolario
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
