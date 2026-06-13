'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ClipboardList,
  Bell,
  PackageOpen,
  Settings,
  LogOut,
  User,
  LayoutDashboard,
  AlertTriangle,
  BarChart3,
} from 'lucide-react';
import { useAuthStore } from '@/lib/auth';
import {
  statusColorMap,
  warningColorMap,
  roleColorMap,
  DEMO_ACCOUNTS,
} from '@/lib/utils';
import { BACKEND_PORT, FRONTEND_PORT } from '@/lib/api';

const navItems = [
  {
    path: '/orders',
    label: '设备借用单工作台',
    icon: ClipboardList,
  },
  {
    path: '/warning-queue',
    label: '到期预警队列',
    icon: AlertTriangle,
  },
  {
    path: '/equipments',
    label: '实训设备库',
    icon: PackageOpen,
  },
  {
    path: '/stats',
    label: '流转统计',
    icon: BarChart3,
  },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, token, logout } = useAuthStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (!token) {
      router.replace('/login');
    }
  }, [token, router]);

  if (!mounted || !token || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-gray-400">加载中...</div>
      </div>
    );
  }

  const switchAccount = async (account: (typeof DEMO_ACCOUNTS)[number]) => {
    try {
      const { useAuthStore } = await import('@/lib/auth');
      const auth = useAuthStore.getState();
      logout();
      setTimeout(async () => {
        await auth.login(account.username, account.password);
        router.push('/orders');
        router.refresh();
      }, 50);
    } catch (_) {}
  };

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-100 flex flex-col">
        <div className="p-5 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white font-bold shadow-md">
              借
            </div>
            <div>
              <div className="font-semibold text-gray-900 leading-tight">
                设备借用单
              </div>
              <div className="text-xs text-gray-500 mt-0.5">
                职业技能学校 · 工作台
              </div>
            </div>
          </div>
          <div className="mt-4 flex gap-2 text-xs">
            <span className="badge bg-gray-50 border-gray-200 text-gray-600">
              前端端口 {FRONTEND_PORT}
            </span>
            <span className="badge bg-gray-50 border-gray-200 text-gray-600">
              后端 {BACKEND_PORT}
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((it) => {
            const active = pathname === it.path || pathname?.startsWith(it.path + '/');
            return (
              <Link
                key={it.path}
                href={it.path}
                className={`sidebar-link ${active ? 'active' : ''}`}
              >
                <it.icon size={18} />
                <span>{it.label}</span>
              </Link>
            );
          })}

          <div className="pt-4 mt-4 border-t border-gray-100">
            <div className="px-4 pb-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
              快速角色切换
            </div>
            {DEMO_ACCOUNTS.map((acc) => {
              const active = user.username === acc.username;
              return (
                <button
                  key={acc.username}
                  onClick={() => switchAccount(acc)}
                  className={`w-full text-left sidebar-link ${active ? 'active' : ''}`}
                  title={acc.tip}
                >
                  <User size={16} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm truncate">{acc.full_name}</div>
                    <div
                      className={`badge mt-0.5 ${roleColorMap[acc.role]}`}
                      style={{ border: 'none' }}
                    >
                      {acc.role}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="p-3 border-t border-gray-100 space-y-2">
          <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-gray-50">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-white flex items-center justify-center text-sm font-semibold">
              {user.full_name.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-gray-900 truncate">
                {user.full_name}
              </div>
              <div className="text-xs text-gray-500 truncate">
                {user.username} · {user.department}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              logout();
              router.push('/login');
            }}
            className="w-full btn-ghost text-rose-600 !border-rose-100 !bg-rose-50 hover:!bg-rose-100"
          >
            <LogOut size={16} /> 退出登录
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-10 h-16 bg-white/90 backdrop-blur border-b border-gray-100 flex items-center justify-between px-6">
          <div>
            <h1 className="text-lg font-semibold text-gray-900">
              {navItems.find((n) => pathname === n.path || pathname?.startsWith(n.path + '/'))?.label ||
                '工作台'}
            </h1>
            <div className="text-xs text-gray-500 flex items-center gap-2">
              <span>当前角色</span>
              <span className={`badge ${roleColorMap[user.role]}`}>{user.role}</span>
              <span className="text-gray-300">|</span>
              <span>按角色自动过滤列表与操作权限</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/orders/new" className="btn-primary">
              <ClipboardList size={16} />
              发起借用单
            </Link>
          </div>
        </header>
        <div className="flex-1 p-6 overflow-auto">{children}</div>
      </main>
    </div>
  );
}
