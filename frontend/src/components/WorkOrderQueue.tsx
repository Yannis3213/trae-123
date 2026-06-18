import { useEffect, useState } from 'react';
import { listWorkOrders, statusLabelMap, stageLabelMap, roleLabelMap, type WorkOrder } from '../lib/api';

export default function WorkOrderQueue() {
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadOrders();
  }, []);

  async function loadOrders() {
    try {
      setLoading(true);
      const data = await listWorkOrders();
      setOrders(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  function handleRowClick(id: string) {
    window.location.href = `/work-orders/${id}`;
  }

  if (loading) {
    return <div style={{ textAlign: 'center', padding: '60px', color: 'var(--color-gray-400)' }}>加载中...</div>;
  }

  if (error) {
    return (
      <div style={{ textAlign: 'center', padding: '60px' }}>
        <p style={{ color: 'var(--color-danger)', marginBottom: '12px' }}>{error}</p>
        <button className="btn btn-primary" onClick={loadOrders}>重新加载</button>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--color-gray-900)' }}>仲裁工单队列</h2>
        <span style={{ fontSize: '14px', color: 'var(--color-gray-500)' }}>共 {orders.length} 条</span>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>工单号</th>
              <th>商家名称</th>
              <th>争议类型</th>
              <th>状态</th>
              <th>阶段</th>
              <th>处理人</th>
              <th>金额</th>
              <th>标记</th>
              <th>更新时间</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: '40px', color: 'var(--color-gray-400)' }}>
                  暂无工单数据
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr
                  key={order.id}
                  onClick={() => handleRowClick(order.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <td style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{order.order_no}</td>
                  <td>{order.merchant_name}</td>
                  <td>{order.dispute_type}</td>
                  <td>
                    <span className={`badge badge-${order.status}`}>
                      {statusLabelMap[order.status] || order.status}
                    </span>
                  </td>
                  <td>
                    <span className={`badge badge-${order.stage}`}>
                      {stageLabelMap[order.stage] || order.stage}
                    </span>
                  </td>
                  <td>{roleLabelMap[order.current_handler_role] || order.current_handler_role}</td>
                  <td style={{ fontWeight: 600 }}>¥{order.order_amount.toLocaleString()}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {order.is_overdue && <span className="warning-icon" title="已逾期">⏰</span>}
                      {order.missing_evidence && <span className="danger-icon" title="缺少证据">⚠️</span>}
                      {order.has_diff && (
                        <span className="diff-indicator" title="存在差异">🔄 差异</span>
                      )}
                    </div>
                  </td>
                  <td style={{ fontSize: '12px', color: 'var(--color-gray-500)' }}>
                    {new Date(order.updated_at).toLocaleString('zh-CN')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
