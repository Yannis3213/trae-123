import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { Router, route } from 'preact-router';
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

function Sidebar({ user, onLogout }) {
  const path = location.pathname;
  const nav = [
    { p: '/', l: '首页队列' },
    { p: '/orders', l: '巡检整改单列表' },
    { p: '/batch/import', l: '批量导入校验' },
    { p: '/batch', l: '批量结果查询' },
    { p: '/audit', l: '审计轨迹' }
  ];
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
          <a href={n.p} class={path === n.p || (n.p !== '/' && path.startsWith(n.p)) ? 'active' : ''}
             onClick={e => { e.preventDefault(); route(n.p); }}>{n.l}</a>
        ))}
      </nav>
      <button class="logout" onClick={() => { clearUser(); onLogout(); }}>退出登录</button>
    </aside>
  );
}

export default function App() {
  const [user, setUser] = useState(currentUser());
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = '') => setToast({ msg, type });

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
      <Sidebar user={user} onLogout={() => setUser(null)} />
      <div class="main">
        <div class="header">
          <Router>
            <Home path="/" showToast={showToast} user={user} setHeader={h => document.querySelector('.header').innerHTML = h || ''} />
            <OrderList path="/orders" showToast={showToast} user={user} />
            <OrderDetail path="/orders/:id" showToast={showToast} user={user} />
            <BatchImport path="/batch/import" showToast={showToast} user={user} />
            <BatchList path="/batch" showToast={showToast} user={user} />
            <BatchDetail path="/batch/:id" showToast={showToast} user={user} />
            <AuditLog path="/audit" showToast={showToast} user={user} />
          </Router>
        </div>
      </div>
      <Toast toast={toast} setToast={setToast} />
    </div>
  );
}
