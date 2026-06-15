import React from 'react';
import { createRoute, useNavigate } from '@tanstack/react-router';
import { rootRoute } from './__root.jsx';
import ListPage from '../pages/ListPage.jsx';

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: IndexPage,
});

function IndexPage() {
  const navigate = useNavigate();
  const user = getUserFromStorage();

  if (!user) return <div className="min-h-screen" />;

  const handleOpenDetail = (id) => {
    navigate({ to: '/followup/$id', params: { id } });
  };

  return <ListPage user={user} onOpenDetail={handleOpenDetail} />;
}

function getUserFromStorage() {
  try {
    const u = localStorage.getItem('current_user');
    return u ? JSON.parse(u) : null;
  } catch {
    return null;
  }
}
