import { useState, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { ROLE_LABELS } from '../lib/api';

interface NavItem {
  key: string;
  label: string;
  icon: string;
  href: string;
  roles?: string[];
}

const NAV: NavItem[] = [
  { key: 'orders', label: '处方订单', icon: '📋', href: '/' },
  { key: 'review', label: '处方审核', icon: '🔍', href: '/review', roles: ['prescription_auditor', 'licensed_pharmacist', 'chain_reviewer', 'regional_manager'] },
  { key: 'picking', label: '药品拣配', icon: '💊', href: '/picking', roles: ['licensed_pharmacist', 'store_clerk', 'prescription_registrar', 'regional_manager'] },
  { key: 'pickup', label: '顾客取药', icon: '🤝', href: '/pickup', roles: ['store_clerk', 'prescription_registrar', 'regional_manager'] },
  { key: 'audit', label: '审计轨迹', icon: '📜', href: '/audit' },
];

export function AppLayout({ children, current }: { children: ReactNode; current?: string }) {
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  if (!user) return <>{children}</>;

  const navItems = NAV.filter((n) => !n.roles || n.roles.includes(user.role));

  return (
    <div style={styles.root}>
      <aside style={{ ...styles.sidebar, width: collapsed ? 64 : 232 }}>
        <div style={styles.logoBox}>
          <span style={{ fontSize: 28 }}>💊</span>
          {!collapsed && (
            <div>
              <div style={styles.logoTitle}>药房追溯系统</div>
              <div style={styles.logoSub}>Prescription Tracing</div>
            </div>
          )}
        </div>

        <nav style={styles.nav}>
          {navItems.map((item) => {
            const active = current === item.key || (item.key === 'orders' && !current);
            return (
              <a
                key={item.key}
                href={item.href}
                style={{
                  ...styles.navItem,
                  background: active ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                  color: active ? '#2563eb' : '#475569',
                  borderLeft: active ? '3px solid #2563eb' : '3px solid transparent',
                }}
              >
                <span style={{ fontSize: 18 }}>{item.icon}</span>
                {!collapsed && <span style={{ fontSize: 14, fontWeight: 500 }}>{item.label}</span>}
              </a>
            );
          })}
        </nav>

        <button style={styles.collapseBtn} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? '»' : '«'}
        </button>
      </aside>

      <div style={styles.main}>
        <header style={styles.header}>
          <div style={styles.headerTitle}>
            <h2 style={{ margin: 0, fontSize: 18, color: '#0f172a' }}>
              连锁药房-历史记录追溯处方订单系统
            </h2>
          </div>
          <div style={styles.userBox}>
            <div style={styles.userInfo}>
              <div style={{ fontWeight: 600, color: '#0f172a' }}>{user.real_name}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] || user.role}
                {user.store ? ` · ${user.store.name}` : ''}
              </div>
            </div>
            <div style={styles.avatar}>
              {user.real_name.slice(-1)}
            </div>
            <button onClick={logout} style={styles.logoutBtn}>
              退出
            </button>
          </div>
        </header>
        <div style={styles.content}>{children}</div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: { display: 'flex', minHeight: '100vh', background: '#f1f5f9' },
  sidebar: {
    background: '#ffffff',
    borderRight: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    transition: 'width 0.2s',
    position: 'relative',
  },
  logoBox: {
    padding: '20px 16px',
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    borderBottom: '1px solid #f1f5f9',
  },
  logoTitle: { fontSize: 15, fontWeight: 700, color: '#0f172a' },
  logoSub: { fontSize: 10, color: '#94a3b8', letterSpacing: 0.5 },
  nav: { flex: 1, padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 2 },
  navItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '11px 16px',
    textDecoration: 'none',
    cursor: 'pointer',
    transition: 'all 0.15s',
  },
  collapseBtn: {
    position: 'absolute',
    right: -12,
    top: 24,
    width: 24,
    height: 24,
    borderRadius: '50%',
    border: '1px solid #e2e8f0',
    background: '#fff',
    cursor: 'pointer',
    fontSize: 12,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 },
  header: {
    background: '#fff',
    borderBottom: '1px solid #e2e8f0',
    padding: '14px 24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {},
  userBox: { display: 'flex', alignItems: 'center', gap: 12 },
  userInfo: { textAlign: 'right' },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #3b82f6, #06b6d4)',
    color: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 600,
  },
  logoutBtn: {
    padding: '6px 14px',
    borderRadius: 6,
    border: '1px solid #e2e8f0',
    background: '#fff',
    cursor: 'pointer',
    fontSize: 13,
    color: '#475569',
  },
  content: { padding: 24, flex: 1, overflow: 'auto' },
};
export default AppLayout;
