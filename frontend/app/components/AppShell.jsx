import React from 'react';
import { useNavigate } from '@tanstack/react-router';
import Header from './Header.jsx';

export default function AppShell({ user, onLogout, currentPage, children }) {
  const navigate = useNavigate();

  const handleNavigate = (page) => {
    if (page === 'list') {
      navigate({ to: '/' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header
        user={user}
        onLogout={onLogout}
        onNavigate={handleNavigate}
        currentPage={currentPage}
      />
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
