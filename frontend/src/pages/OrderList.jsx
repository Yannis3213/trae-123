import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { orderApi } from '../api';
import dayjs from 'dayjs';
import Toast from '../components/Toast';
import OrderCreateModal from '../components/OrderCreateModal';
import BatchStatusModal from '../components/BatchStatusModal';

function OrderList() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    loadOrders();
  }, [page, pageSize, statusFilter, typeFilter, keyword]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const result = await orderApi.getList({
        status: statusFilter,
        record_type: typeFilter,
        keyword,
        page,
        pageSize,
      });
      setOrders(result.data.list);
      setTotal(result.data.total);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(orders.map(o => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id, e) => {
    if (e.target.checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter(i => i !== id));
    }
  };

  const handleCreateSuccess = () => {
    setShowCreateModal(false);
    loadOrders();
    showToast('订单创建成功', 'success');
  };

  const handleBatchSuccess = () => {
    setShowBatchModal(false);
    setSelectedIds([]);
    loadOrders();
    showToast('批量操作成功', 'success');
  };

  const getStatusClass = (status) => {
    switch (status) {
      case '待签收': return 'status-pending';
      case '异常回传': return 'status-exception';
      case '签收完成': return 'status-completed';
      default: return '';
    }
  };

  const getTypeClass = (type) => {
    switch (type) {
      case '正常': return 'type-normal';
      case '缺材料': return 'type-missing';
      case '逾期': return 'type-overdue';
      case '退回补正': return 'type-returned';
      case '状态冲突': return 'type-conflict';
      default: return '';
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  const currentUser = JSON.parse(localStorage.getItem('crossBorderUser') || '{}');
  const userRole = currentUser.role || '';

  const canGoCorrection = (order) => {
    return order.correction_available && userRole === '运营专员';
  };

  const handleGoCorrection = (order) => {
    if (order.correction_appeal_id) {
      navigate(`/appeals/${order.correction_appeal_id}`);
    } else {
      navigate(`/orders/${order.id}`);
    }
  };

  return (
    <div>
      <h2 className="page-title">跨境订单列表</h2>

      <div className="card">
        <div className="filter-bar">
          <div className="form-group">
            <label className="form-label">订单状态</label>
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="all">全部状态</option>
              <option value="待签收">待签收</option>
              <option value="异常回传">异常回传</option>
              <option value="签收完成">签收完成</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">记录类型</label>
            <select
              className="form-select"
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            >
              <option value="all">全部类型</option>
              <option value="正常">正常</option>
              <option value="缺材料">缺材料</option>
              <option value="逾期">逾期</option>
              <option value="退回补正">退回补正</option>
              <option value="状态冲突">状态冲突</option>
            </select>
          </div>
          <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
            <label className="form-label">搜索</label>
            <input
              type="text"
              className="form-input"
              placeholder="搜索订单号/商品名/运单号"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
            />
          </div>
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            + 新增订单
          </button>
        </div>

        {selectedIds.length > 0 && (
          <div className="alert alert-info" style={{ marginBottom: '16px' }}>
            已选择 <strong>{selectedIds.length}</strong> 条订单
            <button
              className="btn btn-sm btn-warning"
              style={{ marginLeft: '12px' }}
              onClick={() => setShowBatchModal(true)}
            >
              批量状态变更
            </button>
            <button
              className="btn btn-sm btn-default"
              style={{ marginLeft: '8px' }}
              onClick={() => setSelectedIds([])}
            >
              取消选择
            </button>
          </div>
        )}

        <table>
          <thead>
            <tr>
              <th className="checkbox-cell">
                <input
                  type="checkbox"
                  onChange={handleSelectAll}
                  checked={selectedIds.length === orders.length && orders.length > 0}
                />
              </th>
              <th>订单号</th>
              <th>商品名称</th>
              <th>目的国</th>
              <th>订单状态</th>
              <th>记录类型</th>
              <th>当前阶段</th>
              <th>责任人</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {orders.map(order => (
              <tr key={order.id}>
                <td className="checkbox-cell">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(order.id)}
                    onChange={(e) => handleSelect(order.id, e)}
                  />
                </td>
                <td style={{ fontFamily: 'monospace', fontSize: '13px' }}>
                  {order.order_no}
                </td>
                <td>{order.product_name}</td>
                <td>{order.destination_country}</td>
                <td>
                  <span className={`status-tag ${getStatusClass(order.status)}`}>
                    {order.status}
                  </span>
                </td>
                <td title={order.record_type}>
                  <span className={`status-tag ${getTypeClass(order.record_type)}`}>
                    {order.record_type_summary || order.record_type}
                  </span>
                </td>
                <td style={{ fontSize: '13px', color: '#4b5563' }}>
                  {order.current_stage}
                </td>
                <td style={{ fontSize: '13px', color: '#6b7280' }}>
                  {order.responsible_person}
                </td>
                <td style={{ fontSize: '13px', color: '#6b7280' }}>
                  {dayjs(order.created_at).format('YYYY-MM-DD HH:mm')}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => navigate(`/orders/${order.id}`)}
                    >
                      详情
                    </button>
                    {canGoCorrection(order) && (
                      <button
                        className="btn btn-sm btn-warning"
                        onClick={() => handleGoCorrection(order)}
                        title={order.correction_reject_reason || '补正入口'}
                      >
                        🔄 补正
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr><td colSpan={10} className="empty-state">暂无数据</td></tr>
            )}
          </tbody>
        </table>

        <div className="pagination">
          <div className="pagination-info">
            共 {total} 条，第 {page} / {totalPages || 1} 页
          </div>
          <div className="pagination-btns">
            <button
              className="pagination-btn"
              onClick={() => setPage(page - 1)}
              disabled={page <= 1}
            >
              &lt;
            </button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum;
              if (totalPages <= 5) {
                pageNum = i + 1;
              } else if (page <= 3) {
                pageNum = i + 1;
              } else if (page >= totalPages - 2) {
                pageNum = totalPages - 4 + i;
              } else {
                pageNum = page - 2 + i;
              }
              return (
                <button
                  key={pageNum}
                  className={`pagination-btn ${pageNum === page ? 'active' : ''}`}
                  onClick={() => setPage(pageNum)}
                >
                  {pageNum}
                </button>
              );
            })}
            <button
              className="pagination-btn"
              onClick={() => setPage(page + 1)}
              disabled={page >= totalPages}
            >
              &gt;
            </button>
          </div>
        </div>
      </div>

      {showCreateModal && (
        <OrderCreateModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={handleCreateSuccess}
        />
      )}

      {showBatchModal && (
        <BatchStatusModal
          selectedIds={selectedIds}
          onClose={() => setShowBatchModal(false)}
          onSuccess={handleBatchSuccess}
        />
      )}

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}

export default OrderList;
