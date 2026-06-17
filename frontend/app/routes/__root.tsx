import {
  createRootRoute,
  Link,
  Outlet,
  useLocation,
} from '@tanstack/react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuthStore } from '../../src/store/auth';
import { roleLabels, type UserRole } from '../../src/types';
import BatchImportModal from '../../src/components/BatchImportModal';
import '../../src/styles/global.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5000,
    },
  },
});

function RootLayout() {
  const { user, role, switchRole } = useAuthStore();
  const location = useLocation();
  const [showImportModal, setShowImportModal] = useState(false);

  const roles: UserRole[] = ['data_officer', 'construction_manager', 'project_manager'];

  const navLinks = [
    { to: '/', label: '🏠 工作台', key: 'home' },
    { to: '/import-history', label: '📋 导入历史', key: 'history' },
  ];

  return (
    <QueryClientProvider client={queryClient}>
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <header style={{
          background: 'linear-gradient(90deg, #1890ff 0%, #096dd9 100%)',
          color: 'white',
          padding: '0 24px',
          height: '56px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{ fontSize: '18px', fontWeight: '600' }}>
              🏗️ 建筑施工项目部
            </div>
            <div style={{ fontSize: '13px', opacity: 0.9 }}>
              TanStack Start 版本
            </div>
            <nav style={{ display: 'flex', gap: '4px', marginLeft: '12px', borderLeft: '1px solid rgba(255,255,255,0.3)', paddingLeft: '12px' }}>
              {navLinks.map((link) => (
                <Link
                  key={link.key}
                  to={link.to}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '4px',
                    fontSize: '13px',
                    color: 'white',
                    textDecoration: 'none',
                    background: location.pathname === link.to ? 'rgba(255,255,255,0.2)' : 'transparent',
                    transition: 'all 0.2s',
                  }}
                  activeOptions={{ exact: true }}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '13px', opacity: 0.9 }}>角色：</span>
              {roles.map((r) => (
                <button
                  key={r}
                  onClick={() => switchRole(r)}
                  style={{
                    padding: '4px 12px',
                    borderRadius: '4px',
                    border: '1px solid rgba(255,255,255,0.5)',
                    background: role === r ? 'white' : 'transparent',
                    color: role === r ? '#1890ff' : 'white',
                    fontSize: '13px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  {roleLabels[r]}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '13px' }}>👤 {user?.name}</span>
            </div>
          </div>
        </header>

        <div style={{
          padding: '12px 24px',
          background: 'white',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
        }}>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setShowImportModal(true)}
          >
            📥 批量导入签证单
          </button>
          <div style={{ flex: 1 }} />
          <div style={{ fontSize: '13px', color: '#666' }}>
            当前角色：<span style={{ fontWeight: 500, color: '#1890ff' }}>{roleLabels[role as UserRole]}</span>
          </div>
        </div>

        <div style={{ flex: 1, padding: '16px 24px', background: '#f5f7fa' }}>
          <Outlet />
        </div>

        {showImportModal && (
          <BatchImportModal
            onClose={() => setShowImportModal(false)}
            onSuccess={() => setShowImportModal(false)}
          />
        )}
      </div>
    </QueryClientProvider>
  );
}

export const Route = createRootRoute({
  component: RootLayout,
});
