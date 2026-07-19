import React, { useState, useEffect } from 'react';
import { RefreshCw, CheckCircle, Volume2, HelpCircle } from 'lucide-react';
import confetti from 'canvas-confetti';

const API_BASE = 'http://localhost:5000/api/v1';

export default function ReviewSession({ token, settings }) {
  const [dueCards, setDueCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [originalCount, setOriginalCount] = useState(0);

  const fetchDueCards = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/reviews/due?limit=25`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      setDueCards(data);
      setOriginalCount(data.length);
      setCurrentIndex(0);
      setIsFlipped(false);
      setSessionCompleted(false);
    } catch (err) {
      console.error('Failed to load due reviews:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDueCards();
  }, [token]);

  const handleSpeak = (text, lang) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang || 'en-US';
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleRate = async (rating) => {
    const currentCard = dueCards[currentIndex];
    if (!currentCard) return;

    try {
      // 1. Post rating to backend to update SM-2 parameters
      const response = await fetch(`${API_BASE}/reviews/${currentCard.id}/answer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ rating })
      });

      if (!response.ok) {
        throw new Error('Impossibile salvare il progresso di ripasso.');
      }

      // Speak on show back/rate
      handleSpeak(currentCard.word, currentCard.language);

      // 2. Queue logic
      if (rating === 'again') {
        // If the user forgot, append the card to the end of the deck to practice again in this session
        const updatedCards = [...dueCards];
        // Move current card to the end
        const cardToRepeat = { ...currentCard };
        updatedCards.push(cardToRepeat);
        setDueCards(updatedCards);
      }

      // Flip card back first, then progress index
      setIsFlipped(false);
      setTimeout(() => {
        if (currentIndex + 1 >= dueCards.length) {
          // Finished all cards in this session!
          setSessionCompleted(true);
          // Play confetti!
          confetti({
            particleCount: 150,
            spread: 80,
            origin: { y: 0.6 }
          });
        } else {
          setCurrentIndex(prev => prev + 1);
        }
      }, 200); // match flip animation delay
    } catch (err) {
      alert(err.message);
    }
  };

  // Blank out word in context sentence for quiz styling
  const getBlankedSentence = (sentence, word) => {
    if (!sentence) return '';
    // Case insensitive replace of word with blank
    const regex = new RegExp(`\\b${word}\\b`, 'gi');
    return sentence.replace(regex, '______');
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <p>Caricamento ripassi...</p>
      </div>
    );
  }

  if (sessionCompleted || dueCards.length === 0) {
    return (
      <div className="review-container">
        <div className="glass-panel review-complete" style={{ padding: '50px 40px', maxWidth: '500px' }}>
          <div className="success-icon-wrapper">
            <CheckCircle size={40} />
          </div>
          <h2>Ottimo Lavoro!</h2>
          <p style={{ color: 'var(--text-muted)' }}>
            Hai completato tutte le schede di ripasso previste per oggi. Continua a leggere per scoprire e salvare nuovi termini!
          </p>
          <button className="btn btn-primary" style={{ marginTop: '10px' }} onClick={fetchDueCards}>
            <RefreshCw size={18} /> Controlla Di Nuovo
          </button>
        </div>
      </div>
    );
  }

  const currentCard = dueCards[currentIndex];
  const progressPercent = Math.round((currentIndex / dueCards.length) * 100);

  return (
    <div className="review-container">
      
      {/* Progress Indicator */}
      <div className="review-progress-indicator">
        <div className="review-progress-text">
          <span>Ripasso in Corso</span>
          <span>{currentIndex + 1} di {dueCards.length} schede</span>
        </div>
        <div className="progress-bar-container" style={{ width: '100%' }}>
          <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
        </div>
      </div>

      {/* 3D Flipping Card */}
      <div className="review-card-wrapper">
        <div className={`flashcard ${isFlipped ? 'flipped' : ''}`} onClick={() => setIsFlipped(!isFlipped)}>
          
          {/* Card Front */}
          <div className="glass-panel card-face card-front">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span className="vocab-badge learning" style={{ alignSelf: 'center' }}>
                {currentCard.language?.toUpperCase() || 'IT'}
              </span>
              <span className="review-term">{currentCard.word}</span>
            </div>

            {currentCard.context && (
              <p className="review-sentence-blanked">
                " {getBlankedSentence(currentCard.context, currentCard.word)} "
              </p>
            )}

            <div className="hint-text">
              🖱️ Clicca sulla carta per visualizzare la risposta
            </div>
          </div>

          {/* Card Back */}
          <div className="glass-panel card-face card-back" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyCenter: 'center', gap: '10px', alignSelf: 'center' }}>
                <span className="review-term" style={{ color: 'var(--accent-color)' }}>{currentCard.translation}</span>
                <button
                  className="btn btn-secondary"
                  style={{ padding: '6px' }}
                  onClick={() => handleSpeak(currentCard.word, currentCard.language)}
                >
                  <Volume2 size={16} />
                </button>
              </div>
              <span className="vocab-card-lemma">Forma base (lemma): {currentCard.lemma}</span>
            </div>

            {currentCard.context && (
              <p className="vocab-card-context" style={{ fontStyle: 'italic', color: 'var(--text-main)', maxWidth: '90%' }}>
                "{currentCard.context}"
              </p>
            )}

            <div className="hint-text" style={{ color: 'var(--text-muted)' }}>
              Valuta la tua facilità di ricordo per pianificare il prossimo ripasso:
            </div>
          </div>

        </div>
      </div>

      {/* Action Rating Buttons */}
      <div className="review-actions">
        {isFlipped ? (
          <div className="review-rating-panel">
            <button className="rating-btn again" onClick={() => handleRate('again')}>
              <span className="rating-name" style={{ color: 'var(--color-danger)' }}>Ancora</span>
              <span className="rating-desc">Dimenticato</span>
            </button>
            <button className="rating-btn hard" onClick={() => handleRate('hard')}>
              <span className="rating-name" style={{ color: 'var(--color-learning)' }}>Difficile</span>
              <span className="rating-desc">Esitazione</span>
            </button>
            <button className="rating-btn good" onClick={() => handleRate('good')}>
              <span className="rating-name" style={{ color: 'var(--color-familiar)' }}>Bene</span>
              <span className="rating-desc">Ricordato</span>
            </button>
            <button className="rating-btn easy" onClick={() => handleRate('easy')}>
              <span className="rating-name" style={{ color: 'var(--color-known)' }}>Facile</span>
              <span className="rating-desc">Immediato</span>
            </button>
          </div>
        ) : (
          <button className="btn btn-primary" style={{ width: '100%', maxWidth: '500px', padding: '14px' }} onClick={() => setIsFlipped(true)}>
            Mostra Risposta
          </button>
        )}
      </div>

    </div>
  );
}
