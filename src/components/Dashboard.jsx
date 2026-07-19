import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, GraduationCap, Calendar, Plus, Trash2, CheckCircle, Clock, Upload } from 'lucide-react';

const API_BASE = 'http://localhost:5000/api/v1';

export default function Dashboard({ token, onSelectDocument }) {
  const [docs, setDocs] = useState([]);
  const [stats, setStats] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  
  // New document form state
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newLang, setNewLang] = useState('en');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Drag and drop / file input states
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = (file) => {
    if (!file) return;
    
    // Check file format
    if (!file.name.endsWith('.txt') && file.type !== 'text/plain') {
      setError('Formato non supportato. Per favore, carica un file di testo (.txt)');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      setNewContent(text);
      
      // Auto-set title from file name
      if (!newTitle) {
        const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        setNewTitle(nameWithoutExt);
      }
    };
    reader.onerror = () => {
      setError('Errore nella lettura del file.');
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    setError('');
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    setError('');
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const fetchDashboardData = async () => {
    try {
      // Fetch documents
      const docsRes = await fetch(`${API_BASE}/documents`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const docsData = await docsRes.json();
      setDocs(docsData);

      // Fetch stats
      const statsRes = await fetch(`${API_BASE}/reviews/stats`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const statsData = await statsRes.json();
      setStats(statsData);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [token]);

  const handleImportDocument = async (e) => {
    e.preventDefault();
    if (!newTitle || !newContent) return;

    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title: newTitle,
          content: newContent,
          sourceLanguage: newLang
        })
      });

      if (!response.ok) {
        throw new Error("Errore durante l'importazione del testo.");
      }

      setNewTitle('');
      setNewContent('');
      setShowImportModal(false);
      fetchDashboardData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteDocument = async (e, docId) => {
    e.stopPropagation(); // Stop clicking card triggers
    if (!confirm('Sei sicuro di voler eliminare questo documento? La cronologia delle letture andrà persa.')) {
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/documents/${docId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.ok) {
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to delete document:', err);
    }
  };

  // Helper to format duration
  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  };

  // Helper to generate contributions grid
  const renderContributions = () => {
    if (!stats || !stats.sessions) return null;

    // We'll render the last 24 weeks (168 days)
    const totalDays = 168;
    const days = [];
    const today = new Date();
    
    // Map dates to duration
    const sessionMap = {};
    stats.sessions.forEach(s => {
      sessionMap[s.date] = s.duration;
    });

    for (let i = totalDays - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const duration = sessionMap[dateStr] || 0;
      
      // Determine intensity level 0 to 4
      let level = 0;
      if (duration > 0 && duration < 60) level = 1;      // < 1 min
      else if (duration >= 60 && duration < 300) level = 2; // 1-5 mins
      else if (duration >= 300 && duration < 900) level = 3; // 5-15 mins
      else if (duration >= 900) level = 4;                 // > 15 mins

      days.push({ dateStr, duration, level });
    }

    // Group days by columns (weeks)
    const weeks = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }

    const levelColors = [
      'rgba(255, 255, 255, 0.05)',
      'rgba(99, 102, 241, 0.25)',
      'rgba(99, 102, 241, 0.45)',
      'rgba(99, 102, 241, 0.7)',
      'rgba(99, 102, 241, 1)'
    ];

    // Light mode / sepia adjustments
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const isLightOrSepia = currentTheme === 'light' || currentTheme === 'sepia';
    
    const baseColor = isLightOrSepia ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)';
    const filledColors = isLightOrSepia 
      ? [baseColor, 'rgba(79, 70, 229, 0.25)', 'rgba(79, 70, 229, 0.45)', 'rgba(79, 70, 229, 0.7)', 'rgba(79, 70, 229, 1)']
      : levelColors;

    return (
      <div className="contrib-container" style={{ marginTop: '10px' }}>
        <div style={{ display: 'flex', gap: '3px' }}>
          {weeks.map((week, wIdx) => (
            <div key={wIdx} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {week.map((day, dIdx) => (
                <div
                  key={dIdx}
                  className="contrib-day"
                  style={{
                    backgroundColor: filledColors[day.level],
                    width: '11px',
                    height: '11px',
                    borderRadius: '2px'
                  }}
                  title={`${day.dateStr}: ${formatTime(day.duration)} di lettura`}
                />
              ))}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '8px' }}>
          <span>{totalDays} giorni fa</span>
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <span>Meno</span>
            {[0, 1, 2, 3, 4].map(l => (
              <div key={l} style={{ width: '9px', height: '9px', backgroundColor: filledColors[l], borderRadius: '1px' }} />
            ))}
            <span>Più</span>
          </div>
          <span>Oggi</span>
        </div>
      </div>
    );
  };

  const vocabularySaved = stats ? stats.counts.total : 0;
  const reviewDueCount = stats ? stats.counts.due : 0;
  const dailyGoalSec = stats ? stats.dailyGoalSeconds : 600;
  const readingSecToday = stats ? stats.readingSecondsToday : 0;
  const progressPercent = Math.min(100, Math.round((readingSecToday / dailyGoalSec) * 100));

  return (
    <>
      <div className="page-header">
        <h1>Dashboard Apprendimento</h1>
        <button className="btn btn-primary" onClick={() => setShowImportModal(true)}>
          <Plus size={18} /> Importa Testo
        </button>
      </div>

      {/* Stats Counters */}
      <div className="stats-grid">
        <div className="glass-panel stat-card">
          <div className="stat-icon">
            <BookOpen size={24} />
          </div>
          <div>
            <div className="stat-number">{docs.length}</div>
            <div className="stat-label">Libri / Documenti</div>
          </div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-icon">
            <GraduationCap size={24} />
          </div>
          <div>
            <div className="stat-number">{vocabularySaved}</div>
            <div className="stat-label">Parole Salvate</div>
          </div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-icon">
            <Calendar size={24} />
          </div>
          <div>
            <div className="stat-number">{reviewDueCount}</div>
            <div className="stat-label">Da Ripassare</div>
          </div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-icon">
            <Clock size={24} />
          </div>
          <div style={{ flex: 1 }}>
            <div className="stat-number" style={{ fontSize: '1.2rem', marginBottom: '4px' }}>
              {Math.floor(readingSecToday / 60)} / {Math.floor(dailyGoalSec / 60)} min
            </div>
            <div className="progress-bar-container" style={{ width: '100%' }}>
              <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
            </div>
            <div className="stat-label" style={{ marginTop: '4px' }}>
              Obiettivo Giornaliero ({progressPercent}%)
            </div>
          </div>
        </div>
      </div>

      {/* Left/Right Columns */}
      <div className="dashboard-sections">
        
        {/* Document list */}
        <div className="glass-panel dashboard-panel">
          <h3>
            <BookOpen size={20} className="stat-icon" style={{ width: '32px', height: '32px', padding: '6px' }} />
            <span>La tua libreria</span>
          </h3>

          {docs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
              <p>Nessun documento importato. Inizia cliccando su "Importa Testo" in alto a destra!</p>
            </div>
          ) : (
            <div className="doc-list">
              {docs.map((doc) => (
                <div key={doc.id} className="glass-panel doc-card" onClick={() => onSelectDocument(doc.id)}>
                  <div className="doc-info">
                    <span className="doc-title">{doc.title}</span>
                    <div className="doc-meta">
                      <span className="vocab-badge familiar" style={{ fontSize: '0.7rem', padding: '2px 6px' }}>
                        {doc.source_language.toUpperCase()}
                      </span>
                      <span>Tempo letto: {formatTime(doc.reading_time_seconds || 0)}</span>
                      <span>Data: {new Date(doc.created_at).toLocaleDateString('it-IT')}</span>
                    </div>
                  </div>
                  
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{Math.round(doc.progress_percentage || 0)}%</span>
                      <div className="progress-bar-container">
                        <div className="progress-bar-fill" style={{ width: `${doc.progress_percentage || 0}%` }}></div>
                      </div>
                    </div>

                    <button 
                      className="btn btn-danger" 
                      style={{ padding: '8px' }}
                      onClick={(e) => handleDeleteDocument(e, doc.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Calendar & Analytics */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          <div className="glass-panel dashboard-panel">
            <h3>
              <Calendar size={20} className="stat-icon" style={{ width: '32px', height: '32px', padding: '6px' }} />
              <span>Attività di Lettura</span>
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '-8px' }}>
              Monitora i tuoi sforzi quotidiani di studio:
            </p>
            {renderContributions()}
          </div>

          <div className="glass-panel dashboard-panel">
            <h3>
              <CheckCircle size={20} className="stat-icon" style={{ width: '32px', height: '32px', padding: '6px' }} />
              <span>Stato Vocabolario</span>
            </h3>
            {stats && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'rgba(0,0,0,0.1)', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--color-learning)' }}></div>
                    <span style={{ fontSize: '0.9rem' }}>In Apprendimento</span>
                  </div>
                  <span style={{ fontWeight: 600 }}>{stats.counts.learning}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'rgba(0,0,0,0.1)', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--color-familiar)' }}></div>
                    <span style={{ fontSize: '0.9rem' }}>Familiari</span>
                  </div>
                  <span style={{ fontWeight: 600 }}>{stats.counts.familiar}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'rgba(0,0,0,0.1)', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--color-known)' }}></div>
                    <span style={{ fontSize: '0.9rem' }}>Conosciute</span>
                  </div>
                  <span style={{ fontWeight: 600 }}>{stats.counts.known}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', borderTop: '1px solid var(--border-color)', marginTop: '5px' }}>
                  <span style={{ fontSize: '0.95rem', fontWeight: 600 }}>Totale Vocabolario</span>
                  <span style={{ fontWeight: 700, color: 'var(--accent-color)' }}>{stats.counts.total} parole</span>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Import Document Modal */}
      {showImportModal && (
        <div className="modal-overlay">
          <div className="glass-panel modal-content">
            <div className="modal-header">
              <h3>Importa un Nuovo Testo</h3>
              <button className="modal-close-btn" onClick={() => setShowImportModal(false)}>
                Annulla
              </button>
            </div>

            {error && (
              <div style={{ color: 'var(--color-danger)', fontSize: '0.9rem', padding: '8px', background: 'rgba(239, 68, 68, 0.05)', border: '1px solid var(--color-danger)', borderRadius: '6px' }}>
                {error}
              </div>
            )}

            <form onSubmit={handleImportDocument} className="modal-body">
              {/* Drag & Drop File Zone */}
              <div 
                className="file-upload-zone"
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: '2px dashed var(--border-color)',
                  borderColor: isDragging ? 'var(--accent-color)' : 'var(--border-color)',
                  background: isDragging ? 'var(--accent-light)' : 'rgba(0, 0, 0, 0.1)',
                  borderRadius: '12px',
                  padding: '24px 20px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '15px'
                }}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".txt,text/plain"
                  style={{ display: 'none' }}
                />
                <Upload size={28} style={{ color: isDragging ? 'var(--accent-color)' : 'var(--text-muted)' }} />
                <div>
                  <span style={{ fontWeight: 600, display: 'block', fontSize: '0.9rem' }}>
                    Trascina qui un file .txt o clicca per sfogliare
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Caricherà automaticamente il testo e pre-compilerà il titolo
                  </span>
                </div>
              </div>

              <div>
                <label className="settings-label" style={{ marginBottom: '5px', display: 'block' }}>Titolo Documento</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Es. Sherlock Holmes - capitolo 1"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="settings-label" style={{ marginBottom: '5px', display: 'block' }}>Lingua di Origine</label>
                <select
                  className="select-field"
                  value={newLang}
                  onChange={(e) => setNewLang(e.target.value)}
                >
                  <option value="en">Inglese (en)</option>
                  <option value="es">Spagnolo (es)</option>
                  <option value="fr">Francese (fr)</option>
                  <option value="de">Tedesco (de)</option>
                  <option value="it">Italiano (it)</option>
                </select>
              </div>

              <div>
                <label className="settings-label" style={{ marginBottom: '5px', display: 'block' }}>Contenuto del Testo</label>
                <textarea
                  className="input-field"
                  style={{ minHeight: '150px', resize: 'vertical', fontFamily: 'inherit' }}
                  placeholder="Incolla il testo o trascina un file di testo sopra..."
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  required
                />
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowImportModal(false)}>
                  Annulla
                </button>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Caricamento...' : 'Importa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
