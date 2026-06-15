import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import ClientOnly from '../components/ClientOnly.jsx';
import Login from '../components/Login.jsx';

export const Route = createFileRoute('/login')({
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  return (
    <ClientOnly>
      <LoginContent navigate={navigate} />
    </ClientOnly>
  );
}

function LoginContent({ navigate }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const token = localStorage.getItem('auth_token');
      if (token) navigate({ to: '/' });
    } catch {}
  }, [navigate]);

  if (!mounted) return <div className="min-h-screen" />;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <Login onLogin={() => navigate({ to: '/' })} />
    </div>
  );
}
