import React from 'react';
import { LayoutDashboard, BookOpen, GraduationCap, RefreshCw, Settings, LogOut } from 'lucide-react';

export default function Sidebar({ activeTab, setActiveTab, user, onLogout, isOpen, setIsOpen }) {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'reader', label: 'Lettura', icon: BookOpen },
    { id: 'vocabulary', label: 'Vocabolario', icon: GraduationCap },
    { id: 'review', label: 'Ripasso', icon: RefreshCw },
    { id: 'settings', label: 'Impostazioni', icon: Settings }
  ];

  return (
    <>
      <div className={`sidebar ${isOpen ? 'open' : ''}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px', height: '100%' }}>
          <div className="sidebar-brand">
            <h2>ForeignReading</h2>
          </div>

          <ul className="sidebar-menu">
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <button
                    className={`sidebar-item ${activeTab === item.id ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsOpen(false); // Close sidebar on mobile
                    }}
                    style={{ width: '100%', border: 'none', background: 'transparent', textAlign: 'left' }}
                  >
                    <Icon size={20} />
                    <span>{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="sidebar-footer">
            <div className="user-info">
              <div className="user-avatar">
                {user.username.substring(0, 2).toUpperCase()}
              </div>
              <div className="user-details">
                <span className="user-name">{user.username}</span>
                <span className="user-email">{user.email}</span>
              </div>
            </div>

            <button
              className="btn btn-danger"
              style={{ width: '100%' }}
              onClick={onLogout}
            >
              <LogOut size={18} /> Disconnetti
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
