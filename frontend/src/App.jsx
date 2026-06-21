import React, { useState, useEffect } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import OrderList from './pages/OrderList';
import OrderDetail from './pages/OrderDetail';
import AppealList from './pages/AppealList';
import AppealDetail from './pages/AppealDetail';
import AuditLogs from './pages/AuditLogs';
import Login from './pages/Login';

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    const savedUser = localStorage.getItem('crossBorderUser');
    if (savedUser) {
      setCurrentUser(JSON.parse(savedUser));
    } else if (location.pathname !== '/login') {
      navigate('/login');
    }
  }, [navigate, location.pathname]);

  const handleLogout = () => {
    localStorage.removeItem('crossBorderUser');
    setCurrentUser(null);
    navigate('/login');
  };

  const handleLogin = (user) => {
    localStorage.setItem('crossBorderUser', JSON.stringify(user));
    setCurrentUser(user);
    navigate('/dashboard');
  };

  const menuItems = [
    { key: '/dashboard', label: '数据概览', icon: '📊' },
    { key: '/orders', label: '跨境订单', icon: '📦' },
    { key: '/appeals', label: '异常申诉', icon: '📝' },
    { key: '/audit', label: '审计轨迹', icon: '🔍' },
  ];

  const isActive = (path) => {
    if (path === '/orders') {
      return location.pathname.startsWith('/orders');
    }
    if (path === '/appeals') {
      return location.pathname.startsWith('/appeals');
    }
    return location.pathname === path;
  };

  if (location.pathname === '/login' || !currentUser) {
    return (
      <Routes>
        <Route path="/login" element={<Login onLogin={handleLogin} />} />
      </Routes>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="logo">
          <span className="logo-icon">🌐</span>
          <span>跨境电商-历史记录追溯跨境订单系统</span>
        </div>
        <div className="user-info">
          <span>{currentUser.name}</span>
          <span className="user-role">{currentUser.role}</span>
          <button className="btn btn-sm btn-default" onClick={handleLogout}>
            退出
          </button>
        </div>
      </header>
      <div className="app-main">
        <aside className="app-sidebar">
          <ul className="sidebar-menu">
            {menuItems.map((item) => (
              <li
                key={item.key}
                className={isActive(item.key) ? 'active' : ''}
                onClick={() => navigate(item.key)}
              >
                <span className="icon">{item.icon}</span>
                {item.label}
              </li>
            ))}
          </ul>
        </aside>
        <main className="app-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/orders" element={<OrderList />} />
            <Route path="/orders/:id" element={<OrderDetail />} />
            <Route path="/appeals" element={<AppealList />} />
            <Route path="/appeals/:id" element={<AppealDetail />} />
            <Route path="/audit" element={<AuditLogs />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default App;
