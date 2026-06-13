'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import HeaderLayout from '@/components/HeaderLayout';
import { useAuth } from '@/lib/auth';
import { getDeviationOrder, batchProcessOrders, getBatchResult } from '@/lib/api';
import Link from 'next/link';

export default function BatchPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState({
    warning_material_complete: true,
    review_completed: true,
    review_note: '',
  });
  const [remark, setRemark] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [batchResult, setBatchResult] = useState<any>(null);

  const idsParam = searchParams.get('ids');
  const orderIds = idsParam ? idsParam.split(',').map(Number) : [];

  useEffect(() => {
    if (user && orderIds.length > 0) {
      loadOrders();
    }
  }, [user, idsParam]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const orderPromises = orderIds.map((id) => getDeviationOrder(id));
      const orderData = await Promise.all(orderPromises);
      setOrders(orderData);
    } catch (e: any) {
      alert(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const handleBatchSubmit = async (action: string) => {
    if (!user) return;
    if (orders.length === 0) {
      alert('没有可处理的单据');
      return;
    }

    setSubmitting(true);
    try {
      const result = await batchProcessOrders({
        order_ids: orders
          .filter((o) => o.status === '已转办')
          .map((o) => o.id),
        action,
        remark,
        warning_material_complete: formData.warning_material_complete,
        review_completed: formData.review_completed,
        review_note: formData.review_note,
      });
      setBatchResult(result);
    } catch (e: any) {
      alert(e.message || '批量处理失败');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case '待分派': return 'status-pending';
      case '已转办': return 'status-processing';
      case '已回访': return 'status-review';
      case '已完结': return 'status-completed';
      default: return 'status-pending';
    }
  };

  if (!user) return null;

  if (batchResult) {
    return (
      <HeaderLayout>
        <div className="card">
          <div className="card-title">批量处理结果</div>
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 14, marginBottom: 8 }}>
              批次号: <strong>{batchResult.batch_id}</strong>
            </div>
            <div style={{ display: 'flex', gap: 24, fontSize: 14 }}>
              <span>总数: {batchResult.total}</span>
              <span style={{ color: '#52c41a' }}>成功: {batchResult.success_count}</span>
              <span style={{ color: '#f5222d' }}>失败: {batchResult.fail_count}</span>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>单号</th>
                <th>客户名称</th>
                <th>状态</th>
                <th>处理结果</th>
                <th>原因</th>
              </tr>
            </thead>
            <tbody>
              {batchResult.results.map((item: any) => (
                <tr key={item.order_id}>
                  <td>
                    <Link href={`/deviation-orders/${item.order_id}`} className="link-button">
                      {item.order_no}
                    </Link>
                  </td>
                  <td>
                    {orders.find((o) => o.id === item.order_id)?.customer_name || '-'}
                  </td>
                  <td>
                    {orders.find((o) => o.id === item.order_id)?.status ? (
                      <span className={`status-tag ${getStatusClass(orders.find((o) => o.id === item.order_id)?.status)}`}>
                        {orders.find((o) => o.id === item.order_id)?.status}
                      </span>
                    ) : '-'}
                  </td>
                  <td>
                    <span className={item.success ? 'batch-result-success' : 'batch-result-fail'}>
                      {item.success ? '成功' : '失败'}
                    </span>
                  </td>
                  <td>{item.reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: 20, display: 'flex', gap: 10 }}>
            <button
              className="btn btn-primary"
              onClick={() => {
                setBatchResult(null);
                router.push('/deviation-orders');
              }}
            >
              返回列表
            </button>
            <button
              className="btn btn-default"
              onClick={() => {
                setBatchResult(null);
              }}
            >
              继续处理
            </button>
          </div>
        </div>
      </HeaderLayout>
    );
  }

  return (
    <HeaderLayout>
      <div>
        <div className="card">
          <div className="card-title">批量处理</div>
          <p style={{ fontSize: 14, color: '#666', marginBottom: 16 }}>
            共选择 {orderIds.length} 条偏差处理单
          </p>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 40 }}>加载中...</div>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>单号</th>
                    <th>客户名称</th>
                    <th>偏差电量</th>
                    <th>预警等级</th>
                    <th>状态</th>
                    <th>材料状态</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td>{order.order_no}</td>
                      <td>{order.customer_name}</td>
                      <td>{order.deviation_amount.toLocaleString()} 度</td>
                      <td className={order.warning_level === '高' ? 'warning-high' : order.warning_level === '中' ? 'warning-medium' : 'warning-low'}>
                        {order.warning_level}
                      </td>
                      <td>
                        <span className={`status-tag ${getStatusClass(order.status)}`}>
                          {order.status}
                        </span>
                      </td>
                      <td className={order.warning_material_complete ? 'warning-low' : 'warning-high'}>
                        {order.warning_material_complete ? '已齐全' : '不完整'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {user.role === '交易专员' && (
                <div style={{ marginTop: 24, borderTop: '1px solid #e8e8e8', paddingTop: 20 }}>
                  <div className="section-title">批量处理设置</div>

                  <div className="form-item">
                    <label className="form-label">
                      <input
                        type="checkbox"
                        checked={formData.warning_material_complete}
                        onChange={(e) => setFormData({ ...formData, warning_material_complete: e.target.checked })}
                      />
                      {' '}偏差预警材料完整
                    </label>
                  </div>

                  <div className="form-item">
                    <label className="form-label">
                      <input
                        type="checkbox"
                        checked={formData.review_completed}
                        onChange={(e) => setFormData({ ...formData, review_completed: e.target.checked })}
                      />
                      {' '}完成用电复盘
                    </label>
                  </div>

                  <div className="form-item">
                    <label className="form-label">复盘说明</label>
                    <textarea
                      className="form-textarea"
                      value={formData.review_note}
                      onChange={(e) => setFormData({ ...formData, review_note: e.target.value })}
                      placeholder="批量复盘说明"
                    />
                  </div>

                  <div className="form-item">
                    <label className="form-label">处理备注</label>
                    <textarea
                      className="form-textarea"
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      placeholder="批量处理备注"
                    />
                  </div>

                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      className="btn btn-default"
                      onClick={() => router.back()}
                      disabled={submitting}
                    >
                      取消
                    </button>
                    <button
                      className="btn btn-warning"
                      onClick={() => handleBatchSubmit('return')}
                      disabled={submitting || orders.filter((o) => o.status === '已转办').length === 0}
                    >
                      批量退回
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={() => handleBatchSubmit('submit_review')}
                      disabled={submitting || orders.filter((o) => o.status === '已转办').length === 0}
                    >
                      {submitting ? '提交中...' : '批量提交复盘'}
                    </button>
                  </div>

                  <p style={{ fontSize: 12, color: '#999', marginTop: 12 }}>
                    提示：仅「已转办」状态且由您处理的单据可以批量操作
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </HeaderLayout>
  );
}
