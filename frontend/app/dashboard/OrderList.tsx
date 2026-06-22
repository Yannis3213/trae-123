'use client';
import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth';
import { useOrderRefresh } from '../../lib/orderRefresh';
import api, { GuestOrder } from '../../lib/api';

const STATUS_OPTIONS = [
  { key: '', label: '全部' },
  { key: '待确认', label: '待确认' },
  { key: '异常', label: '异常' },
  { key: '已复查', label: '已复查' },
];

const HANDLER_OPTIONS: Record<string, { key: string; label: string }[]> = {
  registrar: [
    { key: '', label: '全部处理人' },
    { key: '住客登记员', label: '住客登记员（我）' },
  ],
  auditor: [
    { key: '', label: '全部处理人' },
    { key: '住客审核主管', label: '住客审核主管（我）' },
    { key: '住客登记员', label: '住客登记员' },
  ],
  reviewer: [
    { key: '', label: '全部处理人' },
    { key: '酒店集团复核负责人', label: '酒店集团复核负责人（我）' },
    { key: '住客审核主管', label: '住客审核主管' },
    { key: '住客登记员', label: '住客登记员' },
  ],
};

function statusBadge(s: string) {
  if (s === '待确认') return <span className="badge badge-pending">待确认</span>;
  if (s === '异常') return <span className="badge badge-abnormal">异常</span>;
  if (s === '已复查') return <span className="badge badge-reviewed">已复查</span>;
  return <span className="badge bg-slate-100 text-slate-700">{s}</span>;
}

