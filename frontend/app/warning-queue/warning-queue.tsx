'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Clock,
  RefreshCw,
  SendHorizonal,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import { apiWarningQueue, apiPushOverdue } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { warningColorMap, warningTextMap, roleColorMap, formatDateTime } from '@/lib/utils';
import { WarningQueueItem, BatchProcessResult } from '@/types';

const LEVELS = [
  { key: '', label: '全部' },
  { key: '正常', label: '正常' },
  { key: '临期', label: '临期' },
  { key: '逾期', label: '逾期' },
];

export default function WarningQueuePage() {
  const router = useRouter();
  const { user, dataVersion } = useAuthStore();
  const [level, setLevel] = useState('');
  const [items, setItems] = useState<WarningQueueItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [pushResults, setPushResults] = useState<BatchProcessResult[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await apiWarningQueue({ level }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [level, dataVersion]);

  const grouped = useMemo(() => {
    const g: Record<string, WarningQueueItem[]> = { 逾期: [], 临期: [], 正常: [] };
    items.forEach((i) => g[i.warning_level].push(i));
    return g;
  }, [items]);

  const toggle = (id: number) => {
    setSelected((p) => {
      const s = new Set(p);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  const pushSelected = async () => {
    if (selected.size === 0) return;
    try {
      const r = await apiPushOverdue(Array.from(selected));
      setPushResults(r);
    } catch (e: any) {
      setPushResults([{ order_id: 0, success: false, message: e.message || '推进失败' }]);
    } finally {
      await load();
    }
  };

  const counts = useMemo(
    () => ({
      total: items.length,
      normal: grouped['正常'].length,
      soon: grouped['临期'].length,
      overdue: grouped['逾期'].length,
    }),
    [items, grouped],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AlertTriangle size={22} className="text-amber-600" />
          <div>
            <h2 className="text-xl font-bold text-gray-900">到期预警队列</h2>
            <div className="text-xs text-gray-500">
              正常 / 临期（≤2天）/ 逾期 一眼分清 · 节点超时按责任人计算
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 p-1 rounded-lg bg-gray-100">
            {LEVELS.map((l) => (
              <button
                key={l.key || 'all'}
                onClick={() => setLevel(l.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                  level === l.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <button className="btn-ghost" onClick={load}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            刷新
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        <StatCard label="队列总数" value={counts.total} icon={<Clock size={16} />} color="gray" />
        <StatCard label="正常" value={counts.normal} icon={<CheckCircle size={16} />} color="emerald" />
        <StatCard label="临期" value={counts.soon} icon={<AlertTriangle size={16} />} color="amber" />
        <StatCard label="逾期" value={counts.overdue} icon={<XCircle size={16} />} color="rose" />
      </div>

      {selected.size > 0 && (
        <div className="card p-3 flex items-center gap-3">
          <span className="text-sm">
            已选 <b>{selected.size}</b> 条逾期单据
          </span>
          <button className="btn-warning" onClick={pushSelected}>
            <SendHorizonal size={14} />
            批量推进（催办责任人）
          </button>
          <button
            className="btn-ghost"
            onClick={() => setSelected(new Set())}
          >
            清除选择
          </button>
        </div>
      )}

      {pushResults.length > 0 && (
        <div className="card p-4">
          <div className="text-sm font-semibold mb-2">批量推进结果（逐条拦截结果）</div>
          <div className="space-y-1 text-xs">
            {pushResults.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                {r.success ? (
                  <CheckCircle size={14} className="text-emerald-600" />
                ) : (
                  <XCircle size={14} className="text-rose-600" />
                )}
                <span className="font-mono w-20">{r.order_no || `#${r.order_id}`}</span>
                <span className={r.success ? 'text-emerald-700' : 'text-rose-700'}>
                  {r.success ? '已推进' : '拦截'}
                </span>
                <span className="text-gray-600 flex-1">{r.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {Object.keys(grouped).map((k) => {
        const list = grouped[k];
        if (!list.length) return null;
        return (
          <div key={k} className="card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 bg-gray-50">
              <div className="flex items-center gap-2">
                <span className={`badge ${warningColorMap[k as any]}`}>{k}</span>
                <span className="text-sm font-medium">{k}单据（{list.length}）</span>
              </div>
              <div className="text-xs text-gray-500">按到期时间排序</div>
            </div>
            <div className="table-wrap border-0 rounded-none">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-10">
                      {k === '逾期' && (
                        <input
                          type="checkbox"
                          checked={list.length > 0 && list.every((x) => selected.has(x.id))}
                          onChange={() => {
                            setSelected((prev) => {
                              const s = new Set(prev);
                              const allIn = list.every((x) => s.has(x.id));
                              if (allIn) list.forEach((x) => s.delete(x.id));
                              else list.forEach((x) => s.add(x.id));
                              return s;
                            });
                          }}
                        />
                      )}
                    </th>
                    <th>单号 / 标题</th>
                    <th>借用人 / 设备</th>
                    <th>预计时间</th>
                    <th>剩余/超期</th>
                    <th>状态</th>
                    <th>责任人</th>
                    <th>版本</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((o) => (
                    <tr key={o.id}>
                      <td>
                        {k === '逾期' && (
                          <input
                            type="checkbox"
                            checked={selected.has(o.id)}
                            onChange={() => toggle(o.id)}
                          />
                        )}
                      </td>
                      <td>
                        <Link
                          href={`/orders/${o.id}`}
                          className="font-medium text-gray-900 hover:text-brand-600 block"
                        >
                          <div className="text-xs font-mono text-gray-400">{o.order_no}</div>
                          <div className="text-sm">{o.title}</div>
                        </Link>
                      </td>
                      <td>
                        <div className="text-sm">{o.borrower_name}</div>
                        <div className="text-xs text-gray-500">{o.equipment_name}</div>
                      </td>
                      <td>
                        <div className="text-xs">起 {formatDateTime(o.expected_start)}</div>
                        <div className="text-xs">止 {formatDateTime(o.expected_end)}</div>
                      </td>
                      <td>
                        <span className={`text-sm font-medium ${warningTextMap[o.warning_level]}`}>
                          {o.days_left >= 0 ? `剩余 ${o.days_left} 天` : `超期 ${-o.days_left} 天`}
                        </span>
                      </td>
                      <td>
                        <span className="tag">{o.status}</span>
                      </td>
                      <td>
                        <div className="text-sm">{o.responsible_name}</div>
                        <div className="text-xs text-gray-500">{o.responsible_role}</div>
                      </td>
                      <td>
                        <div className="text-xs font-mono">v{o.version}</div>
                        {o.is_overdue_pushed && <span className="tag mt-1">已催办</span>}
                      </td>
                      <td>
                        <div className="flex gap-1">
                          <Link href={`/orders/${o.id}`} className="btn-primary !py-1 !px-2.5 text-xs">
                            详情办理
                          </Link>
                          {k === '逾期' && (
                            <button
                              onClick={() =>
                                apiPushOverdue([o.id]).then(() => load())
                              }
                              className="btn-warning !py-1 !px-2.5 text-xs"
                            >
                              催办
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {items.length === 0 && !loading && (
        <div className="card p-16 text-center text-gray-400">暂无预警单据</div>
      )}
    </div>
  );
}

function StatCard({
  label, value, icon, color,
}: { label: string; value: number; icon: React.ReactNode; color: string }) {
  const colors: Record<string, string> = {
    gray: 'bg-gray-50 border-gray-200 text-gray-700',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    amber: 'bg-amber-50 border-amber-200 text-amber-700',
    rose: 'bg-rose-50 border-rose-200 text-rose-700',
  };
  return (
    <div className={`card p-4 border ${colors[color]}`}>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs opacity-80">{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-bold">{value}</div>
    </div>
  );
}
