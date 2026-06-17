import { Router, Route } from '@solidjs/router';
import { FileRoutes } from '@solidjs/start/router';
import { onMount, Show } from 'solid-js';
import { user, restoreUser, logout, ROLE_LABELS } from './lib/store';
import { useNavigate, useLocation } from '@solidjs/router';
import './styles.css';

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

function Layout(props) {
  const nav = useNavigate();
  const loc = useLocation();

  onMount(() => {
    restoreUser();
  });

  const headerTitle = () => {
    const active = navItems.find(i => i.path && (i.path === loc.pathname || (i.path === '/orders' && loc.pathname.startsWith('/orders/'))));
    if (active) return active.label;
    if (loc.pathname.startsWith('/orders/')) return '投放计划单详情';
    return '';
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
            classList={{ active: loc.pathname === item.path || (item.path === '/orders' && loc.pathname.startsWith('/orders/')) }}
            onClick={() => nav(item.path)}
          >
            {item.label}
          </a>
        ))}
      </div>
      <div class="main">
        <div class="header">
          <div class="title">{headerTitle()}</div>
          <div class="user-info">
            <span>{user()?.name}</span>
            <span style="color:#909399;">（{ROLE_LABELS[user()?.role]}）</span>
            <button class="logout-btn" onClick={() => { logout(); nav('/login'); }}>退出登录</button>
          </div>
        </div>
        <div class="content">
          {props.children}
        </div>
      </div>
    </div>
  );
}

function AuthGuard(props) {
  const nav = useNavigate();
  const loc = useLocation();

  onMount(() => {
    restoreUser();
  });

  const isLogin = () => loc.pathname === '/login';

  return (
    <Show when={isLogin() || user()} fallback={<div style="display:flex;align-items:center;justify-content:center;height:100vh;">跳转登录中...</div>}>
      <Show when={isLogin()} fallback={<Layout>{props.children}</Layout>}>
        {props.children}
      </Show>
    </Show>
  );
}

export default function App() {
  return (
    <Router root={AuthGuard}>
      <FileRoutes />
    </Router>
  );
}
