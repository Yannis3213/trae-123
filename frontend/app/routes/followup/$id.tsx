import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate, useParams } from '@tanstack/react-router';
import AppShell from '../../components/AppShell.jsx';
import DetailPage from '../../pages/DetailPage.jsx';

export const Route = createFileRoute('/followup/$id')({
  component: FollowupDetailPage,
});

function FollowupDetailPage() {
  const params = useParams({ from: '/followup/$id' });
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

  const handleBack = () => {
    navigate({ to: '/' });
  };

  return (
    <AppShell user={user} onLogout={handleLogout} currentPage="detail">
      <DetailPage user={user} orderId={params.id} onBack={handleBack} />
    </AppShell>
  );
}