export default function OrderList() {
  const { user } = useAuth();
  const { refreshTrigger, triggerRefresh } = useOrderRefresh();
  const [orders, setOrders] = useState<GuestOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [keyword, setKeyword] = useState('');
  const [handler, setHandler] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchMsg, setBatchMsg] = useState('');

  const loadOrders = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (keyword) params.append('keyword', keyword);
    if (handler) params.append('handler', handler);
    api
      .get<any, any>(`/orders?${params.toString()}`)
      .then((r: any) => {
        if (r) {
          setOrders(r.data || []);
          setSelectedIds([]);
        }
      })
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (user) loadOrders();
  }, [user, status, handler, refreshTrigger]);

  const handlerOptions = useMemo(() => HANDLER_OPTIONS[user?.role || 'registrar'] || [], [user]);

  const canBatchApprove = user?.role === 'auditor';
  const canBatchArchive = user?.role === 'reviewer';

  const myHandlerName = user?.role === 'registrar' ? '住客登记员' :
    user?.role === 'auditor' ? '住客审核主管' :
    user?.role === 'reviewer' ? '酒店集团复核负责人' : '';

  const getTodoType = (o: GuestOrder): { label: string; className: string } => {
    if (o.status === '已复查') return { label: '已归档', className: 'bg-slate-100 text-slate-600' };
    if (o.current_handler === '住客登记员') return { label: '登记员待办', className: 'bg-blue-100 text-blue-700' };
    if (o.current_handler === '住客审核主管') return { label: '主管待办', className: 'bg-purple-100 text-purple-700' };
    if (o.current_handler === '酒店集团复核负责人') return { label: '复核待办', className: 'bg-amber-100 text-amber-700' };
    return { label: '无处理人', className: 'bg-slate-100 text-slate-500' };
  };

  const isMyTodo = (o: GuestOrder) => o.current_handler === myHandlerName && o.status !== '已复查';

  const canBatchOrder = (o: GuestOrder) => {
    if (canBatchApprove) {
      return o.status === '待确认' && o.current_handler === '住客审核主管';
    }
    if (canBatchArchive) {
      return o.status === '待确认' && o.current_handler === '酒店集团复核负责人';
    }
    return false;
  };

  const batchableOrders = orders.filter(canBatchOrder);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    if (selectedIds.length === batchableOrders.length && batchableOrders.length > 0) setSelectedIds([]);
    else setSelectedIds(batchableOrders.map((o) => o.id));
  };

  const doBatch = async (action: string) => {
    if (selectedIds.length === 0) return;
    if (!confirm(`确认对 ${selectedIds.length} 条订单执行【${action === 'approve' ? '批量办理提交' : '批量归档'}】？`)) return;
    try {
      const r: any = await api.post('/orders/batch', { order_ids: selectedIds, action });
      setBatchMsg(`批量操作完成：成功 ${r.data.success} / 失败 ${r.data.fail}`);
      triggerRefresh();
      setTimeout(() => setBatchMsg(''), 4000);
    } catch (e: any) {
      alert(e.message || '批量操作失败');
    }
  };

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">住客订单列表</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              按住客登记员（补正）→ 住客审核主管（办理）→ 酒店集团复核负责人（归档）推进
            </p>
          </div>
          {user?.role === 'registrar' && (
            <Link href="/orders/new" className="btn-primary text-xs">
              + 发起住客订单
            </Link>
          )}
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
            <div>
              <label className="label">状态筛选</label>
              <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">当前处理人</label>
              <select className="input" value={handler} onChange={(e) => setHandler(e.target.value)}>
                {handlerOptions.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2 flex items-end gap-2">
              <div className="flex-1">
                <label className="label">关键字搜索</label>
                <input
                  type="text"
                  className="input"
                  placeholder="订单号 / 客人姓名 / 房号"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadOrders()}
                />
              </div>
              <button onClick={loadOrders} className="btn-outline">搜索</button>
              <button
                onClick={() => { setStatus(''); setKeyword(''); setHandler(''); setTimeout(loadOrders, 50); }}
                className="btn-outline"
              >
                重置
              </button>
            </div>
          </div>

          {(canBatchApprove || canBatchArchive) && (
            <div className="mb-3 flex items-center gap-3 text-sm bg-slate-50 px-3 py-2 rounded-md border border-slate-200">
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={selectedIds.length > 0 && selectedIds.length === batchableOrders.length && batchableOrders.length > 0}
                  onChange={toggleAll}
                  disabled={batchableOrders.length === 0}
                />
                已选 {selectedIds.length} / 可批量 {batchableOrders.length}（共 {orders.length}）
              </label>
              <span className="text-slate-300">|</span>
              {canBatchApprove && (
                <button
                  disabled={selectedIds.length === 0}
                  onClick={() => doBatch('approve')}
                  className="btn-success text-xs px-3 py-1.5"
                >
                  批量办理提交复核
                </button>
              )}
              {canBatchArchive && (
                <button
                  disabled={selectedIds.length === 0}
                  onClick={() => doBatch('archive')}
                  className="btn-primary text-xs px-3 py-1.5"
                >
                  批量归档
                </button>
              )}
              {batchMsg && <span className="ml-auto text-green-700 text-xs">{batchMsg}</span>}
            </div>
          )}

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {(canBatchApprove || canBatchArchive) && <th className="w-10"></th>}
                  <th>订单号</th>
                  <th>客人信息</th>
                  <th>房间</th>
                  <th>计划/实际日期</th>
                  <th>金额</th>
                  <th>流程进度</th>
                  <th>状态</th>
                  <th>待办类型</th>
                  <th>处理人</th>
                  <th>版本</th>
                  <th>异常说明</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={13} className="text-center text-slate-400 py-8">
                      加载中...
                    </td>
                  </tr>
                )}
                {!loading && orders.length === 0 && (
                  <tr>
                    <td colSpan={13} className="text-center text-slate-400 py-8">
                      暂无订单数据
                    </td>
                  </tr>
                )}
                {!loading && orders.map((o) => {
                  const todo = getTodoType(o);
                  const myTodo = isMyTodo(o);
                  return (
                  <tr key={o.id} className={myTodo ? 'bg-green-50/60' : ''}>
                    {(canBatchApprove || canBatchArchive) && (
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(o.id)}
                          onChange={() => toggleSelect(o.id)}
                          disabled={!canBatchOrder(o)}
                          className={!canBatchOrder(o) ? 'opacity-40 cursor-not-allowed' : ''}
                        />
                      </td>
                    )}
                    <td className="font-mono text-xs text-primary">{o.order_no}</td>
                    <td>
                      <div className="text-sm font-medium">{o.guest_name}</div>
                      <div className="text-xs text-slate-500">{o.phone || '-'}</div>
                    </td>
                    <td>
                      <div className="text-sm">{o.room_no || '-'}</div>
                      <div className="text-xs text-slate-500">{o.room_type || '-'}</div>
                    </td>
                    <td>
                      <div className="text-xs">
                        <div>入住: {o.check_in_date ? new Date(o.check_in_date).toLocaleDateString() : (o.planned_check_in ? new Date(o.planned_check_in).toLocaleDateString() + '(计划)' : '-')}</div>
                        <div className="mt-0.5">
                          退房: {o.check_out_date
                            ? new Date(o.check_out_date).toLocaleDateString()
                            : (o.planned_check_out ? new Date(o.planned_check_out).toLocaleDateString() + '(计划)' : '-')}
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="text-sm">¥{o.total_amount.toFixed(0)}</div>
                      <div className="text-xs text-slate-500">已付 ¥{o.paid_amount.toFixed(0)}</div>
                    </td>
                    <td>
                      <div className="flex gap-1">
                        <span className={`badge text-[10px] ${o.booking_confirmed ? 'badge-step-done' : 'badge-step-todo'}`}>预订</span>
                        <span className={`badge text-[10px] ${o.check_in_registered ? 'badge-step-done' : 'badge-step-todo'}`}>入住</span>
                        <span className={`badge text-[10px] ${o.check_out_settled ? 'badge-step-done' : 'badge-step-todo'}`}>退房</span>
                      </div>
                    </td>
                    <td>{statusBadge(o.status)}</td>
                    <td>
                      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${todo.className} ${myTodo ? 'ring-2 ring-green-400 ring-offset-1' : ''}`}>
                        {myTodo ? '👉 ' : ''}{todo.label}
                      </span>
                    </td>
                    <td className="text-xs">
                      {o.current_handler || <span className="text-slate-400">已归档</span>}
                    </td>
                    <td className="text-xs font-mono text-slate-600">v{o.version}</td>
                    <td className="text-xs max-w-[180px] truncate" title={o.abnormal_reason || ''}>
                      {o.abnormal_reason ? (
                        <span className="text-red-600">{o.abnormal_reason}</span>
                      ) : (
                        <span className="text-slate-400">无</span>
                      )}
                    </td>
                    <td>
                      <Link href={`/orders/${o.id}`} className="text-primary hover:underline text-xs">
                        {myTodo ? '👉 去办理' : '查看/办理'}
                      </Link>
                    </td>
                  </tr>
                );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
