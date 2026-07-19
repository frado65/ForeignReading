import React, { useState, useEffect } from 'react';
import { Save, Globe, Eye, Settings as SettingsIcon } from 'lucide-react';

const API_BASE = 'http://localhost:5000/api/v1';

export default function SettingsPage({ token, settings, onSettingsUpdated }) {
  const [learningLanguages, setLearningLanguages] = useState([]);
  const [theme, setTheme] = useState('dark');
  const [fontFamily, setFontFamily] = useState('sans-serif');
  const [fontSize, setFontSize] = useState(18);
  const [lineHeight, setLineHeight] = useState(1.6);
  const [margins, setMargins] = useState('normal');
  const [autoSave, setAutoSave] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  // Load initial settings
  useEffect(() => {
    if (settings) {
      setLearningLanguages(settings.learning_languages || []);
      setTheme(settings.theme || 'dark');
      setFontFamily(settings.font_family || 'sans-serif');
      setFontSize(settings.font_size || 18);
      setLineHeight(settings.line_height || 1.6);
      setMargins(settings.margins || 'normal');
      setAutoSave(!!settings.auto_save);
    }
  }, [settings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      const response = await fetch(`${API_BASE}/user/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          learningLanguages,
          theme,
          fontFamily,
          fontSize,
          lineHeight,
          margins,
          autoSave
        })
      });

      if (!response.ok) {
        throw new Error('Impossibile salvare le impostazioni.');
      }

      // Apply theme immediately to document body
      document.documentElement.setAttribute('data-theme', theme);

      onSettingsUpdated({
        ...settings,
        learning_languages: learningLanguages,
        theme,
        font_family: fontFamily,
        font_size: fontSize,
        line_height: lineHeight,
        margins,
        auto_save: autoSave
      });

      setMessage('Impostazioni salvate con successo!');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setMessage('Errore: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLanguageChange = (index, field, value) => {
    const updated = [...learningLanguages];
    updated[index] = { ...updated[index], [field]: value };
    setLearningLanguages(updated);
  };

  const addLanguage = () => {
    setLearningLanguages([...learningLanguages, { code: 'en', level: 'A1', dailyGoal: 10 }]);
  };

  const removeLanguage = (index) => {
    setLearningLanguages(learningLanguages.filter((_, i) => i !== index));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '800px' }}>
      <div className="page-header">
        <h1>Impostazioni Profilo</h1>
      </div>

      {message && (
        <div className={`glass-panel`} style={{
          padding: '12px 20px',
          borderRadius: '8px',
          color: message.startsWith('Errore') ? 'var(--color-danger)' : 'var(--color-known)',
          border: message.startsWith('Errore') ? '1px solid var(--color-danger)' : '1px solid var(--color-known)',
          background: message.startsWith('Errore') ? 'rgba(239, 68, 68, 0.05)' : 'rgba(16, 185, 129, 0.05)'
        }}>
          {message}
        </div>
      )}

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* Lingue di Studio */}
        <div className="glass-panel dashboard-panel">
          <h3>
            <Globe size={20} className="stat-icon" style={{ width: '32px', height: '32px', padding: '6px' }} />
            <span>Lingue di Studio ed Obiettivi</span>
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {learningLanguages.map((lang, index) => (
              <div key={index} style={{ display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '120px' }}>
                  <label className="settings-label">Lingua</label>
                  <select
                    className="select-field"
                    value={lang.code}
                    onChange={(e) => handleLanguageChange(index, 'code', e.target.value)}
                  >
                    <option value="en">Inglese (en)</option>
                    <option value="es">Spagnolo (es)</option>
                    <option value="fr">Francese (fr)</option>
                    <option value="de">Tedesco (de)</option>
                    <option value="it">Italiano (it)</option>
                  </select>
                </div>

                <div style={{ flex: 1, minWidth: '100px' }}>
                  <label className="settings-label">Livello Stimato</label>
                  <select
                    className="select-field"
                    value={lang.level}
                    onChange={(e) => handleLanguageChange(index, 'level', e.target.value)}
                  >
                    <option value="A1">A1 - Principiante</option>
                    <option value="A2">A2 - Elementare</option>
                    <option value="B1">B1 - Intermedio</option>
                    <option value="B2">B2 - Intermedio Superiore</option>
                    <option value="C1">C1 - Avanzato</option>
                    <option value="C2">C2 - Padronanza</option>
                  </select>
                </div>

                <div style={{ flex: 1, minWidth: '120px' }}>
                  <label className="settings-label">Obiettivo Quotidiano</label>
                  <select
                    className="select-field"
                    value={lang.dailyGoal}
                    onChange={(e) => handleLanguageChange(index, 'dailyGoal', parseInt(e.target.value))}
                  >
                    <option value={5}>5 minuti</option>
                    <option value={10}>10 minuti</option>
                    <option value={20}>20 minuti</option>
                    <option value={30}>30 minuti</option>
                    <option value={60}>60 minuti</option>
                  </select>
                </div>

                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ marginTop: '18px', padding: '10px 15px' }}
                  onClick={() => removeLanguage(index)}
                >
                  Rimuovi
                </button>
              </div>
            ))}

            <button
              type="button"
              className="btn btn-secondary"
              style={{ alignSelf: 'flex-start' }}
              onClick={addLanguage}
            >
              Aggiungi Lingua di Studio
            </button>
          </div>
        </div>

        {/* Impostazioni Lettore */}
        <div className="glass-panel dashboard-panel">
          <h3>
            <Eye size={20} className="stat-icon" style={{ width: '32px', height: '32px', padding: '6px' }} />
            <span>Preferenze di Visualizzazione Lettore</span>
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', flexWrap: 'wrap' }}>
            <div>
              <label className="settings-label">Tema Interfaccia</label>
              <select
                className="select-field"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
              >
                <option value="dark">Scuro (Vibrante / Premium)</option>
                <option value="sepia">Sepia (Morbido / Lettura)</option>
                <option value="light">Chiaro (Pulito / Contrasto)</option>
              </select>
            </div>

            <div>
              <label className="settings-label">Carattere del Testo</label>
              <select
                className="select-field"
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
              >
                <option value="sans-serif">Sans-serif (Moderno)</option>
                <option value="serif">Serif (Classico / Libri)</option>
                <option value="dyslexic">Dyslexic (Facilitato)</option>
              </select>
            </div>

            <div>
              <label className="settings-label">Dimensione del Testo</label>
              <select
                className="select-field"
                value={fontSize}
                onChange={(e) => setFontSize(parseInt(e.target.value))}
              >
                <option value={14}>Piccolo (14px)</option>
                <option value={18}>Medio (18px)</option>
                <option value={22}>Grande (22px)</option>
                <option value={26}>Molto Grande (26px)</option>
              </select>
            </div>

            <div>
              <label className="settings-label">Interlinea (Spaziatura Righe)</label>
              <select
                className="select-field"
                value={lineHeight}
                onChange={(e) => setLineHeight(parseFloat(e.target.value))}
              >
                <option value={1.4}>Compatta (1.4)</option>
                <option value={1.6}>Normale (1.6)</option>
                <option value={1.8}>Spaziosa (1.8)</option>
                <option value={2.0}>Molto Spaziosa (2.0)</option>
              </select>
            </div>

            <div>
              <label className="settings-label">Margini Laterali</label>
              <select
                className="select-field"
                value={margins}
                onChange={(e) => setMargins(e.target.value)}
              >
                <option value="narrow">Stretti (Testo centrato compatto)</option>
                <option value="normal">Normali</option>
                <option value="wide">Larghi (Schermo intero)</option>
              </select>
            </div>

            <div>
              <label className="settings-label">Salvataggio Automatico Vocabulary</label>
              <select
                className="select-field"
                value={autoSave ? 'true' : 'false'}
                onChange={(e) => setAutoSave(e.target.value === 'true')}
              >
                <option value="false">Chiedi prima di salvare</option>
                <option value="true">Salva automaticamente al click</option>
              </select>
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          style={{ alignSelf: 'flex-start', minWidth: '150px' }}
          disabled={loading}
        >
          <Save size={18} /> {loading ? 'Salvataggio...' : 'Salva Impostazioni'}
        </button>

      </form>
    </div>
  );
}
