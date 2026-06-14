import { useState, useEffect } from 'preact/hooks';
import {
  getUser, clearToken, User, formatDate, STATUS_COLOR, STATUS_MAP,
  WARNING_COLOR, WARNING_MAP, DEMO_ACCOUNTS, switchRole, ROLE_SHORT
} from '../utils/api.ts';

export interface LayoutProps {
  active: string;
  breadcrumbs?: { label: string; href?: string }[];
  children: any;
}

export function checkAuth(): User | null {
  if (typeof window === 'undefined') return null;
  const user = getUser();
  if (!user) {
    window.location.href = '/login';
    return null;
  }
  return user;
}

export function logout() {
  clearToken();
  window.location.href = '/login';
}

export default function Layout({ active, breadcrumbs, children }: LayoutProps) {
  const user = checkAuth();
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchMsg, setSwitchMsg] = useState('');

  useEffect(() => {
    if (!roleMenuOpen) return;
    const closer = () => setRoleMenuOpen(false);
    window.addEventListener('click', closer);
    return () => window.removeEventListener('click', closer);
  }, [roleMenuOpen]);

  if (!user) return null;

  const menuItems = [
    { key: 'dashboard', label: '首页工作台', icon: '🏠', href: '/' },
    { key: 'approvals', label: '装修申请列表', icon: '📋', href: '/approvals' },
    { key: 'detail', label: '审批单详情', icon: '📄', href: null },
    { key: 'batch', label: '批量处理', icon: '⚡', href: '/batch' },
    { key: 'warnings', label: '到期预警', icon: '⚠️', href: '/warnings' },
  ].filter(m => m.href !== null || m.key === 'detail');

  const currentAccount = DEMO_ACCOUNTS.find(a => a.username === user.username);

  const handleSwitchRole = async (acc: typeof DEMO_ACCOUNTS[number]) => {
    if (acc.username === user.username) { setRoleMenuOpen(false); return; }
    setSwitching(true);
    setSwitchMsg(`切换到 ${acc.realName}（${ROLE_SHORT[acc.role]}）...`);
    try {
      const ok = await switchRole(acc);
      if (ok) {
        setSwitchMsg('✓ 切换成功，正在刷新...');
        setTimeout(() => { window.location.href = '/approvals'; }, 600);
      } else {
        setSwitchMsg('✗ 切换失败');
        setTimeout(() => setSwitchMsg(''), 1500);
      }
    } catch (e) {
      setSwitchMsg('✗ 切换异常');
      setTimeout(() => setSwitchMsg(''), 1500);
    } finally {
      setSwitching(false);
      setRoleMenuOpen(false);
    }
  };

  const breadcrumbList = breadcrumbs && breadcrumbs.length > 0
    ? breadcrumbs
    : [{ label: '首页', href: '/' }, ...(active === 'dashboard' ? []
        : active === 'approvals' ? [{ label: '装修申请列表' }]
        : active === 'detail' ? [{ label: '装修申请列表', href: '/approvals' }, { label: '审批单详情' }]
        : active === 'batch' ? [{ label: '批量处理' }]
        : active === 'warnings' ? [{ label: '到期预警' }]
        : [{ label: active }])];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f1f5f9' }}>
      <aside style={{
        width: 252, flexShrink: 0,
        background: 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)',
        color: '#fff', display: 'flex', flexDirection: 'column', padding: '20px 0'
      }}>
        <a href="/" style={{
          padding: '0 20px 24px 20px',
          borderBottom: '1px solid #334155',
          textDecoration: 'none', color: 'inherit', display: 'block'
        }}>
          <div style={{ fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            🏢 <span>物业服务中心</span>
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
            月底集中处理装修审批单系统
          </div>
        </a>

        <nav style={{ padding: '16px 12px', flex: 1 }}>
          {menuItems.map(m => {
            const isActive = m.key === active || (m.key === 'approvals' && active === 'detail');
            return m.href ? (
              <a key={m.key} href={m.href} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '11px 14px', borderRadius: 8, marginBottom: 4,
                color: isActive ? '#fff' : '#94a3b8',
                background: isActive ? '#3b82f6' : 'transparent',
                textDecoration: 'none', fontSize: 14,
                fontWeight: isActive ? 600 : 400,
                transition: 'all 0.15s'
              }}>
                <span style={{ fontSize: 16 }}>{m.icon}</span>
                <span>{m.label}</span>
              </a>
            ) : null;
          })}
        </nav>

        <div style={{ padding: '16px 20px', borderTop: '1px solid #334155', position: 'relative' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            marginBottom: 10, cursor: 'pointer'
          }} onClick={e => { e.stopPropagation(); setRoleMenuOpen(v => !v); }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: currentAccount?.color || '#3b82f6',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 14, fontWeight: 600
            }}>
              {user.realName.charAt(0)}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                {user.realName}
                <span style={{
                  fontSize: 10, padding: '1px 6px', borderRadius: 4,
                  background: `${currentAccount?.color || '#3b82f6'}33`,
                  color: currentAccount?.color || '#93c5fd'
                }}>
                  {ROLE_SHORT[user.role] || user.role}
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.roleName}
              </div>
            </div>
            <span style={{ fontSize: 10, color: '#64748b' }}>{roleMenuOpen ? '▲' : '▼'}</span>
          </div>

          {roleMenuOpen && (
            <div onClick={e => e.stopPropagation()} style={{
              position: 'absolute', left: 12, right: 12, bottom: '100%',
              marginBottom: 6, padding: 6,
              background: '#1e293b',
              border: '1px solid #475569', borderRadius: 8,
              boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
              zIndex: 100
            }}>
              <div style={{ padding: '6px 10px 4px 10px', fontSize: 10, color: '#64748b', fontWeight: 600, letterSpacing: 1 }}>
                快速切换角色
              </div>
              {DEMO_ACCOUNTS.map(acc => (
                <button key={acc.username}
                  onClick={() => handleSwitchRole(acc)}
                  disabled={switching || acc.username === user.username}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    width: '100%', padding: '8px 10px',
                    background: acc.username === user.username ? `${acc.color}22` : 'transparent',
                    border: acc.username === user.username ? `1px solid ${acc.color}55` : '1px solid transparent',
                    borderRadius: 6, cursor: switching ? 'wait' : 'pointer',
                    color: '#e2e8f0', fontSize: 13, marginBottom: 2,
                    opacity: switching ? 0.6 : 1
                  }}>
                  <span style={{
                    width: 24, height: 24, borderRadius: '50%',
                    background: acc.color, display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, fontWeight: 600, color: '#fff', flexShrink: 0
                  }}>
                    {acc.realName.charAt(0)}
                  </span>
                  <div style={{ textAlign: 'left', flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {acc.realName}
                      {acc.username === user.username && <span style={{ fontSize: 10, color: acc.color }}>当前</span>}
                    </div>
                    <div style={{ fontSize: 10, color: '#94a3b8' }}>
                      {acc.username} · {ROLE_SHORT[acc.role]}
                    </div>
                  </div>
                </button>
              ))}
              {switchMsg && (
                <div style={{
                  padding: '6px 10px', fontSize: 11, color: '#93c5fd',
                  borderTop: '1px solid #334155', marginTop: 4
                }}>
                  {switchMsg}
                </div>
              )}
            </div>
          )}

          <button onClick={logout} style={{
            width: '100%', padding: '8px 12px', borderRadius: 6,
            border: '1px solid #475569', background: 'transparent',
            color: '#cbd5e1', cursor: 'pointer', fontSize: 12,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            transition: 'all 0.15s'
          }} onMouseOver={e => {
            (e.currentTarget as HTMLElement).style.background = '#ef444422';
            (e.currentTarget as HTMLElement).style.borderColor = '#ef4444';
            (e.currentTarget as HTMLElement).style.color = '#fca5a5';
          }} onMouseOut={e => {
            (e.currentTarget as HTMLElement).style.background = 'transparent';
            (e.currentTarget as HTMLElement).style.borderColor = '#475569';
            (e.currentTarget as HTMLElement).style.color = '#cbd5e1';
          }}>
            🚪 退出登录
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        <header style={{
          background: '#fff', borderBottom: '1px solid #e2e8f0',
          padding: '10px 28px', display: 'flex', alignItems: 'center', gap: 14,
          fontSize: 13
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#64748b', flexWrap: 'wrap' }}>
            {breadcrumbList.map((b, i) => (
              <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {i > 0 && <span style={{ color: '#cbd5e1' }}>›</span>}
                {b.href
                  ? <a href={b.href} style={{ color: '#64748b', textDecoration: 'none' }}>{b.label}</a>
                  : <span style={{ color: '#0f172a', fontWeight: 600 }}>{b.label}</span>}
              </span>
            ))}
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, color: '#64748b', fontSize: 12 }}>
            <span>当前节点端口：前端 <b style={{ color: '#0f172a' }}>3109</b>，后端 <b style={{ color: '#0f172a' }}>8109</b></span>
          </div>
        </header>
        <div style={{ flex: 1, overflow: 'auto' }}>
          {children}
        </div>
      </main>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLOR[status] || '#64748b';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 500,
      color, background: `${color}15`, border: `1px solid ${color}33`
    }}>
      {STATUS_MAP[status] || status}
    </span>
  );
}

