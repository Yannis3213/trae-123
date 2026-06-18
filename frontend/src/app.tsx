import React, { useState } from 'react';
import { useAuth } from './hooks/useAuth';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import OrderList from './pages/OrderList';
import OrderDetail from './pages/OrderDetail';
import BatchImportPage from './pages/BatchImportPage';
import BatchListPage from './pages/BatchListPage';
import { UserInfo, Sidebar } from './components/UI';
import { ROLE_LABELS } from './types';

type Route =
  | { page: 'dashboard' }
  | { page: 'orders'; status?: string }
  | { page: 'order-detail'; id: number }
  | { page: 'batch' }
  | { page: 'batches' };

export default function App() {
  const { user, loading, logout } = useAuth();
  const [route, setRoute] = useState<Route>({ page: 'dashboard' });

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        加载中...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const navItems = [
    { label: '工作台', path: '/dashboard', icon: '📊' },
    { label: '企业服务单', path: '/orders', icon: '📋' },
    { label: '批量导入', path: '/batch', icon: '📥' },
    { label: '导入历史', path: '/batches', icon: '📂' },
  ];

  const activePath =
    route.page === 'dashboard'
      ? '/dashboard'
      : route.page === 'orders' || route.page === 'order-detail'
      ? '/orders'
      : route.page === 'batch'
      ? '/batch'
      : '/batches';

  const handleNavigate = (path: string) => {
    if (path === '/dashboard') setRoute({ page: 'dashboard' });
    else if (path === '/orders') setRoute({ page: 'orders' });
    else if (path === '/batch') setRoute({ page: 'batch' });
    else if (path === '/batches') setRoute({ page: 'batches' });
    else if (path.startsWith('/orders?status=')) {
      const status = decodeURIComponent(path.split('=')[1]);
      setRoute({ page: 'orders', status });
    }
  };

  const renderPage = () => {
    switch (route.page) {
      case 'dashboard':
        return <Dashboard onNavigate={handleNavigate} />;
      case 'orders':
        return (
          <OrderList
            user={user}
            onViewDetail={(id) => setRoute({ page: 'order-detail', id })}
          />
        );
      case 'order-detail':
        return (
          <OrderDetail
            orderId={route.id}
            user={user}
            onBack={() => setRoute({ page: 'orders' })}
          />
        );
      case 'batch':
        return <BatchImportPage user={user} />;
      case 'batches':
        return <BatchListPage />;
      default:
        return <Dashboard onNavigate={handleNavigate} />;
    }
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#f0f2f5' }}>
      <UserInfo user={user} onLogout={logout} />
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Sidebar navItems={navItems} activePath={activePath} onNavigate={handleNavigate} />
        <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>{renderPage()}</div>
      </div>
    </div>
  );
}
