'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText,
  Clock,
  AlertTriangle,
  CheckCircle2,
  FileEdit,
  CheckSquare,
  BookCheck,
  Wrench,
  ArrowUpRight,
  BarChart3,
  Calendar,
  TrendingUp,
} from 'lucide-react';
import StatCard from '@/components/StatCard';
import StatusBadge from '@/components/StatusBadge';
import WarningBadge from '@/components/WarningBadge';
import { useRole } from '@/lib/role-context';
import { fetchDocs, fetchStats } from '@/lib/api';
import type {
  BudgetAdjustment,
  StatsResponse,
  RoleEnum,
  WarningStatus,
} from '@/lib/types';
import {
  formatMoney,
  formatDateShort,
  getWarningStatus,
  cn,
} from '@/lib/utils';

const pendingMap: Record<RoleEnum, { status: string; label: string }[]> = {
  budget_adjuster: [
    { status: 'submitted_pending_adjust', label: '待预算调整' },
  ],
  dept_confirmer: [
    { status: 'adjusted_pending_dept', label: '待部门确认' },
  ],
  registrar: [
    { status: 'dept_confirmed_pending_register', label: '待登记' },
  ],
  admin: [
    { status: 'submitted_pending_adjust', label: '待预算调整' },
    { status: 'adjusted_pending_dept', label: '待部门确认' },
    { status: 'dept_confirmed_pending_register', label: '待登记' },
    { status: 'registered_pending_approve', label: '待审批生效' },
  ],
};

