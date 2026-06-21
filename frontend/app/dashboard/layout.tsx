'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  FileText,
  BarChart3,
  LogOut,
  Shield,
  User,
  Menu,
  X,
  ChevronsRight,
  FileEdit,
  CheckSquare,
  BookCheck,
  Wrench,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useRole } from '@/lib/role-context';
import RoleSwitcher from '@/components/RoleSwitcher';
import { roleToText } from '@/lib/utils';
import type { ReactNode } from 'react';

const navItems = [
  {
    icon: LayoutDashboard,
    label: '仪表盘',
    href: '/dashboard',
    match: (p: string) => p === '/dashboard',
  },
  {
    icon: FileText,
    label: '预算调整单',
    href: '/dashboard/docs',
    match: (p: string) => p.startsWith('/dashboard/docs'),
    badge: null as string | null,
  },
  {
    icon: BarChart3,
    label: '统计分析',
    href: '/dashboard/stats',
    match: (p: string) => p.startsWith('/dashboard/stats'),
  },
];

const quickActions = [
  {
    icon: FileEdit,
    label: '预算调整',
    href: '/dashboard/docs?status=submitted_pending_adjust',
    role: ['budget_adjuster', 'admin'],
    color: 'bg-blue-500',
  },
  {
    icon: CheckSquare,
    label: '部门确认',
    href: '/dashboard/docs?status=adjusted_pending_dept',
    role: ['dept_confirmer', 'admin'],
    color: 'bg-indigo-500',
  },
  {
    icon: BookCheck,
    label: '登记处理',
    href: '/dashboard/docs?status=dept_confirmed_pending_register',
    role: ['registrar', 'admin'],
    color: 'bg-purple-500',
  },
  {
    icon: Wrench,
    label: '补正处理',
    href: '/dashboard/docs?status=rejected',
    role: ['budget_adjuster', 'dept_confirmer', 'registrar', 'admin'],
    color: 'bg-orange-500',
  },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout, isAuthenticated } = useAuth();
  const { currentRole } = useRole();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token && !isAuthenticated) {
      router.replace('/login');
      return;
    }
    setReady(true);
  }, [isAuthenticated, router]);

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-primary-600">加载中...</div>
      </div>
    );
  }

  const visibleQuick = quickActions.filter((q) => q.role.includes(currentRole));

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-20'
        } bg-white border-r border-gray-200 flex flex-col transition-all duration-300 flex-shrink-0 sticky top-0 h-screen`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-gray-200 flex-shrink-0">
          {sidebarOpen ? (
            <div className="flex items-center gap-2">
              <Shield className="h-8 w-8 text-primary-600" />
              <span className="text-lg font-bold text-primary-700 whitespace-nowrap">
                预算管理
              </span>
            </div>
          ) : (
            <Shield className="h-8 w-8 text-primary-600 mx-auto" />
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors text-gray-500"
            title={sidebarOpen ? '收起侧栏' : '展开侧栏'}
          >
            {sidebarOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-auto">
          {sidebarOpen && (
            <p className="px-3 pt-2 pb-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
              主导航
            </p>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname || '');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                  active
                    ? 'bg-primary-50 text-primary-700 font-medium shadow-sm'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}
                title={!sidebarOpen ? item.label : undefined}
              >
                <Icon
                  className={`h-5 w-5 flex-shrink-0 ${
                    active ? 'text-primary-600' : ''
                  }`}
                />
                {sidebarOpen && (
                  <span className="whitespace-nowrap">{item.label}</span>
                )}
              </Link>
            );
          })}

          {visibleQuick.length > 0 && sidebarOpen && (
            <div className="pt-4">
              <p className="px-3 pt-2 pb-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                快捷入口
              </p>
              {visibleQuick.map((q) => {
                const Icon = q.icon;
                return (
                  <Link
                    key={q.href}
                    href={q.href}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors"
                  >
                    <span className={`w-2 h-2 rounded-full ${q.color}`} />
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    <span className="whitespace-nowrap text-sm">{q.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-gray-200 flex-shrink-0">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-3 py-2.5 text-gray-600 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
            title={!sidebarOpen ? '退出登录' : undefined}
          >
            <LogOut className="h-5 w-5 flex-shrink-0" />
            {sidebarOpen && <span>退出登录</span>}
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 flex-shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            {!sidebarOpen && (
              <Shield className="h-6 w-6 text-primary-600 lg:hidden" />
            )}
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-gray-900 truncate">
                {navItems.find((n) => n.match(pathname || ''))?.label || '工作台'}
              </h1>
              <p className="text-xs text-gray-500 truncate">
                欢迎回来，
                <span className="font-medium text-gray-700">
                  {user?.name || '用户'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <RoleSwitcher />
            <div className="flex items-center gap-2 pl-3 border-l border-gray-200">
              <div className="w-9 h-9 bg-gradient-to-br from-primary-500 to-blue-600 rounded-full flex items-center justify-center shadow-sm text-white font-semibold text-sm">
                {(user?.name || 'U').charAt(0)}
              </div>
              <div className="hidden sm:block">
                <p className="text-sm font-medium text-gray-900 leading-tight">
                  {user?.name || '用户'}
                </p>
                <p className="text-xs text-gray-500 leading-tight">
                  {roleToText(currentRole)}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
