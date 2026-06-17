import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { Router, route, getCurrentUrl } from 'preact-router';
import { api, currentUser, saveUser, clearUser, ROLE_NAME } from './api.js';
import Home from './pages/Home.jsx';
import OrderList from './pages/OrderList.jsx';
import OrderDetail from './pages/OrderDetail.jsx';
import BatchImport from './pages/BatchImport.jsx';
import BatchList from './pages/BatchList.jsx';
import BatchDetail from './pages/BatchDetail.jsx';
import AuditLog from './pages/AuditLog.jsx';

function Toast({ toast, setToast }) {
  if (!toast) return null;
  useEffect(() => {
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);
  return <div class={`toast ${toast.type || ''}`}>{toast.msg}</div>;
}

function Login({ onLogin, showToast }) {
  const [username, setU] = useState('kefu01');
  const [password, setP] = useState('123456');
  const [loading, setL] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setL(true);
    try {
      const r = await api.login(username, password);
      saveUser(r.data);
      showToast('登录成功', 'success');
      onLogin();
    } catch (e) {
      showToast(e.message, 'error');
    } finally { setL(false); }
  };

  return (
    <div class="login-page">
      <form class="login-card" onSubmit={submit}>
        <h1>物业服务中心</h1>
        <div class="sub">批量导入后校验巡检整改单系统</div>
        <div class="field">
          <label>用户名</label>
          <input value={username} onInput={e => setU(e.target.value)} placeholder="请输入用户名" />
        </div>
        <div class="field">
          <label>密码</label>
          <input type="password" value={password} onInput={e => setP(e.target.value)} placeholder="请输入密码" />
        </div>
        <button type="submit" class="primary" disabled={loading}>
          {loading ? '登录中...' : '登 录'}
        </button>
        <div class="demo">
          <strong>演示账号：</strong><br />
          客服管家建单：kefu01 / 123456<br />
          维修主管推进：weixiu01 / 123456<br />
          项目经理复核：xiangmu01 / 123456
        </div>
      </form>
    </div>
  );
}

function Sidebar({ user, onLogout, currentPath }) {
  const nav = [
    { p: '/', l: '首页队列' },
    { p: '/orders', l: '巡检整改单列表' },
    { p: '/batch/import', l: '批量导入校验' },
    { p: '/batch', l: '批量结果查询' },
    { p: '/audit', l: '审计轨迹' }
  ];
  const isActive = (p) => {
    if (p === '/') return currentPath === '/';
    return currentPath.startsWith(p);
  };
  return (
    <aside class="sidebar">
      <div class="logo">物业服务中心<br /><span style={{fontSize:12,fontWeight:'normal',opacity:.8}}>批量导入后校验巡检整改单</span></div>
      <div class="user-info">
        <div><strong>{user.name}</strong></div>
        <div class="role">岗位：{ROLE_NAME[user.role]}</div>
        <div>账号：{user.username}</div>
      </div>
      <nav>
        {nav.map(n => (
          <a href={n.p} class={isActive(n.p) ? 'active' : ''}
             onClick={e => { e.preventDefault(); route(n.p); }}>{n.l}</a>
        ))}
      </nav>
      <button class="logout" onClick={() => { clearUser(); onLogout(); }}>退出登录</button>
    </aside>
  );
}

const HEADER_MAP = {
  '/': '首页 · 巡检整改单队列',
  '/orders': '巡检整改单列表',
  '/batch/import': '批量导入校验',
  '/batch': '批量结果查询',
  '/audit': '审计轨迹'
};

function getHeaderTitle(path) {
  if (path.match(/^\/orders\/\d+$/)) return '巡检整改单详情';
  if (path.match(/^\/batch\/\d+$/)) return '批量结果详情';
  for (const [p, t] of Object.entries(HEADER_MAP)) {
    if (p !== '/' && path.startsWith(p)) return t;
  }
  if (path === '/') return HEADER_MAP['/'];
  return '物业服务中心';
}

export default function App() {
  const [user, setUser] = useState(currentUser());
  const [toast, setToast] = useState(null);
  const [currentPath, setCurrentPath] = useState(getCurrentUrl());
  const [routeKey, setRouteKey] = useState(0);

  const showToast = (msg, type = '') => setToast({ msg, type });

  const onRouteChange = (e) => {
    const newPath = e.url || getCurrentUrl();
    setCurrentPath(newPath);
    setRouteKey(k => k + 1);
  };

  const headerTitle = getHeaderTitle(currentPath);

  if (!user) {
    return (
      <>
        <Login onLogin={() => setUser(currentUser())} showToast={showToast} />
        <Toast toast={toast} setToast={setToast} />
      </>
    );
  }

  return (
    <div class="layout">
      <Sidebar user={user} onLogout={() => setUser(null)} currentPath={currentPath} />
      <div class="main">
        <header class="header">
          <span class="header-title">{headerTitle}</span>
          <div class="header-right">
            <span class="header-user">{ROLE_NAME[user.role]}：{user.name}</span>
          </div>
        </header>
        <div class="content">
          <Router onChange={onRouteChange}>
            <Home path="/" key={`home-${routeKey}`} showToast={showToast} user={user} />
            <OrderList path="/orders" key={`orders-${routeKey}`} showToast={showToast} user={user} />
            <OrderDetail path="/orders/:id" showToast={showToast} user={user} />
            <BatchImport path="/batch/import" key={`batch-import-${routeKey}`} showToast={showToast} user={user} />
            <BatchList path="/batch" key={`batch-${routeKey}`} showToast={showToast} user={user} />
            <BatchDetail path="/batch/:id" showToast={showToast} user={user} />
            <AuditLog path="/audit" key={`audit-${routeKey}`} showToast={showToast} user={user} />
          </Router>
        </div>
      </div>
      <Toast toast={toast} setToast={setToast} />
    </div>
  );
}
