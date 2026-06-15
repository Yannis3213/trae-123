import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import AppShell from '../components/AppShell.jsx';
import ListPage from '../pages/ListPage.jsx';

export const Route = createFileRoute('/')({
  component: IndexPage,
});

function IndexPage() {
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

  if (!ready || !user) {
    return <div className="min-h-screen" />;
  }

  const handleLogout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('current_user');
    navigate({ to: '/login' });
  };

  const handleOpenDetail = (id) => {
    navigate({ to: '/followup/$id', params: { id } });
  };

  return (
    <AppShell user={user} onLogout={handleLogout} currentPage="list">
      <ListPage user={user} onOpenDetail={handleOpenDetail} />
    </AppShell>
  );
}
