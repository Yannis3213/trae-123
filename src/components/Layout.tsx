import { useState, useEffect, useCallback } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Mountain,
  MessageSquare,
  UserCheck,
  CheckCircle,
  Upload,
  Bell,
  BarChart3,
  Download,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { ROLE_MAP } from '@/utils/constants';
import { api } from '@/utils/api';

const NAV_ITEMS = [
  { to: '/', label: '游客投诉', icon: MessageSquare },
  { to: '/assignment', label: '责任分派', icon: UserCheck },
  { to: '/review', label: '闭环回访', icon: CheckCircle },
  { to: '/import', label: '批量导入', icon: Upload },
];

const NAV_ITEMS_SECONDARY = [
  { to: '/notifications', label: '通知中心', icon: Bell },
  { to: '/statistics', label: '数据统计', icon: BarChart3 },
  { to: '/export', label: '数据导出', icon: Download },
];

const PAGE_TITLES: Record<string, string> = {
  '/': '游客投诉',
  '/assignment': '责任分派',
  '/review': '闭环回访',
  '/import': '批量导入',
  '/notifications': '通知中心',
  '/statistics': '数据统计',
  '/export': '数据导出',
};

export default function Layout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await api.get<{ id: number; is_read: boolean }[]>('/notifications?is_read=false');
      setUnreadCount(Array.isArray(res) ? res.length : 0);
    } catch {
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchUnreadCount();
      const interval = setInterval(fetchUnreadCount, 30000);
      return () => clearInterval(interval);
    }
  }, [user, fetchUnreadCount]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getPageTitle = () => {
    if (location.pathname.startsWith('/complaints/')) return '投诉详情';
    return PAGE_TITLES[location.pathname] || '景区投诉管理';
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-colors ${
      isActive
        ? 'bg-scenic-700/50 text-white border-l-3 border-scenic-300 font-medium'
        : 'text-scenic-200 hover:bg-scenic-800/50 hover:text-white'
    }`;

  const SidebarContent = () => (
    <>
      <div className="px-5 py-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-scenic-600 rounded-lg flex items-center justify-center">
            <Mountain className="w-5 h-5 text-white" />
          </div>
          <span className="text-lg font-bold text-white tracking-wide">景区投诉管理</span>
        </div>
      </div>

      <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={navLinkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <item.icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        ))}

        <div className="my-3 mx-4 border-t border-scenic-700/50" />

        {NAV_ITEMS_SECONDARY.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={navLinkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <item.icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="px-4 py-4 border-t border-scenic-700/50">
        <div className="flex items-center gap-3 px-2 mb-3">
          <div className="w-8 h-8 bg-scenic-600 rounded-full flex items-center justify-center text-white text-sm font-medium">
            {user?.displayName?.charAt(0) || 'U'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-white font-medium truncate">{user?.displayName}</p>
            <p className="text-xs text-scenic-300">{user?.role ? ROLE_MAP[user.role] : ''}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 w-full px-3 py-2 text-sm text-scenic-300 hover:text-white hover:bg-scenic-800/50 rounded-lg transition-colors"
        >
          <LogOut className="w-4 h-4" />
          退出登录
        </button>
      </div>
    </>
  );

  return (
    <div className="h-screen flex overflow-hidden">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className="hidden lg:flex w-60 bg-scenic-900 text-white flex-col shrink-0">
        <SidebarContent />
      </aside>

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-scenic-900 text-white flex-col transform transition-transform duration-200 lg:hidden ${
          sidebarOpen ? 'flex translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarContent />
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-zinc-200 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-1.5 -ml-1.5 text-zinc-500 hover:text-zinc-700 rounded-lg hover:bg-zinc-100"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-base font-semibold text-zinc-800">{getPageTitle()}</h2>
          </div>
          <div className="flex items-center gap-4">
            <NavLink
              to="/notifications"
              onClick={fetchUnreadCount}
              className="relative p-2 text-zinc-400 hover:text-zinc-600 rounded-lg hover:bg-zinc-100 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-red-500 text-white text-[10px] font-medium shadow-sm" style={{ fontSize: '10px', lineHeight: 1 }}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </NavLink>
            <div className="w-8 h-8 bg-scenic-100 text-scenic-700 rounded-full flex items-center justify-center text-sm font-medium">
              {user?.displayName?.charAt(0) || 'U'}
            </div>
          </div>
        </header>

        <main className="flex-1 bg-zinc-50 p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
