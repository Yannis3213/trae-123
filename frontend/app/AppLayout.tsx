'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { User } from '@/types';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, switchRole, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const quickUsers: User[] = [
    { id: 1, username: 'community1', real_name: '张社区', role: 'community_worker', role_name: '社区专干', department: '阳光社区居委会' },
    { id: 3, username: 'street1', real_name: '王街道', role: 'street_clerk', role_name: '街道科员', department: '街道办事处营商环境科' },
    { id: 5, username: 'leader1', real_name: '刘领导', role: 'leader', role_name: '分管领导', department: '街道办事处' },
  ];

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center' }}>加载中...</div>;
  }

  if (!user) {
    router.push('/login');
    return null;
  }

  const menuItems = [
    { key: '/', label: '商户备案列表', icon: '📋' },
    { key: '/batch', label: '批量处理', icon: '📦' },
    { key: '/audit', label: '审计轨迹', icon: '📜' },
  ];

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div>
      <header className="header">
        <div className="container header-inner">
          <h1>🏛️ 街道办事处-批量导入后校验商户备案单系统</h1>
          <div className="header-right">
            <div className="user-info">
              <span>{user.real_name}</span>
              <span className="role-badge">{user.role_name}</span>
              <span style={{ fontSize: 12, opacity: 0.8 }}>| 快速切换：</span>
              {quickUsers.map((u) => (
                <button
                  key={u.id}
                  className={`role-option ${user.id === u.id ? 'active' : ''}`}
                  onClick={() => switchRole(u.id)}
                  style={{ fontSize: 11, padding: '2px 8px' }}
                  title={u.role_name}
                >
                  {u.real_name}
                </button>
              ))}
            </div>
            <button className="btn btn-secondary btn-sm" onClick={handleLogout}>
              退出
            </button>
          </div>
        </div>
      </header>

      <div className="container" style={{ paddingTop: 24, paddingBottom: 40 }}>
        <div className="sidebar-layout">
          <aside className="sidebar">
            {menuItems.map((item) => (
              <Link href={item.key} key={item.key}>
                <div
                  className={`sidebar-item ${pathname === item.key ? 'active' : ''}`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </div>
              </Link>
            ))}

            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--gray-100)' }}>
              <div style={{ fontSize: 12, color: 'var(--gray-400)', marginBottom: 8, paddingLeft: 12 }}>
                工作区
              </div>
              <Link href="/?workflow_stage=filing">
                <div className={`sidebar-item ${pathname === '/' ? '' : ''}`}>
                  <span>📝</span>
                  <span>商户备案</span>
                </div>
              </Link>
              <Link href="/?workflow_stage=review">
                <div className="sidebar-item">
                  <span>📄</span>
                  <span>材料审核</span>
                </div>
              </Link>
              <Link href="/?workflow_stage=site_check">
                <div className="sidebar-item">
                  <span>🔍</span>
                  <span>现场核查</span>
                </div>
              </Link>
            </div>
          </aside>

          <main>{children}</main>
        </div>
      </div>
    </div>
  );
}
