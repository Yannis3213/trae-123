import React, { useState, useEffect } from 'react';
import LoginPage from './LoginPage';
import ListPage from './ListPage';
import DetailPage from './DetailPage';
import { getAuth, clearAuth, request } from '../utils/api';

type View = 'login' | 'list' | 'detail';

export default function App() {
  const [view, setView] = useState<View>('login');
  const [user, setUser] = useState<any>(null);
  const [formId, setFormId] = useState<number>(0);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const { user } = getAuth();
    if (user) {
      setUser(user);
      setView('list');
    }
    setChecked(true);
  }, []);

  const handleLoginSuccess = () => {
    const { user } = getAuth();
    setUser(user);
    setView('list');
  };

  const handleLogout = () => {
    clearAuth();
    setUser(null);
    setView('login');
  };

  const handleViewDetail = (id: number) => {
    setFormId(id);
    setView('detail');
  };

  const handleBackToList = () => {
    setView('list');
  };

  if (!checked) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>加载中...</div>;
  }

  if (view === 'login' || !user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  if (view === 'detail' && formId) {
    return (
      <DetailPage
        formId={formId}
        user={user}
        onBack={handleBackToList}
      />
    );
  }

  return (
    <ListPage
      user={user}
      onViewDetail={handleViewDetail}
      onLogout={handleLogout}
    />
  );
}
