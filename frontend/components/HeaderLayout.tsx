'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { getUsers } from '@/lib/api';
import { useEffect } from 'react';

interface HeaderLayoutProps {
  children: React.ReactNode;
}

export default function HeaderLayout({ children }: HeaderLayoutProps) {
  const { user, logout, switchRole } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [showRoleSwitcher, setShowRoleSwitcher] = useState(false);
  const [users, setUsers] = useState<any[]>([]);

  useEffect(() => {
    if (!user) {
      router.push('/');
      return;
    }
    loadUsers();
  }, [user, router]);

  const loadUsers = async () => {
    try {
      const data = await getUsers();
      setUsers(data);
    } catch (e) {
      // ignore
    }
  };

  const handleSwitchRole = async (username: string) => {
    try {
      await switchRole(username);
      setShowRoleSwitcher(false);
      window.location.reload();
    } catch (e: any) {
      alert(e.message || '切换失败');
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  if (!user) {
    return null;
  }

  const getRoleClass = (role: string) => {
    if (role === '客户经理') return 'role-manager';
    if (role === '交易专员') return 'role-trader';
    return 'role-risk';
  };

  const navItems = [
    { label: '偏差处理单列表', href: '/deviation-orders' },
    { label: '批量处理', href: '/batch' },
    { label: '审计轨迹', href: '/audit' },
  ];

  return (
    <div>
      <header className="header">
        <div className="header-title">售电公司-批量导入后校验偏差处理单系统</div>
        <div className="header-user">
          <span>
            {user.name}
            <span className={`role-badge ${getRoleClass(user.role)}`} style={{ marginLeft: 8 }}>
              {user.role}
            </span>
          </span>
          <button
            className="btn btn-default btn-sm"
            onClick={() => setShowRoleSwitcher(!showRoleSwitcher)}
          >
            切换角色
          </button>
          <button className="btn btn-default btn-sm" onClick={handleLogout}>
            退出
          </button>
        </div>
      </header>

      {showRoleSwitcher && (
        <div style={{
          position: 'absolute',
          top: 56,
          right: 24,
          background: '#fff',
          borderRadius: 8,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          padding: 12,
          zIndex: 1000,
          minWidth: 200,
        }}>
          <div style={{ fontSize: 13, color: '#666', marginBottom: 8 }}>选择角色</div>
          {users.map((u) => (
            <div
              key={u.id}
              onClick={() => handleSwitchRole(u.username)}
              style={{
                padding: '8px 12px',
                cursor: 'pointer',
                borderRadius: 4,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: u.username === user.username ? '#f0f7ff' : 'transparent',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f5f5'; }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = u.username === user.username ? '#f0f7ff' : 'transparent';
              }}
            >
              <span style={{ fontSize: 14 }}>{u.name}</span>
              <span className={`role-badge ${getRoleClass(u.role)}`}>{u.role}</span>
            </div>
          ))}
        </div>
      )}

      <nav className="nav">
        <ul>
          {navItems.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={pathname?.startsWith(item.href) ? 'active' : ''}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <main className="container">{children}</main>
    </div>
  );
}