export default function DashboardPage() {
  const router = useRouter();
  const { currentRole } = useRole();
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [recent, setRecent] = useState<BudgetAdjustment[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [s, d] = await Promise.all([
        fetchStats().catch(() => null),
        fetchDocs({ page: 1, page_size: 5 }).catch(() => null),
      ]);
      if (s) setStats(s);
      if (d) setRecent(d.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const total = stats
    ? Object.values(stats.by_status).reduce((a, b) => a + b, 0)
    : 0;
  const pendingMe =
    stats && pendingMap[currentRole]
      ? pendingMap[currentRole].reduce(
          (acc, p) => acc + (stats.by_status[p.status] || 0),
          0
        )
      : 0;
  const expiringSoon = stats?.by_warning?.expiring_soon || 0;
  const overdue = stats?.by_warning?.overdue || 0;
  const rejected = stats?.by_status?.rejected || 0;
  const adjustPending = stats?.by_status?.submitted_pending_adjust || 0;
  const deptPending = stats?.by_status?.adjusted_pending_dept || 0;
  const registerPending = stats?.by_status?.dept_confirmed_pending_register || 0;

  const shortcuts = [
    {
      icon: FileEdit,
      label: '预算调整',
      count: adjustPending,
      href: '/dashboard/docs?status=submitted_pending_adjust',
      color: 'blue' as const,
      gradient: 'from-blue-500 to-indigo-600',
      role: ['budget_adjuster', 'admin'] as RoleEnum[],
      hint: '待我调整',
    },
    {
      icon: CheckSquare,
      label: '部门确认',
      count: deptPending,
      href: '/dashboard/docs?status=adjusted_pending_dept',
      color: 'indigo' as const,
      gradient: 'from-indigo-500 to-purple-600',
      role: ['dept_confirmer', 'admin'] as RoleEnum[],
      hint: '待我确认',
    },
    {
      icon: BookCheck,
      label: '登记处理',
      count: registerPending,
      href: '/dashboard/docs?status=dept_confirmed_pending_register',
      color: 'purple' as const,
      gradient: 'from-purple-500 to-violet-600',
      role: ['registrar', 'admin'] as RoleEnum[],
      hint: '待我登记',
    },
    {
      icon: Wrench,
      label: '补正处理',
      count: rejected,
      href: '/dashboard/docs?status=rejected',
      color: 'orange' as const,
      gradient: 'from-orange-500 to-amber-600',
      role: [
        'budget_adjuster',
        'dept_confirmer',
        'registrar',
        'admin',
      ] as RoleEnum[],
      hint: '被退回',
    },
  ].filter((s) => s.role.includes(currentRole));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="总单据数"
          value={loading ? '—' : total}
          icon={FileText}
          color="blue"
          hint="历史全部预算调整单"
          onClick={() => router.push('/dashboard/docs')}
        />
        <StatCard
          title="待我处理"
          value={loading ? '—' : pendingMe}
          icon={Clock}
          color="orange"
          hint="当前角色待办数"
          onClick={() => {
            const p = pendingMap[currentRole];
            if (p && p[0]) router.push(`/dashboard/docs?status=${p[0].status}`);
          }}
        />
        <StatCard
          title="临期单据"
          value={loading ? '—' : expiringSoon}
          icon={AlertTriangle}
          color="orange"
          hint="距到期 3 天内"
          onClick={() => router.push('/dashboard/docs?warning=expiring_soon')}
        />
        <StatCard
          title="逾期单据"
          value={loading ? '—' : overdue}
          icon={AlertTriangle}
          color="red"
          hint="已超期未完成"
          onClick={() => router.push('/dashboard/docs?warning=overdue')}
        />
      </div>

      {shortcuts.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary-600" />
              快捷入口
            </h2>
          </div>
          <div
            className={cn(
              'grid gap-4',
              shortcuts.length === 1
                ? 'grid-cols-1 sm:grid-cols-1'
                : shortcuts.length === 2
                ? 'grid-cols-1 sm:grid-cols-2'
                : shortcuts.length === 3
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
            )}
          >
            {shortcuts.map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className="group relative overflow-hidden bg-white rounded-xl border border-gray-100 p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all"
              >
                <div
                  className={`absolute -right-8 -top-8 w-28 h-28 rounded-full bg-gradient-to-br ${s.gradient} opacity-10 group-hover:opacity-20 transition-opacity`}
                />
                <div className="flex items-start justify-between">
                  <div
                    className={`p-3 rounded-xl bg-gradient-to-br ${s.gradient} text-white shadow-sm`}
                  >
                    <s.icon className="h-6 w-6" />
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold text-gray-900 tabular-nums">
                      {loading ? '—' : s.count}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{s.hint}</p>
                  </div>
                </div>
                <div className="mt-5 flex items-center justify-between">
                  <p className="font-semibold text-gray-800">{s.label}</p>
                  <ArrowUpRight className="h-4 w-4 text-gray-400 group-hover:text-primary-600 transition-colors" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary-600" />
              最近单据
            </h2>
            <Link
              href="/dashboard/docs"
              className="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1"
            >
              查看全部
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-gray-50">
            {loading && recent.length === 0 && (
              <div className="py-12 text-center text-gray-400 text-sm">
                加载中...
              </div>
            )}
            {!loading && recent.length === 0 && (
              <div className="py-12 text-center text-gray-400 text-sm">
                暂无单据数据
              </div>
            )}
            {recent.map((r) => {
              const warning = getWarningStatus(r.due_date) as WarningStatus;
              return (
                <Link
                  key={r.id}
                  href={`/dashboard/docs/${r.id}`}
                  className="block px-5 py-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs text-primary-600 bg-primary-50 px-1.5 py-0.5 rounded">
                          {r.doc_no}
                        </span>
                        <p className="font-medium text-gray-900 truncate">
                          {r.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 mt-2 flex-wrap text-xs text-gray-500">
                        <span>{r.department}</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          调整 {formatMoney(r.adjusted_amount)}
                        </span>
                        <span>·</span>
                        <span>{formatDateShort(r.created_at)}</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                      <StatusBadge status={r.status} size="sm" />
                      <WarningBadge warning={warning} size="sm" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary-600" />
              状态分布
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">本月处理：{stats?.monthly_processed ?? 0}</p>
          </div>
          <div className="p-5 space-y-3">
            {stats ? (
              Object.entries(stats.by_status)
                .filter(([, v]) => v > 0)
                .map(([k, v]) => {
                  const pct = total > 0 ? Math.round((v / total) * 100) : 0;
                  return (
                    <div key={k}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <StatusBadge status={k} size="sm" />
                        <span className="font-medium text-gray-700 tabular-nums">
                          {v} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-primary-500 to-blue-600 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
            ) : (
              <div className="py-8 text-center text-gray-400 text-sm">
                {loading ? '加载中...' : '暂无统计数据'}
              </div>
            )}

            {stats && Object.keys(stats.by_department).length > 0 && (
              <div className="pt-4 mt-4 border-t border-gray-100">
                <h3 className="text-xs font-semibold text-gray-600 mb-3">
                  部门分布
                </h3>
                <div className="space-y-2">
                  {Object.entries(stats.by_department)
                    .filter(([, v]) => v > 0)
                    .slice(0, 5)
                    .map(([dept, v]) => (
                      <div
                        key={dept}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="text-gray-600">{dept}</span>
                        <span className="text-gray-800 font-medium tabular-nums">
                          {v}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
