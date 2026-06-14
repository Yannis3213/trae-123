import { getUser, clearToken, User, formatDate, STATUS_COLOR, STATUS_MAP, WARNING_COLOR, WARNING_MAP } from '../utils/api.ts';

export interface LayoutProps {
  active: string;
  children: any;
}

export function checkAuth(): User | null {
  if (typeof window === 'undefined') return null;
  const user = getUser();
  if (!user) {
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    return null;
  }
  return user;
}

export function logout() {
  clearToken();
  window.location.href = '/login';
}

export default function Layout({ active, children }: LayoutProps) {
  const user = checkAuth();
  if (!user) return null;

  const menuItems = [
    { key: 'approvals', label: '装修申请列表', icon: '📋', href: '/approvals' },
    { key: 'warnings', label: '到期预警', icon: '⚠️', href: '/warnings' },
    { key: 'batch', label: '批量处理', icon: '⚡', href: '/batch' },
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f1f5f9' }}>
      <aside style={{
        width: 240,
        background: 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)',
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
        padding: '20px 0'
      }}>
        <div style={{ padding: '0 20px 24px 20px', borderBottom: '1px solid #334155' }}>
          <div style={{ fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            🏢 <span>物业服务中心</span>
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>装修审批管理系统</div>
        </div>

        <nav style={{ padding: '16px 12px', flex: 1 }}>
          {menuItems.map(m => (
            <a
              key={m.key}
              href={m.href}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '11px 14px',
                borderRadius: 8,
                marginBottom: 4,
                color: active === m.key ? '#fff' : '#94a3b8',
                background: active === m.key ? '#3b82f6' : 'transparent',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: active === m.key ? 600 : 400,
                transition: 'all 0.15s'
              }}
            >
              <span style={{ fontSize: 16 }}>{m.icon}</span>
              <span>{m.label}</span>
            </a>
          ))}
        </nav>

        <div style={{ padding: '16px 20px', borderTop: '1px solid #334155' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: '#3b82f6', display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              fontSize: 14, fontWeight: 600
            }}>
              {user.realName.charAt(0)}
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{user.realName}</div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>{user.roleName}</div>
            </div>
          </div>
          <button
            onClick={logout}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid #475569',
              background: 'transparent',
              color: '#cbd5e1',
              cursor: 'pointer',
              fontSize: 12
            }}
          >
            退出登录
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {children}
      </main>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLOR[status] || '#64748b';
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '3px 10px',
      borderRadius: 999,
      fontSize: 12,
      fontWeight: 500,
      color,
      background: `${color}15`,
      border: `1px solid ${color}33`
    }}>
      {STATUS_MAP[status] || status}
    </span>
  );
}

export function WarningBadge({ level }: { level: string }) {
  const color = WARNING_COLOR[level] || '#64748b';
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '2px 8px',
      borderRadius: 4,
      fontSize: 11,
      fontWeight: 500,
      color: '#fff',
      background: color
    }}>
      {WARNING_MAP[level] || level}
    </span>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: any }) {
  return (
    <div style={{
      background: '#fff',
      borderBottom: '1px solid #e2e8f0',
      padding: '20px 28px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between'
    }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, color: '#0f172a', fontWeight: 700 }}>{title}</h2>
        {subtitle && <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: 13 }}>{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({ children, style }: { children: any; style?: any }) {
  return (
    <div style={{
      background: '#fff',
      borderRadius: 12,
      border: '1px solid #e2e8f0',
      ...style
    }}>
      {children}
    </div>
  );
}

export function StatCard({ label, value, color, icon }: { label: string; value: number; color: string; icon: string }) {
  return (
    <div style={{
      padding: 16,
      borderRadius: 12,
      background: `linear-gradient(135deg, ${color}15 0%, ${color}05 100%)`,
      border: `1px solid ${color}22`
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{ fontSize: 16 }}>{icon}</span>
        <span style={{ fontSize: 12, color: '#475569' }}>{label}</span>
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

export { formatDate };
