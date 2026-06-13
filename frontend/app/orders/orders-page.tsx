'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Filter,
  RefreshCw,
  CheckCircle,
  XCircle,
  AlertCircle,
  ChevronRight,
  Layers,
  Clock,
  Gauge,
} from 'lucide-react';
import {
  apiListOrders,
  apiBatchProcess,
  apiStats,
  apiWarningQueue,
} from '@/lib/api';
import { useAuthStore, roleActionMap } from '@/lib/auth';
import {
  statusColorMap,
  warningColorMap,
  warningTextMap,
  roleColorMap,
  formatDateTime,
} from '@/lib/utils';
import {
  OrderListItem,
  DashboardStats,
  WarningQueueItem,
  BatchProcessResult,
} from '@/types';

const SCOPES = [
  { key: 'all', label: '全部单据' },
  { key: 'my', label: '我相关' },
  { key: 'todo', label: '待我处理' },
];

const STATUSES = [
  '', '待接单', '已接单', '使用中', '待验收', '验收通过',
  '已退回', '已拒绝', '已取消', '已逾期',
];

const WARNINGS = [
  { key: '', label: '全部' },
  { key: '正常', label: '正常' },
  { key: '临期', label: '临期(≤2天)' },
  { key: '逾期', label: '逾期' },
];

