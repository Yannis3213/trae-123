import { component$, useClientEffect$, useStore } from '@builder.io/qwik';
import { Link, useLocation, useNavigate } from '@builder.io/qwik-city';
import { api, roleLabels } from '~/lib/api';

interface LayoutProps {
  children: any;
}

export const Layout = component$<LayoutProps>((props) => {
  const location = useLocation();
  const nav = useNavigate();
  const store = useStore({
    user: api.auth.getCurrentUser(),
  });

  useClientEffect$(() => {
    const token = api.auth.getToken();
    if (!token) {
      nav('/login');
      return;
    }

    api.auth.me().then((res) => {
      if (res.code !== 0 || !res.data) {
        if (res.data && !store.user) {
        api.auth.setCurrentUser(res.data);
        store.user = res.data;
      }
      }
    });
  });

  const handleLogout = () => {
    api.auth.logout();
    nav('/login');
  };

  const menuItems = [
    { path: '/', label: '首页', icon: '🏠' },
    { path: '/tasks', label: '随访任务', icon: '📋' },
    { path: '/batch', label: '月底批量处理', icon: '📊' },
  ];

  const isActive = (path: string) => {
    if (path === '/') {
      return location.url.pathname === '/';
    }
    return location.url.pathname.startsWith(path);
  };

  if (!store.user) {
    return <>{props.children}</>;
  }

  return (
    <div class="layout">
      <aside class="sidebar">
        <div class="sidebar-header">
          <div class="sidebar-title">眼科诊所</div>
          <div class="text-sm" style="color:#9ca3af">随访任务管理系统</div>
        </div>
        <nav class="sidebar-menu">
          {menuItems.map((item) => (
            <Link
              key={item.path}
              class={`sidebar-item ${isActive(item.path) ? 'active' : ''}`}
              href={item.path}
            >
              <span style="margin-right:8px">{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div class="layout-main">
        <header class="layout-header">
          <div>
            <h1 class="font-bold" style="font-size:18px">
              {menuItems.find((m) => isActive(m.path))?.label || '系统'}
            </h1>
          </div>
          <div class="flex items-center gap-4">
            <div class="flex items-center gap-2">
              <span class="badge" style={{ background: '#3b82f6', color: 'white' }}>
              {roleLabels[store.user.role]}
            </span>
              <span>{store.user.real_name}</span>
            </div>
            <button class="btn btn-secondary btn-sm" onClick$={handleLogout}>
              退出登录
            </button>
          </div>
        </header>
        <main class="layout-content">{props.children}</main>
      </div>
    </div>
  );
});
