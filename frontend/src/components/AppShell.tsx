import { useEffect, useState } from 'react';
import { getCurrentUser, logout } from '../lib/api';
import type { User } from '../lib/api';
import { ROLE_MAP } from '../lib/constants';

interface Props {
  activeMenu: string;
}

export default function AppShell({ activeMenu }: Props) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const u = getCurrentUser();
    if (!u) {
      window.location.href = '/login';
      return;
    }
    setUser(u);
  }, []);

  const onLogout = () => {
    logout();
    window.location.href = '/login';
  };

  const menus = [
    { key: 'complaints', label: '投诉处理单', href: '/' },
    { key: 'import', label: '批量导入', href: '/import' },
    { key: 'ledgers', label: '线下台账', href: '/ledgers' },
  ];

  if (!user) return null;

  return (
    <>
      <div className="header-bar">
        <div className="title">🏨 酒店集团 - 批量导入后校验投诉处理单系统</div>
        <div className="user-info">
          <span className="badge badge-role">{ROLE_MAP[user.role] || user.role}</span>
          <span>{user.name}</span>
          <button className="btn btn-secondary btn-sm" onClick={onLogout}>
            退出
          </button>
        </div>
      </div>
      <div className="sidebar-layout">
        <div className="sidebar">
          {menus.map((m) => (
            <a
              key={m.key}
              href={m.href}
              className={`sidebar-item ${activeMenu === m.key ? 'active' : ''}`}
            >
              {m.label}
            </a>
          ))}
        </div>
        <div style={{ padding: '24px' }}>
          {/* slot content via Astro */}
        </div>
      </div>
    </>
  );
}
