import { A, useLocation, useNavigate, Outlet, Navigate } from '../router.jsx';
import { useAuthStore, showToast, appStore } from '../store/auth.jsx';
import { Show, onMount, createSignal } from 'solid-js';

export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, currentUser, doLogout, userRole } = useAuthStore();
  const [toast, setToast] = createSignal(null);

  onMount(() => {
    const checkToast = () => {
      const t = appStore.toast;
      if (t) setToast(t);
    };
    const id = setInterval(checkToast, 100);
    return () => clearInterval(id);
  });

  function isActive(path) {
    if (path === '/orders') {
      return location.pathname.startsWith('/orders');
    }
    return location.pathname === path;
  }

  async function handleLogout() {
    await doLogout();
    showToast('已退出登录', 'info');
    navigate('/login');
  }

  const menuItems = [
    { path: '/dashboard', label: '首页概览', icon: '📊' },
    { path: '/orders', label: '会议订单', icon: '📋' },
    { path: '/queue', label: '月底处理队列', icon: '🚩' },
  ];

  const user = currentUser();

  if (!isAuthenticated()) {
    return <Navigate href="/login" />;
  }

  return (
    <div class="app-container">
      <aside class="sidebar">
        <div class="sidebar-logo">
          🏨<br />酒店集团<br />月底集中处理系统
        </div>
        <nav class="sidebar-menu">
          {menuItems.map(item => (
            <A
              href={item.path}
              class={`sidebar-item ${isActive(item.path) ? 'active' : ''}`}
            >
              <span class="sidebar-item-icon">{item.icon}</span>
              <span>{item.label}</span>
            </A>
          ))}
        </nav>
        <div class="sidebar-footer">
          端口：前端 3002<br />
          后端 8002
        </div>
      </aside>
      <div class="main-content">
        <header class="topbar">
          <div class="topbar-title">
            酒店集团 - 月底集中处理会议订单
            <Show when={user?.department}>
              <span style={{ color: '#8c8c8c', fontSize: 12, marginLeft: 12 }}>
                · {user.department}
              </span>
            </Show>
          </div>
          <div class="topbar-user">
            <div class="topbar-user-info">
              <span class="topbar-user-name">{user?.full_name || '-'}</span>
              <span class="topbar-user-role">{user?.role_label || user?.role || '-'}</span>
            </div>
            <div class="avatar">{(user?.full_name || '?').charAt(0)}</div>
            <button class="small" onClick={handleLogout}>退出</button>
          </div>
        </header>
        <main class="page">
          <Outlet />
        </main>
      </div>
      <Show when={toast()}>
        <div style={{
          position: 'fixed',
          top: 24,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          padding: '10px 20px',
          borderRadius: 6,
          boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
          fontSize: 14,
          background: {
            success: '#f6ffed', error: '#fff1f0',
            warning: '#fff7e6', info: '#e6f4ff'
          }[toast().type] || '#fff',
          color: {
            success: '#389e0d', error: '#a8071a',
            warning: '#d46b08', info: '#0958d9'
          }[toast().type] || '#262626',
          border: `1px solid ${
            {
              success: '#b7eb8f', error: '#ffa39e',
              warning: '#ffd591', info: '#91caff'
            }[toast().type] || '#d9d9d9'
          }`
        }}>
          {toast()?.message}
        </div>
      </Show>
    </div>
  );
}
