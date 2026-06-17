import { component$ } from '@builder.io/qwik';
import { Link, useLocation } from '@builder.io/qwik-city';

const navItems = [
  { path: '/', label: '首页', icon: '🏠' },
  { path: '/requisitions', label: '备件领用单', icon: '📋' },
  { path: '/import', label: '批量导入', icon: '📤' },
  { path: '/stats', label: '统计概览', icon: '📊' },
];

export const Sidebar = component$(() => {
  const location = useLocation();
  const currentPath = location.url.pathname;

  return (
    <aside class="sidebar">
      {navItems.map((item) => (
        <Link
          key={item.path}
          href={item.path}
          class={`nav-item ${currentPath === item.path || (item.path !== '/' && currentPath.startsWith(item.path)) ? 'active' : ''}`}
        >
          <span class="nav-icon">{item.icon}</span>
          <span>{item.label}</span>
        </Link>
      ))}
    </aside>
  );
});
