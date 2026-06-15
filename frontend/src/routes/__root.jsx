import React, { useState, useEffect } from 'react';
import { createRootRoute, Outlet, useNavigate } from '@tanstack/react-router';
import Header from '../components/Header.jsx';

export const rootRoute = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const u = localStorage.getItem('current_user');
      if (u) {
        setUser(JSON.parse(u));
      } else {
        navigate({ to: '/login' });
      }
    } catch {
      navigate({ to: '/login' });
    }
    setReady(true);
  }, [navigate]);

  useEffect(() => {
    const handleStorage = () => {
      try {
        const u = localStorage.getItem('current_user');
        if (u) setUser(JSON.parse(u));
        else navigate({ to: '/login' });
      } catch {}
    };
    window.addEventListener('user-updated', handleStorage);
    return () => window.removeEventListener('user-updated', handleStorage);
  }, [navigate]);

  if (!ready) return <div className="min-h-screen" />;

  if (!user) {
    return (
      <div className="min-h-screen">
        <Outlet />
      </div>
    );
  }

  const handleLogout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('current_user');
    setUser(null);
    navigate({ to: '/login' });
  };

  const handleSwitchUser = () => {
    setTimeout(() => {
      try {
        const u = localStorage.getItem('current_user');
        if (u) setUser(JSON.parse(u));
      } catch {}
    }, 100);
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header
        user={user}
        onLogout={handleLogout}
        onSwitch={handleSwitchUser}
      />
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
