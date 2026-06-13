'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, RefreshCw } from 'lucide-react';
import { apiStats, apiListOrders } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { statusColorMap, warningColorMap, roleColorMap, formatDateTime } from '@/lib/utils';
import { DashboardStats, OrderListItem } from '@/types';

export default function StatsPage() {
  const { user } = useAuthStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recent, setRecent] = useState<OrderListItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [s, list] = await Promise.all([
        apiStats(),
        apiListOrders({ page_size: 20 }),
      ]);
      setStats(s);
      setRecent(list.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!stats) return <div className="card p-16 text-center">加载中...</div>;

  const rows = [
    { label: '待接单', key: 'pending_count', href: '/orders?status=待接单', color: 'yellow' },
    { label: '进行中(已接单+使用中)', key: 'accepted_count', href: '/orders?scope=my', color: 'blue' },
    { label: '验收通过', key: 'passed_count', href: '/orders?status=验收通过', color: 'green' },
    { label: '退回补正', key: 'returned_count', href: '/orders?status=已退回', color: 'orange' },
  ];
  const wrows = [
    { label: '正常', key: 'normal_count', color: 'emerald' },
    { label: '临期(≤2天)', key: 'soon_count', color: 'amber' },
    { label: '逾期', key: 'overdue_count', color: 'rose' },
  ];
  const maxW = Math.max(1, stats.normal_count, stats.soon_count, stats.overdue_count);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BarChart3 size={22} className="text-brand-600" />
          <div>
            <h2 className="text-xl font-bold text-gray-900">流转统计</h2>
            <div className="text-xs text-gray-500">
              当前角色：{user?.full_name}（{user?.role}）· 数据基于角色权限可见范围
            </div>
          </div>
        </div>
        <button className="btn-ghost" onClick={load}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          刷新
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-6">
          <div className="text-sm font-semibold mb-4 text-gray-900">单据总量</div>
          <div className="flex items-end gap-6 mb-6">
            <div>
              <div className="text-xs text-gray-500">借用单总数</div>
              <div className="text-5xl font-bold text-gray-900">{stats.total_count}</div>
            </div>
          </div>
          <div className="space-y-3">
            {rows.map((r) => {
              const value = (stats as any)[r.key] as number;
              const pct = stats.total_count ? Math.round((value / stats.total_count) * 100) : 0;
              const color: Record<string, string> = {
                yellow: 'bg-yellow-400', blue: 'bg-blue-500', green: 'bg-emerald-500', orange: 'bg-orange-400',
              };
              return (
                <Link key={r.key} href={r.href} className="block group">
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-gray-700 group-hover:text-brand-600">{r.label}</span>
                    <span className="font-semibold text-gray-900">{value} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div className={`h-full ${color[r.color]}`} style={{ width: `${pct}%` }} />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="card p-6">
          <div className="text-sm font-semibold mb-4 text-gray-900">预警分布</div>
          <div className="space-y-4">
            {wrows.map((r) => {
              const value = (stats as any)[r.key] as number;
              const pct = Math.round((value / maxW) * 100);
              const color: Record<string, string> = {
                emerald: 'bg-emerald-400', amber: 'bg-amber-400', rose: 'bg-rose-500',
              };
              return (
                <div key={r.key}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className={`badge ${warningColorMap[r.label === '正常' ? '正常' : r.label === '临期(≤2天)' ? '临期' : '逾期']}`}>
                      {r.label}
                    </span>
                    <span className="font-semibold">{value}</span>
                  </div>
                  <div className="h-3 rounded-full bg-gray-100 overflow-hidden">
                    <div className={`h-full ${color[r.color]}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-6 p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <b>刷新一致性：</b>列表、详情、统计、操作记录的所有数据均来自后端 SQLite，
            每次刷新都会重新从数据库查询并实时重新计算预警等级，确保各视图数据完全一致。
          </div>
        </div>
      </div>

      <div className="card p-5">
        <div className="text-sm font-semibold mb-3 text-gray-900">最近 20 条单据</div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>单号</th>
                <th>标题</th>
                <th>设备/数量</th>
                <th>状态</th>
                <th>预警</th>
                <th>发起 / 处理</th>
                <th>更新</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id}>
                  <td className="font-mono text-xs text-gray-500">{o.order_no}</td>
                  <td className="text-sm">{o.title}</td>
                  <td className="text-sm">
                    {o.equipment_name} ×{o.quantity}
                  </td>
                  <td>
                    <span className={`badge ${statusColorMap[o.status]}`}>{o.status}</span>
                  </td>
                  <td>
                    <span className={`badge ${warningColorMap[o.warning_level]}`}>
                      {o.warning_level}
                    </span>
                  </td>
                  <td className="text-xs">
                    <span className={`badge ${roleColorMap[o.created_by.role]}`} style={{ border: 'none' }}>
                      {o.created_by.full_name}
                    </span>
                    {o.current_handler && (
                      <>
                        <span className="mx-1 text-gray-300">→</span>
                        <span className={`badge ${roleColorMap[o.current_handler.role]}`} style={{ border: 'none' }}>
                          {o.current_handler.full_name}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="text-xs text-gray-500">{formatDateTime(o.updated_at)}</td>
                  <td>
                    <Link href={`/orders/${o.id}`} className="btn-ghost !py-1 !px-2.5 text-xs">
                      详情
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
