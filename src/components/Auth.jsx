import React, { useState } from 'react';
import { LogIn, UserPlus, Globe } from 'lucide-react';

const API_BASE = 'http://localhost:5000/api/v1';

export default function Auth({ onAuthSuccess }) {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nativeLanguage, setNativeLanguage] = useState('it');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const url = isLogin ? `${API_BASE}/auth/login` : `${API_BASE}/auth/register`;
    const payload = isLogin 
      ? { username, password }
      : { username, email, password, nativeLanguage };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Qualcosa è andato storto.');
      }

      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-container glass-panel">
        <div className="auth-logo">
          <h2>ForeignReading</h2>
          <p>{isLogin ? 'Accedi per continuare a leggere' : 'Crea un account per iniziare a imparare'}</p>
        </div>

        {error && (
          <div style={{ color: 'var(--color-danger)', fontSize: '0.9rem', padding: '10px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <div>
            <label className="settings-label" style={{ marginBottom: '5px', display: 'block' }}>Nome Utente o Email</label>
            <input
              type="text"
              className="input-field"
              placeholder="Username o email"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          {!isLogin && (
            <div>
              <label className="settings-label" style={{ marginBottom: '5px', display: 'block' }}>Indirizzo Email</label>
              <input
                type="email"
                className="input-field"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          )}

          <div>
            <label className="settings-label" style={{ marginBottom: '5px', display: 'block' }}>Password</label>
            <input
              type="password"
              className="input-field"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {!isLogin && (
            <div>
              <label className="settings-label" style={{ marginBottom: '5px', display: 'block' }}>Lingua Madre</label>
              <select
                className="select-field"
                value={nativeLanguage}
                onChange={(e) => setNativeLanguage(e.target.value)}
              >
                <option value="it">Italiano (it)</option>
                <option value="en">English (en)</option>
                <option value="es">Español (es)</option>
                <option value="fr">Français (fr)</option>
                <option value="de">Deutsch (de)</option>
              </select>
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '10px' }} disabled={loading}>
            {loading ? 'Caricamento...' : isLogin ? (
              <>
                <LogIn size={18} /> Accedi
              </>
            ) : (
              <>
                <UserPlus size={18} /> Registrati
              </>
            )}
          </button>
        </form>

        <div className="auth-toggle">
          {isLogin ? (
            <>
              Non hai un account? <span onClick={() => { setIsLogin(false); setError(''); }}>Registrati</span>
            </>
          ) : (
            <>
              Hai già un account? <span onClick={() => { setIsLogin(true); setError(''); }}>Accedi</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
