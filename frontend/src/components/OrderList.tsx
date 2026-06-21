import { useEffect, useState } from 'react';
import type { User } from './utils.tsx';
import { useAuth, authHeaders, statusTagClass, urgencyTagClass, formatTime } from './utils.tsx';
import OrderDetail from './OrderDetail.tsx';
import OrderForm from './OrderForm.tsx';

export interface Order {
  id: string;
  order_no: string;
  store_id: string;
  store_name: string;
  store_code: string;
  product_name: string;
  product_code: string;
  quantity: number;
  unit: string;
  urgency: string;
  urgency_label: string;
  status: string;
  status_label: string;
  current_handler: string | null;
  handler_name: string | null;
  handler_role_label: string | null;
  creator_name: string;
  version: number;
  created_at: string;
  updated_at: string;
}

interface Props {
  initialStatus?: string;
  showToolbar?: boolean;
}

export default function OrderList({ initialStatus, showToolbar = true }: Props) {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [stores, setStores] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState<any>({ status: initialStatus || '', keyword: '', storeId: '', urgency: '', handler: '' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [batchAction, setBatchAction] = useState<string>('');
  const [batchTarget, setBatchTarget] = useState<string>('');
  const [batchResult, setBatchResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    const qs = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, String(v)); });
    const [oR, sR, uR, cR] = await Promise.all([
      fetch(`/api/orders?${qs.toString()}`, { headers: authHeaders(user) }),
      fetch('/api/stores', { headers: authHeaders(user) }),
      fetch('/api/users', { headers: authHeaders(user) }),
      fetch('/api/status-config', { headers: authHeaders(user) }),
    ]);
    const [o, s, u, c] = await Promise.all([oR.json(), sR.json(), uR.json(), cR.json()]);
    setOrders(o);
    setStores(s);
    setUsers(u);
    setStatuses(c.statuses);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, [user, filters]);

  const canCreate = user?.role === 'registrar';
  const canBatchAssign = user?.role === 'reviewer';
  const canBatchApprove = user?.role === 'supervisor';
  const canBatchArchive = user?.role === 'reviewer';
  const canBatchRevisit = user?.role === 'reviewer';
  const canBatchTransfer = user?.role === 'supervisor';

  const toggle = (id: string) => {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id); else n.add(id);
    setSelected(n);
    setBatchResult(null);
  };

  const toggleAll = () => {
    if (selected.size === orders.length) setSelected(new Set());
    else setSelected(new Set(orders.map((o) => o.id)));
    setBatchResult(null);
  };

  const runBatch = async () => {
    if (!user || selected.size === 0 || !batchAction) return;
    const payload: any = {};
    if (batchAction === 'assign' && batchTarget) payload.handler_id = batchTarget;
    if (batchAction === 'transfer' && batchTarget) payload.target_handler_id = batchTarget;
    const r = await fetch('/api/orders/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(user) },
      body: JSON.stringify({ ids: Array.from(selected), action: batchAction, payload }),
    });
    const data = await r.json();
    setBatchResult(data);
    await loadData();
    setSelected(new Set());
  };

  return (
    <div>
      {showToolbar && (
        <div className="filter-bar">
          <span className="label">状态</span>
          <select className="select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">全部</option>
            {Object.entries(statuses).map(([k, v]) => (<option key={k} value={k}>{v}</option>))}
          </select>
          <span className="label">紧急度</span>
          <select className="select" value={filters.urgency} onChange={(e) => setFilters({ ...filters, urgency: e.target.value })}>
            <option value="">全部</option>
            <option value="high">紧急</option>
            <option value="normal">正常</option>
            <option value="low">普通</option>
          </select>
          <span className="label">门店</span>
          <select className="select" value={filters.storeId} onChange={(e) => setFilters({ ...filters, storeId: e.target.value })}>
            <option value="">全部</option>
            {stores.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
          </select>
          <span className="label">处理人</span>
          <select className="select" value={filters.handler} onChange={(e) => setFilters({ ...filters, handler: e.target.value })}>
            <option value="">全部</option>
            {users.map((u) => (<option key={u.id} value={u.id}>{u.name} ({u.roleLabel})</option>))}
          </select>
          <input className="input" placeholder="单号/产品名称/编码搜索" value={filters.keyword} onChange={(e) => setFilters({ ...filters, keyword: e.target.value })} />
          <button className="btn" onClick={() => setFilters({ status: '', keyword: '', storeId: '', urgency: '', handler: '' })}>重置</button>
        </div>
      )}

      {showToolbar && (
        <div className="toolbar">
          <div className="toolbar-left">
            {canCreate && <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ 新建补货申请</button>}
            <span style={{ color: '#8c8c8c', fontSize: 13 }}>共 {orders.length} 条</span>
          </div>
          <div className="toolbar-right">
            {selected.size > 0 && (
              <>
                <span className="batch-info">已选 {selected.size} 条</span>
                {canBatchAssign && (
                  <>
                    <select className="select" value={batchAction === 'assign' ? batchTarget : ''} onChange={(e) => { setBatchAction('assign'); setBatchTarget(e.target.value); }}>
                      <option value="">分派给...</option>
                      {users.filter((u) => u.role === 'supervisor').map((u) => (<option key={u.id} value={u.id}>{u.name}</option>))}
                    </select>
                  </>
                )}
                {canBatchApprove && <button className="btn btn-primary btn-sm" onClick={() => { setBatchAction('approve'); runBatch(); }}>批量审核通过</button>}
                {canBatchTransfer && (
                  <>
                    <select className="select" value={batchAction === 'transfer' ? batchTarget : ''} onChange={(e) => { setBatchAction('transfer'); setBatchTarget(e.target.value); }}>
                      <option value="">转办给...</option>
                      {users.filter((u) => u.role === 'supervisor').map((u) => (<option key={u.id} value={u.id}>{u.name}</option>))}
                    </select>
                    <button className="btn btn-sm" onClick={() => runBatch()}>确认转办</button>
                  </>
                )}
                {canBatchRevisit && <button className="btn btn-sm" onClick={() => { setBatchAction('revisit'); runBatch(); }}>批量回访</button>}
                {canBatchArchive && <button className="btn btn-sm" onClick={() => { setBatchAction('archive'); runBatch(); }}>批量归档</button>}
              </>
            )}
          </div>
        </div>
      )}

      {batchResult && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
            批量执行结果：成功 <span style={{ color: '#389e0d' }}>{batchResult.success}</span> 条，失败 <span style={{ color: '#cf1322' }}>{batchResult.failed}</span> 条
          </div>
          {batchResult.failed > 0 && (
            <div className="batch-fail">
              <h4>❌ 失败明细（可逐条定位原因）</h4>
              <ul>
                {batchResult.results.filter((r: any) => !r.success).map((r: any) => (
                  <li key={r.id}>申请 <strong>{r.id}</strong>：{r.error}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              {showToolbar && <th style={{ width: 40 }}><input type="checkbox" checked={orders.length > 0 && selected.size === orders.length} onChange={toggleAll} /></th>}
              <th>单号</th>
              <th>门店</th>
              <th>产品</th>
              <th>数量</th>
              <th>紧急度</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>版本</th>
              <th>登记人</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={12}><div className="empty">加载中...</div></td></tr>}
            {!loading && orders.length === 0 && <tr><td colSpan={12}><div className="empty">暂无数据（可能当前角色无权限查看更多）</div></td></tr>}
            {orders.map((o) => (
              <tr key={o.id}>
                {showToolbar && <td><input type="checkbox" checked={selected.has(o.id)} onChange={() => toggle(o.id)} /></td>}
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{o.order_no}</td>
                <td>{o.store_name}</td>
                <td>{o.product_name}<br /><span style={{ color: '#8c8c8c', fontSize: 11 }}>{o.product_code}</span></td>
                <td>{o.quantity} {o.unit}</td>
                <td><span className={`tag ${urgencyTagClass(o.urgency)}`}>{o.urgency_label}</span></td>
                <td><span className={`tag ${statusTagClass(o.status)}`}>{o.status_label}</span></td>
                <td>{o.handler_name ? (<>{o.handler_name}<br /><span style={{ color: '#8c8c8c', fontSize: 11 }}>{o.handler_role_label}</span></>) : <span style={{ color: '#bfbfbf' }}>未分派</span>}</td>
                <td>v{o.version}</td>
                <td>{o.creator_name}</td>
                <td>{formatTime(o.created_at)}</td>
                <td>
                  <button className="btn btn-sm btn-primary" onClick={() => setDetailId(o.id)}>详情</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detailId && (
        <OrderDetail id={detailId} onClose={() => { setDetailId(null); loadData(); }} />
      )}

      {showCreate && (
        <OrderForm onClose={() => { setShowCreate(false); loadData(); }} />
      )}
    </div>
  );
}
