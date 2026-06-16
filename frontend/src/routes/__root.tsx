import { createRootRoute, Outlet, useRouter } from '@tanstack/react-router';
import { useAuth } from '../lib/auth';
import { roleLabelMap } from '../types';
import { useEffect } from 'react';

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  const { user, logout, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user && router.state.location.pathname !== '/') {
      router.navigate({ to: '/' });
    }
  }, [user, loading, router]);

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center' }}>加载中...</div>;
  }

  if (!user) {
    return <Outlet />;
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>🏥 眼科诊所 · 耗材申领单校验系统</h1>
        <div className="header-user">
          <span className="role-tag">{roleLabelMap[user.role]}</span>
          <span>{user.name}</span>
          <button
            onClick={async () => {
              await logout();
              router.navigate({ to: '/' });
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
