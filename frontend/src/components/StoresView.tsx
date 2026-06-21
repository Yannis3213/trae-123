import { useEffect, useState } from 'react';
import { useAuth, authHeaders, formatTime, statusTagClass } from './utils.tsx';
import OrderDetail from './OrderDetail.tsx';

export default function StoresView() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<any>(null);
  const [activeStore, setActiveStore] = useState<string | null>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);

  const load = async () => {
    if (!user) return;
    const r = await fetch('/api/orders/summary', { headers: authHeaders(user) });
    const d = await r.json();
    setSummary(d);
  };

  useEffect(() => { load(); }, [user]);

  const viewStore = async (storeId: string) => {
    if (!user) return;
    setActiveStore(storeId);
    const r = await fetch(`/api/orders?storeId=${storeId}`, { headers: authHeaders(user) });
    const d = await r.json();
    setOrders(d);
  };

  if (!summary) return <div className="card"><div className="empty">加载中...</div></div>;

  return (
    <div>
      <h3 className="section-title">🏪 门店补货摘要</h3>
      <table>
        <thead>
          <tr><th>门店</th><th>申请单数</th><th>总箱数</th><th>操作</th></tr>
        </thead>
        <tbody>
          {summary.storeReplenishments.map((s: any) => (
            <tr key={s.store_id} style={activeStore === s.store_id ? { background: '#e6f4ff' } : {}}>
              <td>{s.store_name}</td>
              <td>{s.count}</td>
              <td>{s.total_qty}</td>
              <td><button className="btn btn-sm btn-primary" onClick={() => viewStore(s.store_id)}>查看明细</button></td>
            </tr>
          ))}
        </tbody>
      </table>

      {activeStore && (
        <>
          <h3 className="section-title">📋 该门店补货申请明细</h3>
          <table>
            <thead>
              <tr><th>单号</th><th>产品</th><th>数量</th><th>状态</th><th>登记人</th><th>创建时间</th><th>操作</th></tr>
            </thead>
            <tbody>
              {orders.map((o: any) => (
                <tr key={o.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{o.order_no}</td>
                  <td>{o.product_name}</td>
                  <td>{o.quantity} {o.unit}</td>
                  <td><span className={`tag ${statusTagClass(o.status)}`}>{o.status_label}</span></td>
                  <td>{o.creator_name}</td>
                  <td>{formatTime(o.created_at)}</td>
                  <td><button className="btn btn-sm btn-primary" onClick={() => setDetailId(o.id)}>详情</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {detailId && <OrderDetail id={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}
