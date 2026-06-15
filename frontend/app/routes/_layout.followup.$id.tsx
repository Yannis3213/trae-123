import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate, useParams } from '@tanstack/react-router';
import DetailPage from '../pages/DetailPage.jsx';

export const Route = createFileRoute('/_layout/followup/$id')({
  component: FollowupDetailPage,
});

function FollowupDetailPage() {
  const params = useParams({ from: '/_layout/followup/$id' });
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

  const handleBack = () => {
    navigate({ to: '/' });
  };

  return <DetailPage user={user} orderId={params.id} onBack={handleBack} />;
}
