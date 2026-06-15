import React, { useState } from 'react';
import ClientOnly from '../components/ClientOnly.jsx';
import Header from '../components/Header.jsx';
import Login from '../components/Login.jsx';

export default function Layout({ children }) {
  return (
    <ClientOnly>
      <AppContent>{children}</AppContent>
    </ClientOnly>
  );
}

function AppContent({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const u = localStorage.getItem('current_user');
      return u ? JSON.parse(u) : null;
    } catch { return null; }
  });

  const handleLogin = (u) => {
    localStorage.setItem('auth_token', u.token);
    localStorage.setItem('current_user', JSON.stringify(u));
    setUser(u);
  };

  const handleLogout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('current_user');
    setUser(null);
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        <Login onLogin={handleLogin} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header user={user} onLogout={handleLogout} onSwitchUser={handleLogin} />
      <main className="flex-1 p-6">
        {children}
      </main>
    </div>
  );
}
