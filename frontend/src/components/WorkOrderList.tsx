import { useEffect, useState, useCallback } from 'react';
import { listWorkOrders, statusLabelMap, stageLabelMap, roleLabelMap, type WorkOrder, type ListQueryParams } from '../lib/api';

export default function WorkOrderList() {
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [keyword, setKeyword] = useState('');

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params: ListQueryParams = {};
      if (roleFilter) params.role = roleFilter;
      if (statusFilter) params.status = statusFilter;
      if (stageFilter) params.stage = stageFilter;
      if (keyword.trim()) params.keyword = keyword.trim();
      const data = await listWorkOrders(params);
      setOrders(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, stageFilter, keyword]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  function handleRowClick(id: string) {
    window.location.href = `/work-orders/${id}`;
  }

  function handleReset() {
    setRoleFilter('');
    setStatusFilter('');
    setStageFilter('');
    setKeyword('');
  }

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--color-gray-900)', marginBottom: '20px' }}>工单列表</h2>

      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="card-body" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ minWidth: '160px' }}>
            <label className="form-label">角色</label>
            <select className="form-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">全部角色</option>
              <option value="registrar">仲裁登记员</option>
              <option value="supervisor">仲裁审核主管</option>
              <option value="reviewer">B2B复核负责人</option>
            </select>
          </div>
          <div style={{ minWidth: '140px' }}>
            <label className="form-label">状态</label>
            <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">全部状态</option>
              <option value="pending_submit">待提交</option>
              <option value="returned">已退回</option>
              <option value="resubmitted">重新提交</option>
            </select>
          </div>
          <div style={{ minWidth: '140px' }}>
            <label className="form-label">阶段</label>
            <select className="form-select" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
              <option value="">全部阶段</option>
              <option value="correction">补正</option>
              <option value="processing">办理</option>
              <option value="archiving">归档</option>
            </select>
          </div>
          <div style={{ minWidth: '200px', flex: 1 }}>
            <label className="form-label">关键词搜索</label>
            <input
              className="form-input"
              type="text"
              placeholder="搜索工单号或商家名称"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <button className="btn btn-outline" onClick={handleReset}>重置</button>
        </div>
      </div>

      {error && (
        <div style={{ textAlign: 'center', padding: '20px', color: 'var(--color-danger)' }}>{error}</div>
      )}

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
            {loading ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: '40px', color: 'var(--color-gray-400)' }}>
                  加载中...
                </td>
              </tr>
            ) : orders.length === 0 ? (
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
