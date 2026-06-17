import { useState } from 'preact/hooks';
import { Router, route } from 'preact-router';
import Login from './pages/Login.jsx';
import CertificateList from './pages/CertificateList.jsx';
import CertificateDetail from './pages/CertificateDetail.jsx';
import MonthEndQueue from './pages/MonthEndQueue.jsx';
import Toast from './components/Toast.jsx';

export default function App({ user, onLogin, onLogout }) {
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  if (!user) {
    return (
      <div>
        <Login onLogin={onLogin} showToast={showToast} />
        {toast && <Toast msg={toast.msg} type={toast.type} />}
      </div>
    );
  }

  const navItems = [
    { path: '/', label: '证书申请单列表', icon: '📋' },
    { path: '/month-end', label: '月底集中处理队列', icon: '📅' },
  ];

  const handleNav = (path) => {
    route(path);
  };

  return (
    <div class="app-layout">
      <aside class="sidebar">
        <div class="logo">
          🎓 职业技能学校<br />
          月底证书申请单系统
        </div>
        {navItems.map((item) => (
          <a
            key={item.path}
            class="nav-item"
            onClick={() => handleNav(item.path)}
          >
            {item.icon} {item.label}
          </a>
        ))}
        <div class="user-info">
          <div class="name">{user.realName}</div>
          <div class="role">岗位：{user.role}</div>
          <button class="logout-btn" onClick={onLogout}>退出登录</button>
        </div>
      </aside>
      <main class="main-content">
        <Router>
          <CertificateList path="/" user={user} showToast={showToast} />
          <CertificateDetail path="/cert/:id" user={user} showToast={showToast} />
          <MonthEndQueue path="/month-end" user={user} showToast={showToast} />
        </Router>
      </main>
      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </div>
  );
}
