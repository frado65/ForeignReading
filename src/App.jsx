import React, { useState, useEffect } from 'react';
import { Menu } from 'lucide-react';
import Auth from './components/Auth';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import DocumentReader from './components/DocumentReader';
import VocabularyList from './components/VocabularyList';
import ReviewSession from './components/ReviewSession';
import SettingsPage from './components/SettingsPage';

const API_BASE = 'http://localhost:5000/api/v1';

function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user') || 'null'));
  const [settings, setSettings] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [appLoading, setAppLoading] = useState(false);

  // Apply loaded theme
  useEffect(() => {
    if (settings && settings.theme) {
      document.documentElement.setAttribute('data-theme', settings.theme);
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }, [settings]);

  // Load profile settings on startup or auth change
  useEffect(() => {
    if (token) {
      setAppLoading(true);
      fetch(`${API_BASE}/auth/me`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
        .then(res => {
          if (!res.ok) {
            throw new Error('Token scaduto o non valido.');
          }
          return res.json();
        })
        .then(data => {
          setUser(data.user);
          setSettings(data.settings);
          localStorage.setItem('user', JSON.stringify(data.user));
        })
        .catch(err => {
          console.error(err);
          handleLogout();
        })
        .finally(() => {
          setAppLoading(false);
        });
    }
  }, [token]);

  const handleAuthSuccess = (newToken, newUser) => {
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    setActiveTab('dashboard');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken('');
    setUser(null);
    setSettings(null);
    setSelectedDocId(null);
    setActiveTab('dashboard');
    document.documentElement.setAttribute('data-theme', 'dark');
  };

  const handleSelectDocument = (docId) => {
    setSelectedDocId(docId);
    setActiveTab('reader');
  };

  if (!token || !user) {
    return <Auth onAuthSuccess={handleAuthSuccess} />;
  }

  if (appLoading && !settings) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100vw', height: '100vh', color: '#fff' }}>
        <p style={{ fontSize: '1.2rem' }}>Caricamento applicazione...</p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="mobile-top-bar">
        <button className="mobile-menu-btn" onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}>
          <Menu size={24} />
        </button>
        <span style={{ fontWeight: 600 }}>ForeignReading</span>
        <div style={{ width: 24 }}></div> {/* Balance spacer */}
      </div>

      {/* Sidebar Nav */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onLogout={handleLogout}
        isOpen={mobileSidebarOpen}
        setIsOpen={setMobileSidebarOpen}
      />

      {/* Main Viewport */}
      <main className="main-content">
        {activeTab === 'dashboard' && (
          <Dashboard
            token={token}
            onSelectDocument={handleSelectDocument}
          />
        )}
        
        {activeTab === 'reader' && (
          <DocumentReader
            token={token}
            documentId={selectedDocId}
            settings={settings}
            onSelectDocument={handleSelectDocument}
          />
        )}

        {activeTab === 'vocabulary' && (
          <VocabularyList
            token={token}
          />
        )}

        {activeTab === 'review' && (
          <ReviewSession
            token={token}
            settings={settings}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            token={token}
            settings={settings}
            onSettingsUpdated={setSettings}
          />
        )}
      </main>
    </>
  );
}

export default App;
