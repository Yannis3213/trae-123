import { component$, useSignal, useVisibleTask$, Slot } from '@builder.io/qwik';
import { useLocation, useNavigate, Link } from '@builder.io/qwik-city';
import { getToken, getUser, clearAuth, ROLE_MAP, ROLE_BADGE_CLASS } from '../utils/api';

export default component$(() => {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useSignal<any>(null);
  const isAuthenticated = useSignal(false);

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(() => {
    const token = getToken();
    const u = getUser();
    isAuthenticated.value = !!token;
    user.value = u;

    if (!token && location.url.pathname !== '/login') {
      navigate('/login');
    }
    if (token && location.url.pathname === '/login') {
      navigate('/');
    }
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ track }) => {
    track(() => location.url.pathname);
    const token = getToken();
    if (!token && location.url.pathname !== '/login') {
      navigate('/login');
    }
  });

  const isLoginPage = location.url.pathname === '/login';

  if (isLoginPage) {
    return <Slot />;
  }

  const pathname = location.url.pathname;
  const role = user.value?.role || '';

  const navItems = [
    { path: '/', label: '仪表盘', icon: '📊', roles: ['customer_service', 'safety_supervisor', 'operations_manager'] },
    { path: '/applications', label: '申请队列', icon: '📋', roles: ['customer_service', 'safety_supervisor', 'operations_manager'] },
    { path: '/batch', label: '批量处理', icon: '⚡', roles: ['safety_supervisor', 'operations_manager'] },
    { path: '/warnings', label: '预警队列', icon: '⚠️', roles: ['safety_supervisor', 'operations_manager'] },
    { path: '/exceptions', label: '异常日志', icon: '🔍', roles: ['customer_service', 'safety_supervisor', 'operations_manager'] },
  ];

  const visibleNavItems = navItems.filter((item) => item.roles.includes(role));

  return (
    <div class="app-layout">
      <aside class="app-sidebar">
        <div class="sidebar-logo">
          <span>🔥 燃气开户系统</span>
        </div>
        <nav class="sidebar-nav">
          {visibleNavItems.map((item) => (
            <Link
              key={item.path}
              href={item.path}
              class={pathname === item.path || (item.path !== '/' && pathname.startsWith(item.path)) ? 'active' : ''}
            >
              <span class="nav-icon">{item.icon}</span>
              <span class="nav-label">{item.label}</span>
            </Link>
          ))}
        </nav>
        {role === 'customer_service' && (
          <div class="sidebar-footer">
            <Link href="/applications/new" class="btn-new-app">
              <span class="nav-icon">➕</span>
              <span class="nav-label">新建申请</span>
            </Link>
          </div>
        )}
      </aside>
      <div class="app-main">
        <header class="app-header">
          <div class="header-left">
            <h2>燃气服务公司 - 月底集中处理开户申请系统</h2>
          </div>
          <div class="header-right">
            {isAuthenticated.value && user.value && (
              <div class="user-info">
                <span>{user.value.username || user.value.name}</span>
                <span class={`role-badge ${ROLE_BADGE_CLASS[role] || ''}`}>
                  {ROLE_MAP[role] || role}
                </span>
              </div>
            )}
            <button
              class="btn btn-secondary btn-sm"
              onClick$={() => {
                clearAuth();
                navigate('/login');
              }}
            >
              退出登录
            </button>
          </div>
        </header>
        <main class="app-content">
          <Slot />
        </main>
      </div>
    </div>
  );
});
