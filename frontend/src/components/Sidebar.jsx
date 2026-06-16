import { useNavigate, useLocation } from '@solidjs/router';
import { createEffect, createSignal } from 'solid-js';
import { roleMap } from '../api';

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = createSignal(null);

  createEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
  });

  const menuItems = [
    { key: 'workbench', label: '工作台', icon: '🏠', path: '/workbench' },
    { key: 'orders', label: '理疗服务单', icon: '📋', path: '/orders' },
    { key: 'import', label: '批量导入', icon: '📥', path: '/import' },
  ];

  const auxItems = [
    { key: 'notifications', label: '通知', icon: '🔔', path: '/notifications' },
    { key: 'statistics', label: '统计', icon: '📊', path: '/statistics' },
    { key: 'export', label: '导出', icon: '📤', path: '/export' },
  ];

  const isActive = (path) => location.pathname.startsWith(path);

  return (
    <div class="sidebar">
      <div class="sidebar-logo">
        中医馆理疗服务系统
      </div>
      <div class="sidebar-menu">
        {menuItems.map(item => (
          <div
            class={`menu-item ${isActive(item.path) ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
          >
            <span class="icon">{item.icon}</span>
            <span>{item.label}</span>
          </div>
        ))}
      </div>
      <div style={{ borderTop: '1px solid #002140' }}></div>
      <div class="sidebar-menu">
        {auxItems.map(item => (
          <div
            class={`menu-item ${isActive(item.path) ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
          >
            <span class="icon">{item.icon}</span>
            <span>{item.label}</span>
          </div>
        ))}
      </div>
      <div style={{ padding: '16px', borderTop: '1px solid #002140', fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
        {user() ? (
          <div>
            <div>角色：{roleMap[user().role] || user().role}</div>
          </div>
        ) : ''}
      </div>
    </div>
  );
}
