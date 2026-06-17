import { NavLink, useLocation, useNavigate } from '@remix-run/react';
import { useEffect } from 'react';
import { useAuth } from '~/lib/auth-context';
import { ROLE_NAMES, ROLE_DESC, RoleType } from '~/lib/constants';
import ToastContainer from '~/components/Toast';
import { toast } from '~/components/Toast';

const NAV_ITEMS: { key: string; to: string; label: string; icon: string; roles: RoleType[] }[] = [
  { key: 'approvals', to: '/approvals', label: '搭建审批单', icon: '📋', roles: ['registrar', 'supervisor', 'reviewer'] },
  { key: 'build', to: '/approvals?tab=build', label: '搭建申请', icon: '🏗', roles: ['registrar', 'supervisor', 'reviewer'] },
  { key: 'drawing', to: '/approvals?tab=drawing', label: '图纸审核', icon: '📐', roles: ['registrar', 'supervisor', 'reviewer'] },
  { key: 'entry', to: '/approvals?tab=entry', label: '进场放行', icon: '🚪', roles: ['registrar', 'supervisor', 'reviewer'] },
  { key: 'audit', to: '/audit', label: '审计轨迹', icon: '📜', roles: ['registrar', 'supervisor', 'reviewer'] },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user && location.pathname !== '/login') {
      navigate('/login', { replace: true });
    }
  }, [user, loading, location.pathname, navigate]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-500">加载中...</div>
      </div>
    );
  }

  const allowedNav = NAV_ITEMS.filter(n => n.roles.includes(user.role as RoleType));

  const roleColors = {
    registrar: 'from-sky-500 to-blue-600',
    supervisor: 'from-amber-500 to-orange-600',
    reviewer: 'from-emerald-500 to-teal-600',
  }[user.role as RoleType];

  const handleLogout = async () => {
    await logout();
    toast.info('已退出登录');
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="w-60 flex-shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 flex-shrink-0">
          <div className={`w-9 h-9 bg-gradient-to-br ${roleColors} rounded-lg flex items-center justify-center text-white text-lg`}>
            🏛
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-slate-800 leading-tight truncate">搭建审批系统</div>
            <div className="text-[11px] text-slate-400 mt-0.5">月底集中处理</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {allowedNav.map(item => {
            const isActive = location.pathname.startsWith(item.to.split('?')[0]);
            return (
              <NavLink
                key={item.key}
                to={item.to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition
                  ${isActive
                    ? 'bg-blue-50 text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'}`}
              >
                <span className="text-lg">{item.icon}</span>
                <span>{item.label}</span>
                {isActive && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-blue-500"></span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 flex-shrink-0">
          <div className={`p-3 rounded-xl bg-gradient-to-br ${roleColors} text-white`}>
            <div className="text-xs opacity-90 mb-1">当前角色</div>
            <div className="font-semibold text-sm">{ROLE_NAMES[user.role as RoleType]}</div>
            <div className="text-[11px] opacity-80 mt-0.5">{ROLE_DESC[user.role as RoleType]}</div>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between flex-shrink-0">
          <div>
            <h1 className="text-base font-bold text-slate-800">展会主办方-月底集中处理搭建审批单系统</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-sm font-medium text-slate-700">{user.name}</div>
              <div className="text-xs text-slate-400">{user.department || ''}</div>
            </div>
            <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${roleColors} text-white flex items-center justify-center font-semibold`}>
              {user.name.charAt(0)}
            </div>
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 text-xs rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800 transition"
            >
              退出
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
