import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import ListPage from '../pages/ListPage.jsx';

export const Route = createFileRoute('/_layout/')({
  component: IndexPage,
});

function IndexPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const u = localStorage.getItem('current_user');
      if (u) setUser(JSON.parse(u));
    } catch {}
    setReady(true);
  }, []);

  if (!ready || !user) return <div className="min-h-screen" />;

  const handleOpenDetail = (id) => {
    navigate({ to: '/followup/$id', params: { id } });
  };

  return <ListPage user={user} onOpenDetail={handleOpenDetail} />;
}
