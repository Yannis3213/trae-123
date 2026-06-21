'use client';

import { useState, useEffect } from 'react';
import StatCard from '@/components/StatCard';
import StatusBadge from '@/components/StatusBadge';
import WarningBadge from '@/components/WarningBadge';
import { fetchStats } from '@/lib/api';
import type { StatsResponse } from '@/lib/types';
import {
  FileText,
  AlertTriangle,
  BarChart3,
  PieChart,
  TrendingUp,
  Building2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export default function StatsPage() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const s = await fetchStats();
        setStats(s);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const total = stats
    ? Object.values(stats.by_status).reduce((a, b) => a + b, 0)
    : 0;
  const normal = stats?.by_warning?.normal || 0;
  const expiring = stats?.by_warning?.expiring_soon || 0;
  const overdue = stats?.by_warning?.overdue || 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-primary-600" />
          统计分析
        </h2>
        <p className="text-sm text-gray-500 mt-0.5">
          本月已处理 {stats?.monthly_processed ?? 0} 份单据
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="总单据数"
          value={loading ? '—' : total}
          icon={FileText}
          color="blue"
        />
        <StatCard
          title="正常"
          value={loading ? '—' : normal}
          icon={TrendingUp}
          color="green"
        />
        <StatCard
          title="临期"
          value={loading ? '—' : expiring}
          icon={AlertTriangle}
          color="orange"
        />
        <StatCard
          title="逾期"
          value={loading ? '—' : overdue}
          icon={AlertTriangle}
          color="red"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
            <PieChart className="h-4 w-4 text-primary-600" />
            <h3 className="font-semibold text-gray-900">按状态分布</h3>
          </div>
          <div className="p-5 space-y-4">
            {stats ? (
              Object.entries(stats.by_status).map(([k, v]) => {
                const pct = total > 0 ? Math.round((v / total) * 100) : 0;
                return (
                  <div key={k}>
                    <div className="flex items-center justify-between mb-1.5">
                      <StatusBadge status={k} size="sm" />
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-gray-700 font-medium tabular-nums">
                          {v} 份
                        </span>
                        <span className="text-gray-400">{pct}%</span>
                      </div>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-primary-500 to-blue-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-sm text-gray-400">
                {loading ? '加载中...' : '暂无数据'}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary-600" />
            <h3 className="font-semibold text-gray-900">按部门分布</h3>
          </div>
          <div className="p-5">
            {stats && Object.keys(stats.by_department).length > 0 ? (
              <div className="space-y-4">
                {Object.entries(stats.by_department).map(([dept, v]) => {
                  const pct = total > 0 ? Math.round((v / total) * 100) : 0;
                  return (
                    <div key={dept}>
                      <div className="flex items-center justify-between mb-1.5 text-sm">
                        <span className="text-gray-800 font-medium">{dept}</span>
                        <span className="text-gray-500 tabular-nums text-xs">
                          {v} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-gray-400">
                {loading ? '加载中...' : '暂无数据'}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-primary-600" />
          <h3 className="font-semibold text-gray-900">到期预警分布</h3>
        </div>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {(['normal', 'expiring_soon', 'overdue'] as const).map((w) => {
            const cnt = stats?.by_warning?.[w] || 0;
            const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
            return (
              <div
                key={w}
                className={cn(
                  'rounded-xl p-5 border',
                  w === 'normal'
                    ? 'bg-green-50/50 border-green-100'
                    : w === 'expiring_soon'
                    ? 'bg-orange-50/50 border-orange-100'
                    : 'bg-red-50/50 border-red-100'
                )}
              >
                <div className="flex items-center justify-between mb-3">
                  <WarningBadge warning={w} />
                  <span className="text-xs text-gray-500">占比 {pct}%</span>
                </div>
                <p className="text-3xl font-bold text-gray-900 tabular-nums">
                  {loading ? '—' : cnt}
                </p>
                <div className="mt-3 w-full bg-white rounded-full h-2 overflow-hidden border border-gray-100">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      w === 'normal'
                        ? 'bg-green-500'
                        : w === 'expiring_soon'
                        ? 'bg-orange-500'
                        : 'bg-red-500'
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
