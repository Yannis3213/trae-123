import React, { useState, useEffect } from 'react';
import { createRoute, useNavigate } from '@tanstack/react-router';
import { rootRoute } from './__root.jsx';
import DetailPage from '../pages/DetailPage.jsx';

export const detailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/followup/$id',
  component: DetailPageWrapper,
});

function DetailPageWrapper() {
  const navigate = useNavigate();
  const params = detailRoute.useParams();
  const user = getUserFromStorage();

  if (!user) return <div className="min-h-screen" />;

  const handleBack = () => {
    navigate({ to: '/' });
  };

  return <DetailPage user={user} orderId={params.id} onBack={handleBack} />;
}

function getUserFromStorage() {
  try {
    const u = localStorage.getItem('current_user');
    return u ? JSON.parse(u) : null;
  } catch {
    return null;
  }
}