export default function OrdersPage() {
  const router = useRouter();
  const { user, dataVersion } = useAuthStore();
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [warnings, setWarnings] = useState<WarningQueueItem[]>([]);
  const [scope, setScope] = useState<'all' | 'my' | 'todo'>('todo');
  const [status, setStatus] = useState('');
  const [warning, setWarning] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [batchAction, setBatchAction] = useState<string>('');
  const [batchResults, setBatchResults] = useState<BatchProcessResult[]>([]);
  const [loading, setLoading] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [list, s, wq] = await Promise.all([
        apiListOrders({ status, keyword, warning, scope, page_size: 100 }),
        apiStats(),
        apiWarningQueue(),
      ]);
      setOrders(list.items);
      setTotal(list.total);
      setStats(s);
      setWarnings(wq);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [scope, status, warning, dataVersion]);

  useEffect(() => {
    setSelected(new Set());
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    setSelected((prev) => {
      const next = new Set<number>();
      prev.forEach((id) => {
        const o = orders.find((x) => x.id === id);
        if (!o) return;
        if (user.role === '教务主管' || user.role === '校务负责人') {
          if (o.current_handler?.id === user.id) next.add(id);
        } else if (user.role === '招生顾问') {
          if (o.created_by?.id === user.id) next.add(id);
        }
      });
      return next;
    });
  }, [orders, user]);

  const versionMap = useMemo(() => {
    const m: Record<number, number> = {};
    orders.forEach((o) => {
      if (selected.has(o.id)) m[o.id] = o.version;
    });
    return m;
  }, [selected, orders]);

  const availableBatchActions = useMemo(() => {
    if (!user || selected.size === 0) return [];
    const map = roleActionMap[user.role] || {};
    // 教务主管/校务负责人：必须全部都是当前处理人
    if (user.role === '教务主管' || user.role === '校务负责人') {
      const allMine = Array.from(selected).every((oid) => {
        const o = orders.find((x) => x.id === oid);
        return o && o.current_handler?.id === user.id;
      });
      if (!allMine) return [];
    }
    // 招生顾问：必须全部都是自己发起的
    if (user.role === '招生顾问') {
      const allMine = Array.from(selected).every((oid) => {
        const o = orders.find((x) => x.id === oid);
        return o && o.created_by?.id === user.id;
      });
      if (!allMine) return [];
    }
    const common = new Set<string>();
    Array.from(selected).forEach((oid) => {
      const o = orders.find((x) => x.id === oid);
      if (!o) return;
      const list = map[o.status] || [];
      list.forEach((a) => common.add(a.action));
    });
    // 返回交集
    const counts: Record<string, number> = {};
    Array.from(selected).forEach((oid) => {
      const o = orders.find((x) => x.id === oid);
      if (!o) return;
      (map[o.status] || []).forEach((a) => {
        counts[a.action] = (counts[a.action] || 0) + 1;
      });
    });
    const all: { action: string; label: string }[] = [];
    Object.values(map).forEach((arr) => arr.forEach((a) => all.push(a)));
    const uniq = Array.from(new Map(all.map((a) => [a.action, a])).values());
    return uniq.filter((a) => (counts[a.action] || 0) === selected.size);
  }, [selected, orders, user]);

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });
  };

  const toggleAll = () => {
    if (selected.size === orders.length) setSelected(new Set());
    else setSelected(new Set(orders.map((o) => o.id)));
  };

  const runBatch = async (action: string) => {
    if (selected.size === 0) return;
    setBatchResults([]);
    try {
      const results = await apiBatchProcess({
        action,
        order_ids: Array.from(selected),
        version_map: versionMap,
        comment: `批量${action}`,
      });
      setBatchResults(results);
      useAuthStore.getState().bumpDataVersion();
    } catch (e: any) {
      setBatchResults([
        {
          order_id: 0,
          success: false,
          message: e.message || '批量处理失败',
        },
      ]);
    } finally {
      await loadAll();
    }
  };

  if (!user) return null;

  const selectedActionMap = roleActionMap[user.role] || {};
  const canHandle = (o: OrderListItem) => {
    if (user.role === '教务主管' || user.role === '校务负责人') {
      return o.current_handler?.id === user.id;
    }
    if (user.role === '招生顾问') {
      return o.created_by?.id === user.id;
    }
    return false;
  };
  const isTodo = (o: OrderListItem) => {
    return canHandle(o) && (selectedActionMap[o.status]?.length || 0) > 0;
  };

  return (
    <div className="space-y-6">
      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
          <StatCard label="总数" value={stats.total_count} icon={<Layers size={18} />} color="gray" />
          <StatCard label="待接单" value={stats.pending_count} icon={<Clock size={18} />} color="yellow" />
          <StatCard label="进行中" value={stats.accepted_count} icon={<Gauge size={18} />} color="blue" />
          <StatCard label="验收通过" value={stats.passed_count} icon={<CheckCircle size={18} />} color="green" />
          <StatCard label="逾期" value={stats.overdue_count} icon={<AlertCircle size={18} />} color="rose" />
          <StatCard label="临期" value={stats.soon_count} icon={<AlertCircle size={18} />} color="amber" />
          <StatCard label="正常" value={stats.normal_count} icon={<CheckCircle size={18} />} color="emerald" />
          <StatCard label="退回补正" value={stats.returned_count} icon={<XCircle size={18} />} color="orange" />
        </div>
      )}

      {/* Warning queue preview */}
      {warnings.length > 0 && (
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <AlertCircle size={18} className="text-amber-600" />
              <span className="font-semibold text-gray-900">到期预警队列（Top 5）</span>
              <span className="text-xs text-gray-500">
                按正常/临期/逾期一眼区分，点击详情办理
              </span>
            </div>
            <Link href="/warning-queue" className="text-sm text-brand-600 hover:underline flex items-center gap-1">
              查看全部 <ChevronRight size={14} />
            </Link>
          </div>
          <div className="grid md:grid-cols-5 gap-2">
            {warnings.slice(0, 5).map((w) => (
              <Link
                key={w.id}
                href={`/orders/${w.id}`}
                className="p-3 rounded-lg border border-gray-100 hover:border-brand-200 hover:bg-brand-50/30 transition"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className={`badge ${warningColorMap[w.warning_level]}`}>
                    {w.warning_level}
                  </span>
                  <span className={`text-xs ${warningTextMap[w.warning_level]}`}>
                    {w.days_left >= 0 ? `剩${w.days_left}天` : `超${-w.days_left}天`}
                  </span>
                </div>
                <div className="text-sm font-medium text-gray-900 truncate" title={w.title}>
                  {w.title}
                </div>
                <div className="text-xs text-gray-500 mt-1 truncate">
                  {w.equipment_name} · {w.responsible_name}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="card p-4 space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          {SCOPES.map((s) => (
            <button
              key={s.key}
              onClick={() => setScope(s.key as any)}
              className={`btn ${
                scope === s.key
                  ? 'bg-brand-600 text-white border-brand-600'
                  : '!bg-white !text-gray-600 !border-gray-200 hover:!bg-gray-50'
              }`}
            >
              {s.label}
            </button>
          ))}
          <div className="h-8 w-px bg-gray-200 mx-2" />
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-gray-500" />
            <select
              className="select !w-auto"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {STATUSES.map((s) => (
                <option key={s || 'all'} value={s}>
                  {s || '全部状态'}
                </option>
              ))}
            </select>
            <select
              className="select !w-auto"
              value={warning}
              onChange={(e) => setWarning(e.target.value)}
            >
              {WARNINGS.map((w) => (
                <option key={w.key || 'all'} value={w.key}>
                  预警:{w.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[240px] relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="input pl-9"
              placeholder="搜索单号/标题/借用班级/设备/借用人"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadAll()}
            />
          </div>
          <button className="btn-ghost" onClick={loadAll}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            刷新
          </button>
          <Link href="/orders/new" className="btn-primary">
            + 发起借用单
          </Link>
        </div>

        {/* Batch toolbar */}
        {selected.size > 0 && (
          <div className="p-3 rounded-lg bg-brand-50 border border-brand-100 flex flex-wrap items-center gap-3">
            <div className="text-sm text-brand-700 font-medium">
              已选择 {selected.size} 条单据
            </div>
            <div className="flex flex-wrap gap-2">
              {availableBatchActions.length > 0 ? (
                availableBatchActions.map((a) => (
                  <button
                    key={a.action}
                    onClick={() => runBatch(a.action)}
                    className="btn-primary"
                  >
                    批量{a.label}
                  </button>
                ))
              ) : (
                <span className="text-xs text-orange-700 flex items-center gap-1">
                  <AlertCircle size={14} />
                  当前所选单据状态不一致，或该角色无统一批量动作
                </span>
              )}
              <button
                onClick={() => setSelected(new Set())}
                className="btn-ghost"
              >
                取消选择
              </button>
            </div>
          </div>
        )}

        {batchResults.length > 0 && (
          <div className="p-4 rounded-lg border border-gray-200 bg-gray-50">
            <div className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              批量处理结果（逐条返回成功/失败原因）
            </div>
            <div className="space-y-1 max-h-60 overflow-y-auto">
              {batchResults.map((r, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 text-xs"
                >
                  {r.success ? (
                    <CheckCircle size={14} className="text-emerald-600" />
                  ) : (
                    <XCircle size={14} className="text-rose-600" />
                  )}
                  <span className="font-mono text-gray-600 w-20 shrink-0">
                    {r.order_no || `#${r.order_id}`}
                  </span>
                  <span className={r.success ? 'text-emerald-700' : 'text-rose-700'}>
                    {r.success ? '成功' : '失败'}
                  </span>
                  <span className="text-gray-600 flex-1">{r.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="table-wrap border-0 rounded-none">
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-10">
                  <input
                    type="checkbox"
                    checked={orders.length > 0 && selected.size === orders.length}
                    onChange={toggleAll}
                  />
                </th>
                <th>单号 / 标题</th>
                <th>借用班级 / 借用人</th>
                <th>设备</th>
                <th>预计时间</th>
                <th>状态</th>
                <th>预警</th>
                <th>发起人 / 当前处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 && (
                <tr>
                  <td colSpan={9} className="text-center py-16 text-gray-400">
                    {loading ? '加载中...' : '暂无匹配的借用单'}
                  </td>
                </tr>
              )}
              {orders.map((o) => (
                <tr key={o.id} className={isTodo(o) ? 'bg-emerald-50/50' : ''}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selected.has(o.id)}
                      disabled={!canHandle(o)}
                      onChange={() => canHandle(o) && toggleSelect(o.id)}
                      className={canHandle(o) ? '' : 'opacity-40 cursor-not-allowed'}
                    />
                  </td>
                  <td>
                    <Link
                      href={`/orders/${o.id}`}
                      className="font-medium text-gray-900 hover:text-brand-600"
                    >
                      <div className="text-xs font-mono text-gray-400">{o.order_no}</div>
                      <div className="text-sm line-clamp-2 mt-0.5">{o.title}</div>
                    </Link>
                    <div className="mt-1 flex items-center gap-1 flex-wrap">
                      {isTodo(o) && (
                        <span className="badge badge-emerald !text-[10px] !py-0 !px-1.5">待我办理</span>
                      )}
                      {!canHandle(o) && scope === 'all' && (
                        <span className="badge badge-gray !text-[10px] !py-0 !px-1.5">可见·非我处理</span>
                      )}
                      <span className="text-[11px] text-gray-400">
                        v{o.version} · 更新 {formatDateTime(o.updated_at)}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="text-sm text-gray-800">{o.borrower_name}</div>
                    <div className="text-xs text-gray-500">{o.borrower_class}</div>
                  </td>
                  <td>
                    <div className="text-sm text-gray-800">{o.equipment_name}</div>
                    <div className="text-xs text-gray-500">数量 ×{o.quantity}</div>
                  </td>
                  <td>
                    <div className="text-xs text-gray-700">起: {formatDateTime(o.expected_start)}</div>
                    <div className="text-xs text-gray-500 mt-0.5">止: {formatDateTime(o.expected_end)}</div>
                  </td>
                  <td>
                    <span className={`badge ${statusColorMap[o.status]}`}>{o.status}</span>
                  </td>
                  <td>
                    <span className={`badge ${warningColorMap[o.warning_level]}`}>
                      {o.warning_level}
                    </span>
                  </td>
                  <td>
                    <div className="text-xs">
                      <span className={`badge ${roleColorMap[o.created_by.role]}`} style={{ border: 'none' }}>
                        {o.created_by.full_name}
                      </span>
                      <span className="text-gray-400 mx-1">发起</span>
                    </div>
                    {o.current_handler && (
                      <div className="text-xs mt-1">
                        <span className={`badge ${roleColorMap[o.current_handler.role]}`} style={{ border: 'none' }}>
                          {o.current_handler.full_name}
                        </span>
                        <span className="text-gray-400 mx-1">处理中</span>
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      <Link href={`/orders/${o.id}`} className="btn-ghost !py-1 !px-2.5 text-xs">
                        详情办理
                      </Link>
                      {canHandle(o) && (selectedActionMap[o.status] || []).map((a) => (
                        <button
                          key={a.action}
                          onClick={() => router.push(`/orders/${o.id}?action=${a.action}`)}
                          className="btn-primary !py-1 !px-2.5 text-xs"
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 text-xs text-gray-500 flex items-center justify-between border-t border-gray-100">
          <div>共 {total} 条，当前展示 {orders.length} 条</div>
          <div>当前角色权限：{user.role}（{user.full_name}）</div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label, value, icon, color,
}: { label: string; value: number; icon: React.ReactNode; color: string }) {
  const colors: Record<string, string> = {
    gray: 'bg-gray-50 text-gray-700 border-gray-200',
    yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    green: 'bg-green-50 text-green-700 border-green-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    orange: 'bg-orange-50 text-orange-700 border-orange-200',
  };
  return (
    <div className={`card p-4 border ${colors[color]}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs opacity-80">{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-bold">{value}</div>
    </div>
  );
}
