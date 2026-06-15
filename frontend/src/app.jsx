import React, { useState, useEffect } from 'react';
import Login from './components/Login.jsx';
import Header from './components/Header.jsx';
import ListPage from './pages/ListPage.jsx';
import DetailPage from './pages/DetailPage.jsx';
import { getUser, setUser, clearUser } from './lib/api.js';

export default function App() {
  const [user, setCurrentUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState('list');
  const [currentOrderId, setCurrentOrderId] = useState(null);

  useEffect(() => {
    const u = getUser();
    if (u) setCurrentUser(u);
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        加载中...
      </div>
    );
  }

  const handleLogin = (u) => {
    setUser(u);
    setCurrentUser(u);
    setPage('list');
    setCurrentOrderId(null);
  };

  const handleLogout = () => {
    clearUser();
    setCurrentUser(null);
  };

  const handleNavigate = (p) => {
    setPage(p);
    setCurrentOrderId(null);
  };

  const handleOpenDetail = (id) => {
    setCurrentOrderId(id);
    setPage('detail');
  };

  const handleBack = () => {
    setPage('list');
    setCurrentOrderId(null);
  };

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header
        user={user}
        onLogout={handleLogout}
        onNavigate={handleNavigate}
        currentPage={page}
      />
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {page === 'list' && (
          <ListPage user={user} onOpenDetail={handleOpenDetail} />
        )}
        {page === 'detail' && currentOrderId && (
          <DetailPage user={user} orderId={currentOrderId} onBack={handleBack} />
        )}
      </main>
    </div>
  );
}
