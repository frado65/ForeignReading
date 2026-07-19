import React, { useState, useEffect } from 'react';
import { Search, Volume2, Edit2, Check, Trash2, GraduationCap } from 'lucide-react';

const API_BASE = 'http://localhost:5000/api/v1';

export default function VocabularyList({ token }) {
  const [vocab, setVocab] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [langFilter, setLangFilter] = useState('all');
  const [editingId, setEditingId] = useState(null);
  const [editTranslation, setEditTranslation] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchVocabulary = async () => {
    setLoading(true);
    try {
      const url = new URL(`${API_BASE}/vocabulary`);
      if (search) url.searchParams.append('search', search);
      if (statusFilter !== 'all') url.searchParams.append('status', statusFilter);
      if (langFilter !== 'all') url.searchParams.append('language', langFilter);

      const response = await fetch(url.toString(), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      setVocab(data);
    } catch (err) {
      console.error('Failed to load vocabulary:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVocabulary();
  }, [search, statusFilter, langFilter, token]);

  const handleSpeak = (text, lang) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang || 'en-US';
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleSaveTranslation = async (id, originalWord) => {
    try {
      const response = await fetch(`${API_BASE}/vocabulary/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ translation: editTranslation })
      });

      if (response.ok) {
        setEditingId(null);
        fetchVocabulary();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateStatus = async (id, newStatus) => {
    try {
      const response = await fetch(`${API_BASE}/vocabulary/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status: newStatus })
      });

      if (response.ok) {
        fetchVocabulary();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Rimuovere questa parola dal vocabolario?')) return;

    try {
      const response = await fetch(`${API_BASE}/vocabulary/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.ok) {
        fetchVocabulary();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <>
      <div className="page-header">
        <h1>Vocabolario Personale</h1>
      </div>

      {/* Controls: Search, filters */}
      <div className="vocab-controls">
        <div className="vocab-search-wrapper glass-panel" style={{ display: 'flex', alignItems: 'center', padding: '0 15px' }}>
          <Search size={20} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="input-field"
            style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}
            placeholder="Cerca parole, lemmi o traduzioni..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="vocab-filter-wrapper">
          <select
            className="select-field glass-panel"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Tutti gli stati</option>
            <option value="learning">In Apprendimento</option>
            <option value="familiar">Familiari</option>
            <option value="known">Conosciute</option>
          </select>
        </div>

        <div className="vocab-filter-wrapper">
          <select
            className="select-field glass-panel"
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
          >
            <option value="all">Tutte le lingue</option>
            <option value="en">Inglese (en)</option>
            <option value="es">Spagnolo (es)</option>
            <option value="fr">Francese (fr)</option>
            <option value="de">Tedesco (de)</option>
            <option value="it">Italiano (it)</option>
          </select>
        </div>
      </div>

      {/* Grid List */}
      {loading && vocab.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px' }}>Caricamento parole...</div>
      ) : vocab.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
          <GraduationCap size={48} style={{ margin: '0 auto 15px', display: 'block' }} />
          <p>Nessun termine corrisponde ai criteri di ricerca selezionati.</p>
        </div>
      ) : (
        <div className="vocab-grid">
          {vocab.map((entry) => (
            <div key={entry.id} className="glass-panel vocab-card">
              
              <div className="vocab-card-header">
                <div className="vocab-word-info">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="vocab-card-word">{entry.word}</span>
                    <span className="vocab-card-lemma">({entry.lemma})</span>
                  </div>
                  
                  {/* Language Indicator */}
                  {entry.language && (
                    <span className="vocab-badge familiar" style={{ fontSize: '0.65rem', alignSelf: 'flex-start', padding: '1px 5px', marginTop: '4px' }}>
                      {entry.language.toUpperCase()}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '5px' }}>
                  <button
                    className="btn btn-secondary"
                    style={{ padding: '6px' }}
                    onClick={() => handleSpeak(entry.word, entry.language)}
                  >
                    <Volume2 size={14} />
                  </button>
                  <button
                    className="btn btn-danger"
                    style={{ padding: '6px' }}
                    onClick={() => handleDelete(entry.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {/* Translation (Editable) */}
              <div>
                <span className="settings-label" style={{ fontSize: '0.75rem' }}>Traduzione</span>
                {editingId === entry.id ? (
                  <div style={{ display: 'flex', gap: '5px', marginTop: '4px' }}>
                    <input
                      type="text"
                      className="input-field"
                      style={{ padding: '6px 10px', fontSize: '0.9rem' }}
                      value={editTranslation}
                      onChange={(e) => setEditTranslation(e.target.value)}
                    />
                    <button
                      className="btn btn-primary"
                      style={{ padding: '6px 10px' }}
                      onClick={() => handleSaveTranslation(entry.id, entry.word)}
                    >
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                    <span className="vocab-card-translation">{entry.translation}</span>
                    <button
                      className="btn"
                      style={{ padding: '4px', background: 'transparent', color: 'var(--text-muted)' }}
                      onClick={() => {
                        setEditingId(entry.id);
                        setEditTranslation(entry.translation);
                      }}
                    >
                      <Edit2 size={12} />
                    </button>
                  </div>
                )}
              </div>

              {/* Context original sentence */}
              {entry.context && (
                <div>
                  <span className="settings-label" style={{ fontSize: '0.75rem' }}>Esempio di Contesto</span>
                  <p className="vocab-card-context" style={{ marginTop: '4px' }}>
                    {entry.context}
                  </p>
                </div>
              )}

              {/* Card Footer */}
              <div className="vocab-card-footer">
                <span>Incontri: {entry.encounter_count}</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {['learning', 'familiar', 'known'].map((st) => (
                    <button
                      key={st}
                      className={`btn ${entry.status === st ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: '0.65rem', padding: '2px 6px', borderRadius: '4px' }}
                      onClick={() => handleUpdateStatus(entry.id, st)}
                    >
                      {st === 'learning' ? 'Studio' : st === 'familiar' ? 'Nota' : 'Nota+'}
                    </button>
                  ))}
                </div>
              </div>

            </div>
          ))}
        </div>
      )}
    </>
  );
}
