'use client';
import { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../lib/auth';
import { useOrderRefresh } from '../lib/orderRefresh';
import api from '../lib/api';
import { useEffect, useState } from 'react';

const navItems = [
  { key: 'dashboard', href: '/dashboard', label: '住客订单', icon: '📋', desc: '入口、办理、复核' },
  { key: 'appeals', href: '/appeals', label: '异常申诉', icon: '⚠️', desc: '提交、受理、驳回、再提交' },
  { key: 'batches', href: '/batches', label: '批量结果', icon: '📦', desc: '批量办理/归档审计' },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { refreshTrigger } = useOrderRefresh();
  const [stats, setStats] = useState<any>({ total: 0, '待确认': 0, '异常': 0, '已复查': 0 });

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      api.get<any, any>('/stats').then((r: any) => r && setStats(r.data)).catch(() => {});
    }
  }, [user, pathname, refreshTrigger]);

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

  const roleDuty =
    user.role === 'registrar' ? '补正' : user.role === 'auditor' ? '办理' : '归档';

  return (
    <div className="min-h-screen flex">
      <aside className="w-60 bg-slate-900 text-white flex flex-col flex-shrink-0">
        <div className="p-5 border-b border-slate-800">
          <div className="text-[11px] text-slate-400 mb-1">酒店集团追溯系统</div>
          <div className="text-base font-bold">住客订单中心</div>
          <div className="text-[11px] text-slate-500 mt-1">历史记录追溯 · 逾期拦截</div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(item.href + '/');
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`block px-3 py-2.5 rounded-lg transition ${
                  active ? 'bg-primary text-white shadow' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-base">{item.icon}</span>
                  <div>
                    <div className="text-sm font-medium">{item.label}</div>
                    <div className="text-[10px] opacity-70">{item.desc}</div>
                  </div>
                </div>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800 space-y-2 text-xs">
          <div className="text-slate-500 mb-2 font-medium">订单概览（按权限）</div>
          <div className="flex justify-between">
            <span className="text-slate-400">待确认</span>
            <span className="text-amber-400 font-medium">{stats['待确认']}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">异常</span>
            <span className="text-red-400 font-medium">{stats['异常']}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">已复查</span>
            <span className="text-green-400 font-medium">{stats['已复查']}</span>
          </div>
          <div className="pt-2 mt-2 border-t border-slate-800 flex justify-between">
            <span className="text-slate-500">合计</span>
            <span className="text-white font-medium">{stats.total}</span>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-semibold text-slate-800">
              酒店集团 · 历史记录追溯住客订单系统
            </h1>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
              端口 3002 / 8002
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-sm font-medium text-slate-800 flex items-center gap-2 justify-end">
                {user.display_name}
                <span className={`text-[11px] px-2 py-0.5 rounded-full ${roleTagClass}`}>
                  {user.role_name} · {roleDuty}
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
        <main className="flex-1 p-6 overflow-auto bg-slate-100">
          {children}
        </main>
      </div>
    </div>
  );
}
