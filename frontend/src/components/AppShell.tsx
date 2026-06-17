import React, { useEffect, useState } from 'react';
import { getAuth, clearAuth, ROLE } from '../lib/api';

type Props = { children?: React.ReactNode; activeMenu?: string };

const NAV = [
  { key: 'orders', name: '尾货处理单列表', href: '/orders/', icon: '📋' },
  { key: 'new', name: '新增尾货处理单', href: '/orders/#new', icon: '➕', roles: [ROLE.REGISTRAR] },
  { key: 'batches', name: '批量导入结果', href: '/batches/', icon: '📥' },
];

export default function AppShell({ children, activeMenu }: Props) {
  const [user, setUser] = useState<any>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const { user } = getAuth();
    if (!user) { location.href = '/'; return; }
    setUser(user);
    setMounted(true);
  }, []);

  const logout = () => { clearAuth(); location.href = '/'; };

  if (!mounted || !user) {
    return <div className="content"><div className="empty">正在加载...</div></div>;
  }

  const visibleNav = NAV.filter(n => !n.roles || n.roles.includes(user.role));

  return (
    <>
      <header className="topbar">
        <h1>👔 服装加工厂 · 批量导入后校验尾货处理单系统</h1>
        <div className="user-area">
          <span className="role-chip">{user.role_name}</span>
          <span>{user.full_name}（{user.username}）</span>
          <button className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.15)', color: 'white', borderColor: 'rgba(255,255,255,0.3)' }} onClick={logout}>退出</button>
        </div>
      </header>
      <div className="layout-main">
        <aside className="sidebar">
          <nav className="sidebar-nav">
            <div className="sidebar-group">业务线</div>
            {visibleNav.map(n => (
              <a key={n.key} href={n.href} className={'sidebar-link' + (activeMenu === n.key ? ' active' : '')}>
                <span style={{ marginRight: 8 }}>{n.icon}</span>{n.name}
              </a>
            ))}
          </nav>
        </aside>
        <main className="content">{children}</main>
      </div>
    </>
  );
}
