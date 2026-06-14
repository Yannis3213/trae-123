import React from 'react';
import {
  createRootRoute,
  Link,
  Outlet,
  useRouter,
  useNavigate,
  HeadContent,
  Scripts,
} from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth, ROLE_LABELS } from '~/auth';
import type { Role } from '~/types';
import '~/styles.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, staleTime: 5_000, retry: 1 },
  },
});

function TopBar() {
  const { currentUser, impersonatedRole, switchRole, logout } = useAuth();
  const router = useRouter();
  const navigate = useNavigate();
  const role: Role = (currentUser?.role as Role) || 'customer_service';
  if (!currentUser) return null;
  return (
    <div className="topbar">
      <Link to="/" className="topbar-title" style={{ textDecoration: 'none', color: 'inherit' }}>
        🔥 燃气服务公司 · 批量导入后校验换表申请系统
      </Link>
      <div className="topbar-actions">
        <div style={{ fontSize: 12, opacity: 0.9 }}>模拟角色切换：</div>
        <select
          className="role-select"
          value={role}
          onChange={(e) => switchRole(e.target.value as Role)}
        >
          {[
            { value: 'customer_service', label: '客服坐席' },
            { value: 'safety_supervisor', label: '安检主管' },
            { value: 'operations_manager', label: '运营负责人' },
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {impersonatedRole && (
          <span
            style={{
              fontSize: 11,
              background: 'rgba(251,191,36,0.2)',
              padding: '3px 8px',
              borderRadius: 4,
            }}
          >
            演示：模拟{ROLE_LABELS[impersonatedRole]}
          </span>
        )}
        <div className="user-info">
          <div className="user-badge">{currentUser?.realName?.[0] || 'U'}</div>
          <div>
            <div style={{ fontWeight: 600 }}>{currentUser?.realName}</div>
            <div style={{ fontSize: 11, opacity: 0.85 }}>
              @{currentUser?.username} · {currentUser?.roleLabel}
            </div>
          </div>
        </div>
        <button
          className="logout-btn"
          onClick={() => {
            logout();
            navigate({ to: '/login' });
          }}
        >
          退出
        </button>
      </div>
    </div>
  );
}

function RootInner() {
  return (
    <AuthProvider>
      <TopBar />
      <Outlet />
      <TanStackRouterDevtools position="bottom-right" />
    </AuthProvider>
  );
}

function RootComponent() {
  return (
    <QueryClientProvider client={queryClient}>
      <RootInner />
    </QueryClientProvider>
  );
}

export const Route = createRootRoute({
  component: () => (
    <>
      <HeadContent />
      <div>
        <RootComponent />
      </div>
      <Scripts />
    </>
  ),
});

export const routeTree = Route;
