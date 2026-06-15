import React, { useEffect, useState } from 'react';
import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router';
import ClientOnly from '../components/ClientOnly.jsx';
import Header from '../components/Header.jsx';

export const Route = createFileRoute('/_layout')({
  component: LayoutComponent,
});

function LayoutComponent() {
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

  const handleLogout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('current_user');
    navigate({ to: '/login' });
  };

  if (!ready || !user) {
    return <div className="min-h-screen" />;
  }

  return (
    <ClientOnly>
      <div className="min-h-screen flex flex-col bg-gray-50">
        <Header user={user} onLogout={handleLogout} onNavigate={() => navigate({ to: '/' })} currentPage="list" />
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </ClientOnly>
  );
}
