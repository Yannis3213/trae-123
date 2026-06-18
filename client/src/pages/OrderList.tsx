import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { orderApi, batchApi } from '../services/api';
import { useAuthStore } from '../store/auth';
import type { DeviationOrder } from '../types';
import { STATUS_COLORS, RECORD_TYPE_COLORS, WARNING_LEVEL_COLORS, ROLE_NAMES } from '../types';

const OrderList: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const [orders, setOrders] = useState<DeviationOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [filters, setFilters] = useState({
    status: '',
    record_type: '',
    warning_level: '',
    keyword: '',
  });

  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState<'accept' | 'approve' | 'feedback'>('accept');
  const [batchForm, setBatchForm] = useState({
    processing_opinion: '',
    audit_remark: '',
  });
  const [batchErrors, setBatchErrors] = useState<Record<string, string>>({});
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchResult, setBatchResult] = useState<{
    batch_id: number;
    batch_no: string;
    total_count: number;
    success_count: number;
    fail_count: number;
  } | null>(null);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        ...filters,
      };
      const response = await orderApi.getList(params);
      setOrders(response.data.list);
      setTotal(response.data.total);
    } catch (error) {
      console.error('获取订单列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [page, filters]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
    setSelectedIds([]);
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(orders.map((order) => order.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id]);
    } else {
      setSelectedIds((prev) => prev.filter((item) => item !== id));
    }
  };

  const validateStatusTransition = (orders: DeviationOrder[], action: string): boolean => {
    for (const order of orders) {
      if (action === 'accept' && order.status !== '待接单') {
        alert(`订单 ${order.order_no} 状态不是"待接单"，无法接单`);
        return false;
      }
      if (action === 'approve' && order.status !== '已接单') {
        alert(`订单 ${order.order_no} 状态不是"已接单"，无法验收通过`);
        return false;
      }
    }
    return true;
  };

  const openBatchModal = (action: 'accept' | 'approve' | 'feedback') => {
    const selectedOrders = orders.filter((order) => selectedIds.includes(order.id));
    
    if (selectedIds.length === 0) {
      alert('请先选择要操作的订单');
      return;
    }

    if (action !== 'feedback' && !validateStatusTransition(selectedOrders, action)) {
      return;
    }

    setBatchAction(action);
    setBatchForm({ processing_opinion: '', audit_remark: '' });
    setBatchErrors({});
    setBatchResult(null);
    setShowBatchModal(true);
  };

  const validateBatchForm = (): boolean => {
    const errors: Record<string, string> = {};
    
    if (batchAction === 'feedback' && !batchForm.processing_opinion.trim()) {
      errors.processing_opinion = '请输入处理意见';
    }
    
    setBatchErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleBatchSubmit = async () => {
    if (!validateBatchForm()) {
      return;
    }

    setBatchLoading(true);
    try {
      const data = {
        order_ids: selectedIds,
        action: batchAction,
        ...(batchForm.processing_opinion && { processing_opinion: batchForm.processing_opinion }),
        ...(batchForm.audit_remark && { audit_remark: batchForm.audit_remark }),
      };
      const response = await batchApi.process(data);
      setBatchResult(response.data);
      setSelectedIds([]);
      fetchOrders();
    } catch (error: any) {
      alert(error.response?.data?.detail || '批量操作失败');
    } finally {
      setBatchLoading(false);
    }
  };

  const closeBatchModal = () => {
    setShowBatchModal(false);
    setBatchResult(null);
  };

  const totalPages = Math.ceil(total / pageSize);

  const canAccept = user?.role === 'trading_specialist' || user?.role === 'risk_manager';
  const canApprove = user?.role === 'risk_manager';

  const renderTag = (text: string, colors: Record<string, string>) => (
    <span className="tag" style={{ background: colors[text] || '#d9d9d9', color: '#fff' }}>
      {text}
    </span>
  );

  return (
    <div className="container">
      <div className="page-header">
        <h1>偏差处理单列表</h1>
      </div>

      <div className="card">
        <div className="filter-bar">
          <select
            value={filters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
          >
            <option value="">全部状态</option>
            <option value="待接单">待接单</option>
            <option value="已接单">已接单</option>
            <option value="验收通过">验收通过</option>
          </select>

          <select
            value={filters.record_type}
            onChange={(e) => handleFilterChange('record_type', e.target.value)}
          >
            <option value="">全部记录类型</option>
            <option value="正常">正常</option>
            <option value="缺材料">缺材料</option>
            <option value="逾期">逾期</option>
            <option value="退回补正">退回补正</option>
            <option value="状态冲突">状态冲突</option>
          </select>

          <select
            value={filters.warning_level}
            onChange={(e) => handleFilterChange('warning_level', e.target.value)}
          >
            <option value="">全部预警等级</option>
            <option value="高">高</option>
            <option value="中">中</option>
            <option value="低">低</option>
          </select>

          <input
            type="text"
            placeholder="关键词搜索（订单号、标题、客户）"
            value={filters.keyword}
            onChange={(e) => handleFilterChange('keyword', e.target.value)}
            style={{ minWidth: '200px' }}
          />

          <button
            className="btn btn-default"
            onClick={() => {
              setFilters({ status: '', record_type: '', warning_level: '', keyword: '' });
              setPage(1);
              setSelectedIds([]);
            }}
          >
            重置
          </button>
        </div>

        {selectedIds.length > 0 && (
          <div className="batch-actions">
            <span className="selected-count">已选择 {selectedIds.length} 项</span>
            {canAccept && (
              <button className="btn btn-primary" onClick={() => openBatchModal('accept')}>
                批量接单
              </button>
            )}
            {canApprove && (
              <button className="btn btn-success" onClick={() => openBatchModal('approve')}>
                批量验收通过
              </button>
            )}
            <button className="btn btn-warning" onClick={() => openBatchModal('feedback')}>
              批量反馈
            </button>
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th className="checkbox-cell">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === orders.length && orders.length > 0}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                    />
                  </th>
                  <th>订单号</th>
                  <th>标题</th>
                  <th>客户</th>
                  <th>偏差金额</th>
                  <th>记录类型</th>
                  <th>状态</th>
                  <th>预警等级</th>
                  <th>责任人</th>
                  <th>截止时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="checkbox-cell">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(order.id)}
                        onChange={(e) => handleSelect(order.id, e.target.checked)}
                      />
                    </td>
                    <td>{order.order_no}</td>
                    <td>{order.title}</td>
                    <td>{order.customer_name}</td>
                    <td>¥{order.deviation_amount.toLocaleString()}</td>
                    <td>{renderTag(order.record_type, RECORD_TYPE_COLORS)}</td>
                    <td>{renderTag(order.status, STATUS_COLORS)}</td>
                    <td>{renderTag(order.warning_level, WARNING_LEVEL_COLORS)}</td>
                    <td>{order.responsible_name}</td>
                    <td>{order.due_date}</td>
                    <td>
                      <button
                        className="btn btn-primary"
                        style={{ padding: '4px 12px', fontSize: '12px' }}
                        onClick={() => navigate(`/orders/${order.id}`)}
                      >
                        查看
                      </button>
                    </td>
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '40px' }}>
                      暂无数据
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="pagination">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  上一页
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    className={p === page ? 'active' : ''}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                ))}
                <button
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {showBatchModal && (
        <div className="modal-overlay" onClick={closeBatchModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {batchAction === 'accept' && '批量接单'}
                {batchAction === 'approve' && '批量验收通过'}
                {batchAction === 'feedback' && '批量反馈'}
              </h3>
              <button className="close-btn" onClick={closeBatchModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              {batchResult ? (
                <div>
                  <div className="alert alert-info">
                    <p>操作完成</p>
                    <p>批次号：{batchResult.batch_no}</p>
                    <p>总数：{batchResult.total_count}</p>
                    <p>成功：{batchResult.success_count}</p>
                    <p>失败：{batchResult.fail_count}</p>
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={() => navigate(`/batch/${batchResult.batch_id}`)}
                  >
                    查看批次详情
                  </button>
                </div>
              ) : (
                <>
                  <p style={{ marginBottom: '16px', color: '#666' }}>
                    已选择 {selectedIds.length} 个订单
                  </p>
                  {batchAction === 'feedback' && (
                    <div className="form-group">
                      <label>处理意见 <span style={{ color: '#ff4d4f' }}>*</span></label>
                      <textarea
                        rows={4}
                        value={batchForm.processing_opinion}
                        onChange={(e) => setBatchForm((prev) => ({ ...prev, processing_opinion: e.target.value }))}
                        placeholder="请输入处理意见"
                      />
                      {batchErrors.processing_opinion && (
                        <div className="error-text">{batchErrors.processing_opinion}</div>
                      )}
                    </div>
                  )}
                  {batchAction === 'approve' && (
                    <div className="form-group">
                      <label>审核备注</label>
                      <textarea
                        rows={4}
                        value={batchForm.audit_remark}
                        onChange={(e) => setBatchForm((prev) => ({ ...prev, audit_remark: e.target.value }))}
                        placeholder="请输入审核备注（可选）"
                      />
                    </div>
                  )}
                </>
              )}
            </div>
            {!batchResult && (
              <div className="modal-footer">
                <button className="btn btn-default" onClick={closeBatchModal}>
                  取消
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleBatchSubmit}
                  disabled={batchLoading}
                >
                  {batchLoading ? '提交中...' : '提交'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderList;
