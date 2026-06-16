import { useNavigate, useLocation } from '../lib/router.js';

const roleNames = {
  registrar: '投诉登记员',
  supervisor: '投诉审核主管',
  reviewer: '生鲜超市复核负责人'
};

const menuItems = [
  { key: 'list', name: '投诉工单', path: '/', icon: '📋' },
  { key: 'batch-import', name: '批量导入', path: '/batch/import', icon: '📥', roles: ['registrar'] },
  { key: 'batch-list', name: '批量结果', path: '/batch/list', icon: '📊' },
  { key: 'audit', name: '审计轨迹', path: '/audit', icon: '📜' }
];

export default function Header({ user, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();

  const filteredMenu = () =>
    menuItems.filter(m => !m.roles || m.roles.includes(user?.role));

  const isActive = (path) => {
    if (path === '/') return location.path === '/';
    return location.path.startsWith(path);
  };

  const go = (path) => navigate(path);

  return (
    <header class="header">
      <div class="header-left">
        <div class="logo">
          <div class="logo-icon">鲜</div>
          <span>生鲜超市投诉工单系统</span>
        </div>
        <nav class="nav-menu">
          {filteredMenu().map(item => (
            <div
              class={`nav-item ${isActive(item.path) ? 'active' : ''}`}
              onClick={() => go(item.path)}
            >
              <span style="margin-right: 6px;">{item.icon}</span>
              {item.name}
            </div>
          ))}
        </nav>
      </div>
      <div class="header-right">
        <div class="user-info">
          <div class="user-avatar">{user?.full_name?.[0] || 'U'}</div>
          <div class="user-meta">
            <span class="user-name">{user?.full_name}</span>
            <span class="user-role">{roleNames[user?.role] || user?.role}</span>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" onClick={onLogout}>退出登录</button>
      </div>
    </header>
  );
}
