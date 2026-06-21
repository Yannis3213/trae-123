'use client';
import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../lib/auth';
import api from '../lib/api';

const navItems = [
  { key: 'dashboard', href: '/dashboard', label: '住客订单', icon: '📋' },
  { key: 'appeals', href: '/appeals', label: '异常申诉', icon: '⚠️' },
  { key: 'batches', href: '/batches', label: '批量结果', icon: '📦' },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [stats, setStats] = useState<any>({ total: 0, 待确认: 0, 异常: 0, 已复查: 0 });

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      api.get<any, any>('/stats').then((r: any) => r && setStats(r.data)).catch(() => {});
    }
  }, [user, pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-slate-500">加载中...</div>
      </div>
    );
  }

  const roleTagClass =
    user.role === 'registrar'
      ? 'bg-blue-100 text-blue-700'
      : user.role === 'auditor'
      ? 'bg-purple-100 text-purple-700'
      : 'bg-amber-100 text-amber-700';

  return (
    <div className="min-h-screen flex">
      <aside className="w-60 bg-slate-900 text-white flex flex-col">
        <div className="p-5 border-b border-slate-800">
          <div className="text-[11px] text-slate-400 mb-1">酒店集团追溯系统</div>
          <div className="text-base font-bold">住客订单中心</div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(item.href + '/');
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                  active ? 'bg-primary text-white shadow' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="text-base">{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800 space-y-2 text-xs text-slate-400">
          <div className="flex justify-between">
            <span>待确认</span>
            <span className="text-amber-400 font-medium">{stats['待确认']}</span>
          </div>
          <div className="flex justify-between">
            <span>异常</span>
            <span className="text-red-400 font-medium">{stats['异常']}</span>
          </div>
          <div className="flex justify-between">
            <span>已复查</span>
            <span className="text-green-400 font-medium">{stats['已复查']}</span>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-slate-800">
              酒店集团 · 历史记录追溯住客订单系统
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-sm font-medium text-slate-800 flex items-center gap-2 justify-end">
                {user.display_name}
                <span className={`text-[11px] px-2 py-0.5 rounded-full ${roleTagClass}`}>
                  {user.role_name}
                </span>
              </div>
              <div className="text-xs text-slate-500">{user.department}</div>
            </div>
            <button
              onClick={() => { logout(); router.push('/login'); }}
              className="btn-outline text-xs px-3 py-1.5"
            >
              退出
            </button>
          </div>
        </header>
        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
