import React, { useEffect, useState } from 'react';
import { createRouter as createTanStackRouter, RouterProvider } from '@tanstack/react-router';
import routeTree from './routeTree.gen.js';
import ClientOnly from './components/ClientOnly.jsx';
import Header from './components/Header.jsx';
import Login from './components/Login.jsx';

export function createRouter() {
  return createTanStackRouter({
    routeTree,
    defaultPreload: 'intent',
    context: {},
  });
}

export default function App() {
  const router = createRouter();
  return (
    <ClientOnly>
      <AppShell>
        <RouterProvider router={router} />
      </AppShell>
    </ClientOnly>
  );
}

function AppShell({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const u = localStorage.getItem('current_user');
      if (u) setUser(JSON.parse(u));
    } catch {}
    setReady(true);
  }, []);

  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center text-gray-500">加载中...</div>;
  }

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
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header user={user} onLogout={handleLogout} />
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
