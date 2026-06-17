import { onMount, Show } from 'solid-js';
import { user, restoreUser, logout, ROLE_LABELS } from './lib/store.js';
import { path, navigate, matchRoute } from './router.jsx';

import Login from './routes/Login.jsx';

const navItems = [
  { path: '/dashboard', label: '数据概览' },
  { group: '业务线' },
  { path: '/business/ad', label: '广告投放' },
  { path: '/business/budget', label: '预算消耗' },
  { path: '/business/register', label: '投放计划单登记' },
  { group: '投放计划单' },
  { path: '/orders', label: '投放计划单列表' },
  { path: '/monthly-queue', label: '月底集中处理队列' },
  { path: '/batch-results', label: '批量处理结果' },
  { path: '/audit-trails', label: '审计轨迹' }
];

const App = () => {
  onMount(() => {
    restoreUser();
    if (!user() && path() !== '/login') {
      navigate('/login');
    }
  });

  if (path() === '/login') {
    return <Login />;
  }

  if (!user()) {
    return <Login />;
  }

  const renderRoute = () => {
    const r = matchRoute(path());
    const Comp = r.comp;
    return <Comp />;
  };

  return (
    <div class="app-layout">
      <div class="sidebar">
        <div class="logo">跨境电商<br/>月底集中处理<br/>投放计划单系统</div>
        {navItems.map(item => item.group ? (
          <div class="nav-group">{item.group}</div>
        ) : (
          <a
            class="nav-item"
            classList={{ active: path() === item.path || (item.path === '/orders' && path().startsWith('/orders/')) }}
            onClick={() => navigate(item.path)}
          >
            {item.label}
          </a>
        ))}
      </div>
      <div class="main">
        <div class="header">
          <div class="title">
            {(() => {
              const active = navItems.find(i => i.path && (i.path === path() || (i.path === '/orders' && path().startsWith('/orders/'))));
              if (active) return active.label;
              if (path().startsWith('/orders/')) return '投放计划单详情';
              return '';
            })()}
          </div>
          <div class="user-info">
            <span>{user()?.name}</span>
            <span style="color:#909399;">（{ROLE_LABELS[user()?.role]}）</span>
            <button class="logout-btn" onClick={() => { logout(); navigate('/login'); }}>退出登录</button>
          </div>
        </div>
        <div class="content">
          {renderRoute()}
        </div>
      </div>
    </div>
  );
};

export default App;
