import { useState, useEffect, useCallback } from 'react';
import { BarChart3, FileText, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '@/utils/api';
import {
  STATUS_MAP,
  COMPLAINT_TYPE_MAP,
  PRIORITY_MAP,
} from '@/utils/constants';

interface StatusDist {
  status: string;
  count: number;
}

interface TypeDist {
  complaint_type: string;
  count: number;
}

interface PriorityDist {
  priority: string;
  count: number;
}

interface TrendItem {
  date: string;
  count: number;
}

interface StatisticsData {
  total: number;
  pending_verify: number;
  verify_failed: number;
  verify_passed: number;
  status_distribution: StatusDist[];
  type_distribution: TypeDist[];
  priority_distribution: PriorityDist[];
  recent_trend: TrendItem[];
}

const STATUS_COLORS: Record<string, string> = {
  pending_verify: 'bg-amber-500',
  verify_failed: 'bg-red-500',
  verify_passed: 'bg-scenic-500',
};

const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-zinc-400',
  normal: 'bg-blue-500',
  high: 'bg-amber-500',
  urgent: 'bg-red-500',
};

const TYPE_COLORS = [
  'bg-scenic-500', 'bg-blue-500', 'bg-amber-500', 'bg-red-400',
  'bg-violet-500', 'bg-pink-500', 'bg-cyan-500', 'bg-orange-400',
];

function BarRow({ label, count, max, color }: { label: string; count: number; max: number; color: string }) {
  const pct = max > 0 ? (count / max) * 100 : 0;
  return (
    <div className="flex items-center gap-3 py-1.5">
      <span className="w-20 text-sm text-zinc-700 text-right flex-shrink-0 truncate">{label}</span>
      <div className="flex-1 bg-zinc-100 rounded-full h-5 overflow-hidden">
        <div
          className={`h-full rounded-full ${color} transition-all duration-500`}
          style={{ width: `${Math.max(pct, 2)}%` }}
        />
      </div>
      <span className="w-16 text-sm text-zinc-600 flex-shrink-0">
        {count}
        {max > 0 && <span className="text-zinc-400 text-xs ml-1">({((count / max) * 100).toFixed(1)}%)</span>}
      </span>
    </div>
  );
}

export default function Statistics() {
  const [data, setData] = useState<StatisticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<StatisticsData>('/statistics');
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 p-6 flex items-center justify-center">
        <p className="text-zinc-400">加载中...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-zinc-50 p-6 flex items-center justify-center">
        <p className="text-zinc-400">暂无统计数据</p>
      </div>
    );
  }

  const summaryCards = [
    { label: '投诉总数', value: data.total, icon: FileText, color: 'bg-scenic-50 text-scenic-700' },
    { label: '待核验', value: data.pending_verify, icon: Clock, color: 'bg-amber-50 text-amber-700' },
    { label: '核验失败', value: data.verify_failed, icon: AlertCircle, color: 'bg-red-50 text-red-700' },
    { label: '核验完成', value: data.verify_passed, icon: CheckCircle2, color: 'bg-green-50 text-green-700' },
  ];

  const statusMax = Math.max(...data.status_distribution.map((s) => s.count), 1);
  const typeMax = Math.max(...data.type_distribution.map((t) => t.count), 1);
  const priorityMax = Math.max(...data.priority_distribution.map((p) => p.count), 1);

  return (
    <div className="min-h-screen bg-zinc-50 p-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-zinc-900 flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-scenic-700" />
            数据统计
          </h1>
          <p className="mt-1 text-sm text-zinc-500">游客投诉数据统计概览</p>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-6">
          {summaryCards.map((card) => (
            <div key={card.label} className={`card p-5 ${card.color}`}>
              <div className="flex items-center gap-2 mb-2">
                <card.icon className="h-5 w-5" />
                <span className="text-sm font-medium">{card.label}</span>
              </div>
              <p className="text-3xl font-bold">{card.value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 mb-4">状态分布</h3>
            <div className="space-y-1">
              {data.status_distribution.map((s) => (
                <BarRow
                  key={s.status}
                  label={STATUS_MAP[s.status] || s.status}
                  count={s.count}
                  max={statusMax}
                  color={STATUS_COLORS[s.status] || 'bg-zinc-400'}
                />
              ))}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 mb-4">类型分布</h3>
            <div className="space-y-1">
              {data.type_distribution.map((t, i) => (
                <BarRow
                  key={t.complaint_type}
                  label={COMPLAINT_TYPE_MAP[t.complaint_type] || t.complaint_type}
                  count={t.count}
                  max={typeMax}
                  color={TYPE_COLORS[i % TYPE_COLORS.length]}
                />
              ))}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-zinc-800 mb-4">优先级分布</h3>
            <div className="space-y-1">
              {data.priority_distribution.map((p) => (
                <BarRow
                  key={p.priority}
                  label={PRIORITY_MAP[p.priority] || p.priority}
                  count={p.count}
                  max={priorityMax}
                  color={PRIORITY_COLORS[p.priority] || 'bg-zinc-400'}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-5 py-3 border-b border-zinc-100 bg-zinc-50/80">
            <h3 className="text-sm font-semibold text-zinc-800">近7日趋势</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-100 bg-zinc-50/80">
                  <th className="px-4 py-2.5 text-left font-medium text-zinc-600">日期</th>
                  <th className="px-4 py-2.5 text-left font-medium text-zinc-600">新增投诉数</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.recent_trend.length === 0 ? (
                  <tr><td colSpan={2} className="px-4 py-8 text-center text-zinc-400">暂无数据</td></tr>
                ) : (
                  data.recent_trend.map((t) => (
                    <tr key={t.date} className="hover:bg-zinc-50/60">
                      <td className="px-4 py-2.5 text-zinc-800">{t.date}</td>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-scenic-700">{t.count}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
