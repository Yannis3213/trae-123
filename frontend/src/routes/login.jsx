import React, { useEffect } from 'react';
import { createRoute, useNavigate } from '@tanstack/react-router';
import { rootRoute } from './__root.jsx';
import Login from '../components/Login.jsx';

export const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();

  useEffect(() => {
    try {
      const token = localStorage.getItem('auth_token');
      if (token) navigate({ to: '/' });
    } catch {}
  }, [navigate]);

  const handleLogin = () => {
    window.dispatchEvent(new Event('user-updated'));
    navigate({ to: '/' });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4">
      <Login onLogin={handleLogin} />
    </div>
  );
}
