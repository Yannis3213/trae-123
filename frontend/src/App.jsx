import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { request, ROLE_LABELS } from './api.js';
import ListPage from './pages/ListPage.jsx';
import DetailPage from './pages/DetailPage.jsx';
import StatusGuide from './pages/StatusGuide.jsx';
import BatchResults from './pages/BatchResults.jsx';
import Toast from './components/Toast.jsx';

export default function App() {
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    request('/api/users').then(data => {
      setUsers(data);
      const saved = localStorage.getItem('currentUserId');
      if (saved && data.some(u => u.id === saved)) {
        setCurrentUser(data.find(u => u.id === saved));
      } else if (data.length) {
        localStorage.setItem('currentUserId', data[0].id);
        setCurrentUser(data[0]);
      }
    }).catch(() => {});
  }, []);

  const switchUser = (id) => {
    localStorage.setItem('currentUserId', id);
    setCurrentUser(users.find(u => u.id === id));
    showToast(`已切换到 ${users.find(u => u.id === id)?.name || ''}`, 'info');
  };

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type, ts: Date.now() });
    setTimeout(() => setToast(null), 2500);
  };

  return (
    <div className="app-layout">
      <header className="app-header">
        <h1>财务共享中心-批量导入后校验预算调整单系统</h1>
        <div className="user-bar">
          {currentUser && (
            <>
              <div className="user-info">
                <span>{currentUser.name}</span>
                <span style={{ opacity: 0.8 }}>（{ROLE_LABELS[currentUser.role]}）</span>
              </div>
              <select value={currentUser.id} onChange={e => switchUser(e.target.value)}>
                {users.map(u => (
                  <option key={u.id} value={u.id}>
                    切换到 {u.name}（{ROLE_LABELS[u.role]}）
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </header>
      <div className="app-body">
        <Sidebar currentUser={currentUser} />
        <main className="app-content">
          <Routes>
            <Route path="/" element={<Navigate to="/list" replace />} />
            <Route path="/guide" element={<StatusGuide />} />
            <Route path="/list" element={<ListPage currentUser={currentUser} showToast={showToast} />} />
            <Route path="/detail/:id" element={<DetailPage currentUser={currentUser} showToast={showToast} />} />
            <Route path="/batches" element={<BatchResults currentUser={currentUser} showToast={showToast} />} />
          </Routes>
        </main>
      </div>
      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </div>
  );
}

function Sidebar({ currentUser }) {
  const navigate = useNavigate();
  const location = useLocation();

  const navs = [
    { path: '/guide', label: '状态说明', icon: '📖' },
    { path: '/list', label: '预算调整单', icon: '📋' },
    { path: '/batches', label: '批量结果', icon: '📦' },
  ];

  return (
    <aside className="app-sidebar">
      {navs.map(n => (
        <div
          key={n.path}
          className={`nav-item ${location.pathname === n.path ? 'active' : ''}`}
          onClick={() => navigate(n.path)}
        >
          <span>{n.icon}</span>
          <span>{n.label}</span>
        </div>
      ))}
      {currentUser && (
        <div style={{ padding: '16px', marginTop: 8, borderTop: '1px solid #f0f0f0', fontSize: 12, color: '#8c8c8c' }}>
          <div>主工作区：</div>
          <div style={{ marginTop: 6, lineHeight: 1.8 }}>
            · 预算调整<br />
            · 部门确认<br />
            · 审批生效
          </div>
        </div>
      )}
    </aside>
  );
}
