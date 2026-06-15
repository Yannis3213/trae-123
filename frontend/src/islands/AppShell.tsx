import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/auth';
import { api, roleLabel, type User } from '../lib/api';

interface Props {
  children: React.ReactNode;
  active?: string;
}

export default function AppShell({ children, active }: Props) {
  const { user, loadUser, logout, switchUser } = useAuthStore();
  const [users, setUsers] = useState<User[]>([]);
  const [showUserMenu, setShowUserMenu] = useState(false);

  useEffect(() => {
    loadUser();
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      const res = await api.users();
      setUsers(res.data);
    } catch {}
  };

  const handleSwitch = async (username: string) => {
    try {
      await switchUser(username);
      setShowUserMenu(false);
      window.location.reload();
    } catch {}
  };

  if (!user) {
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.location.href = '/';
    }
    return <>{children}</>;
  }

  const menus = [
    { key: 'orders', label: '器材巡检单', href: '/orders' },
    { key: 'batch', label: '批量处理', href: '/batch' },
    { key: 'import', label: '批量导入', href: '/import' },
    { key: 'batches', label: '导入批次', href: '/batches' },
  ];

  return (
    <div className="layout">
      <div className="sidebar">
        <div className="sidebar-logo">
          消防救援站<br />巡检单校验系统
        </div>
        <div className="sidebar-menu">
          {menus.map(m => (
            <a
              key={m.key}
              href={m.href}
              className={`sidebar-item ${active === m.key ? 'active' : ''}`}
            >
              {m.label}
            </a>
          ))}
        </div>
      </div>
      <div className="main">
        <div className="topbar">
          <div style={{ fontSize: 15, fontWeight: 500 }}>
            {menus.find(m => m.key === active)?.label || ''}
          </div>
          <div className="user-info" style={{ position: 'relative' }}>
            <span>{user.station}</span>
            <span className={`badge badge-role-${user.role}`}>
              {roleLabel[user.role]}
            </span>
            <span
              onClick={() => setShowUserMenu(!showUserMenu)}
              style={{ cursor: 'pointer', fontWeight: 500 }}
            >
              {user.name} ▾
            </span>
            {showUserMenu && (
              <div style={{
                position: 'absolute',
                right: 0,
                top: '100%',
                background: '#fff',
                border: '1px solid #ebeef5',
                borderRadius: 4,
                boxShadow: '0 2px 12px rgba(0,0,0,0.1)',
                minWidth: 220,
                marginTop: 8,
                zIndex: 100,
                padding: 8,
              }}>
                <div style={{ fontSize: 12, color: '#909399', padding: '4px 8px' }}>
                  切换角色（演示用）
                </div>
                {users.map(u => (
                  <div
                    key={u.id}
                    onClick={() => handleSwitch(u.username)}
                    style={{
                      padding: '8px',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderRadius: 4,
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = '#f5f7fa'}
                    onMouseLeave={e => e.currentTarget.style.background = ''}
                  >
                    <div>
                      <div style={{ fontSize: 14 }}>{u.name}</div>
                      <div style={{ fontSize: 12, color: '#909399' }}>{u.station}</div>
                    </div>
                    <span className={`badge badge-role-${u.role}`}>
                      {roleLabel[u.role]}
                    </span>
                  </div>
                ))}
                <div style={{ borderTop: '1px solid #ebeef5', marginTop: 8, paddingTop: 8 }}>
                  <div
                    onClick={() => { logout(); window.location.href = '/'; }}
                    style={{ padding: '8px', cursor: 'pointer', color: '#f56c6c', fontSize: 14, borderRadius: 4 }}
                    onMouseEnter={e => e.currentTarget.style.background = '#fef0f0'}
                    onMouseLeave={e => e.currentTarget.style.background = ''}
                  >
                    退出登录
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="content">{children}</div>
      </div>
    </div>
  );
}
