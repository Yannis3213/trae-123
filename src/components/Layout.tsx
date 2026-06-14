import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { FileText, Layers, BarChart3, LogOut, Zap } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useDeclarationStore } from '@/store/declarationStore';
import { ROLE_MAP } from '@/lib/constants';
import { cn } from '@/lib/utils';

const navItems = [
  { to: '/declarations', label: '申报单列表', icon: FileText },
  { to: '/batch', label: '批量处理', icon: Layers },
  { to: '/stats', label: '统计面板', icon: BarChart3 },
];

export default function Layout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const toasts = useDeclarationStore((s) => s.toasts);
  const removeToast = useDeclarationStore((s) => s.removeToast);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-60 bg-primary flex flex-col flex-shrink-0">
        <div className="p-5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Zap className="w-6 h-6 text-gold" />
            <h1 className="text-white font-bold text-lg">交易申报单系统</h1>
          </div>
        </div>

        {user && (
          <div className="p-5 border-b border-white/10">
            <p className="text-white text-sm font-medium">{user.display_name}</p>
            <span className="inline-block mt-1 px-2 py-0.5 rounded text-xs bg-gold/20 text-gold">
              {ROLE_MAP[user.role] || user.role}
            </span>
          </div>
        )}

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-colors',
                  isActive
                    ? 'bg-white/15 text-white font-medium'
                    : 'text-white/70 hover:bg-white/10 hover:text-white'
                )
              }
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm text-white/70 hover:bg-white/10 hover:text-white w-full transition-colors"
          >
            <LogOut className="w-4 h-4" />
            退出登录
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto bg-gray-50">
        <Outlet />
      </main>

      <div className="fixed top-4 right-4 z-50 space-y-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'px-4 py-2 rounded-lg shadow-lg text-sm text-white animate-in slide-in-from-right cursor-pointer',
              t.type === 'success' ? 'bg-green-500' : 'bg-red-500'
            )}
            onClick={() => removeToast(t.id)}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
