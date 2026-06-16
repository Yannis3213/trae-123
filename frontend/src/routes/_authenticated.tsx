import React, { useEffect } from 'react';
import { createFileRoute, Outlet, useNavigate, Link } from '@tanstack/react-router';
import { useAuth } from '../lib/auth';
import { roleLabelMap } from '../types';

export const Route = createFileRoute('/_authenticated')({
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate({ to: '/' });
    }
  }, [user, loading, navigate]);

  if (loading || !user) {
    return (
      <div className="page-loading">
        加载中...
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <Link to="/dashboard" style={{ textDecoration: 'none', color: 'inherit' }}>
          <h1>眼科诊所 · 耗材申领单校验系统</h1>
        </Link>
        <div className="header-user">
          <span>{user.name}</span>
          <span className="role-tag">{roleLabelMap[user.role] || user.role}</span>
          <button
            onClick={async () => {
              await logout();
              navigate({ to: '/' });
            }}
          >
            退出
          </button>
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