export function WarningBadge({ level, small }: { level: string; small?: boolean }) {
  const color = WARNING_COLOR[level] || '#64748b';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: small ? '1px 6px' : '2px 8px',
      borderRadius: 4, fontSize: small ? 10 : 11, fontWeight: 600,
      color: '#fff', background: color, letterSpacing: 0.3
    }}>
      {WARNING_MAP[level] || level}
    </span>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: any }) {
  return (
    <div style={{
      background: '#fff', borderBottom: '1px solid #e2e8f0',
      padding: '20px 28px', display: 'flex',
      alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap'
    }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, color: '#0f172a', fontWeight: 700 }}>{title}</h2>
        {subtitle && <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: 13 }}>{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({ children, style, pad }: { children: any; style?: any; pad?: number }) {
  return (
    <div style={{
      background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0',
      padding: pad ?? 20, ...style
    }}>
      {children}
    </div>
  );
}

export function StatCard({ label, value, color, icon, hint, onClick }: {
  label: string; value: number; color: string; icon: string; hint?: string; onClick?: () => void;
}) {
  return (
    <div onClick={onClick} style={{
      padding: 16, borderRadius: 12, cursor: onClick ? 'pointer' : 'default',
      background: `linear-gradient(135deg, ${color}12 0%, ${color}04 100%)`,
      border: `1px solid ${color}22`,
      transition: 'all 0.15s'
    }} onMouseOver={e => onClick && ((e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)')}
       onMouseOut={e => onClick && ((e.currentTarget as HTMLElement).style.transform = 'none')}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16 }}>{icon}</span>
          <span style={{ fontSize: 12, color: '#475569' }}>{label}</span>
        </div>
        {hint && <span style={{ fontSize: 10, color: `${color}`, fontWeight: 600 }}>{hint}</span>}
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

export function Button({ children, onClick, variant = 'primary', disabled, style, size = 'md' }: {
  children: any; onClick?: (e: any) => void; variant?: 'primary' | 'danger' | 'success' | 'warning' | 'ghost' | 'secondary';
  disabled?: boolean; style?: any; size?: 'sm' | 'md' | 'lg';
}) {
  const palette: Record<string, { bg: string; color: string; border: string; hover: string }> = {
    primary:   { bg: '#3b82f6', color: '#fff', border: '#2563eb', hover: '#2563eb' },
    success:   { bg: '#10b981', color: '#fff', border: '#059669', hover: '#059669' },
    danger:    { bg: '#ef4444', color: '#fff', border: '#dc2626', hover: '#dc2626' },
    warning:   { bg: '#f59e0b', color: '#fff', border: '#d97706', hover: '#d97706' },
    secondary: { bg: '#64748b', color: '#fff', border: '#475569', hover: '#475569' },
    ghost:     { bg: 'transparent', color: '#475569', border: '#e2e8f0', hover: '#f8fafc' },
  };
  const p = palette[variant] || palette.primary;
  const padding = size === 'sm' ? '6px 12px' : size === 'lg' ? '10px 18px' : '8px 16px';
  const fontSize = size === 'sm' ? 12 : size === 'lg' ? 15 : 13;
  return (
    <button disabled={disabled} onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
      padding, fontSize, fontWeight: 600,
      borderRadius: 8, border: `1px solid ${p.border}`,
      background: p.bg, color: p.color,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.55 : 1,
      transition: 'all 0.15s', ...style
    }} onMouseOver={e => !disabled && ((e.currentTarget as HTMLElement).style.background = p.hover)}
       onMouseOut={e => !disabled && ((e.currentTarget as HTMLElement).style.background = p.bg)}>
      {children}
    </button>
  );
}

export { formatDate };
