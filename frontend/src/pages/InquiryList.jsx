import { useState, useEffect } from 'preact/hooks'
import { api } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Link } from 'preact-router'
import BatchActions from '../components/BatchActions.jsx'

export default function InquiryList() {
  const { user } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [filters, setFilters] = useState({
    status: '',
    exception_type: '',
    keyword: '',
    page: 1,
    page_size: 10,
  })
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 10 })
  const [activeGroup, setActiveGroup] = useState('all')

  useEffect(() => {
    loadOrders()
  }, [filters])

  const loadOrders = async () => {
    setLoading(true)
    const res = await api.listInquiryOrders(filters)
    if (res.code === 0) {
      setOrders(res.data.items)
      setPagination({
        total: res.data.total,
        page: res.data.page,
        page_size: res.data.page_size,
      })
    }
    setLoading(false)
  }

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'pending_review': return 'status-pending'
      case 'correction': return 'status-correction'
      case 'handling': return 'status-handling'
      case 'review': return 'status-review'
      case 'archived': return 'status-archived'
      case 'returned': return 'status-returned'
      default: return ''
    }
  }

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(orders.map(o => o.id))
    } else {
      setSelectedIds([])
    }
  }

  const handleSelect = (id, checked) => {
    if (checked) {
      setSelectedIds([...selectedIds, id])
    } else {
      setSelectedIds(selectedIds.filter(i => i !== id))
    }
  }

  const formatDate = (dateStr) => {
    const d = new Date(dateStr)
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }

  const groups = [
    { key: 'all', label: '全部' },
    { key: 'expiring', label: '临期', color: '#faad14' },
    { key: 'overdue', label: '逾期', color: '#ff4d4f' },
    { key: 'exception', label: '异常', color: '#722ed1' },
  ]

  const filteredOrders = orders.filter(order => {
    if (activeGroup === 'all') return true
    if (activeGroup === 'expiring') return order.is_expiring
    if (activeGroup === 'overdue') return order.is_overdue
    if (activeGroup === 'exception') return order.exception_types?.length > 0
    return true
  })

  const groupCounts = {
    all: orders.length,
    expiring: orders.filter(o => o.is_expiring).length,
    overdue: orders.filter(o => o.is_overdue).length,
    exception: orders.filter(o => o.exception_types?.length > 0).length,
  }

  const totalPages = Math.ceil(pagination.total / pagination.page_size)

  const handlePageChange = (page) => {
    setFilters({ ...filters, page })
  }

  const handleFilterChange = (key, value) => {
    setFilters({ ...filters, [key]: value, page: 1 })
  }

  const refreshList = () => {
    loadOrders()
  }

  const canCreate = user?.role === 'inquiry_registrar'

  return (
    <div className="inquiry-list">
      <div className="page-header">
        <h2>询价单管理</h2>
        <div className="header-actions">
          {canCreate && (
            <button className="btn btn-primary">
              + 新建询价单
            </button>
          )}
          <button className="btn" onClick={refreshList}>
            🔄 刷新
          </button>
        </div>
      </div>

      <div className="group-tabs">
        {groups.map(g => (
          <button
            key={g.key}
            className={`group-tab ${activeGroup === g.key ? 'active' : ''}`}
            onClick={() => setActiveGroup(g.key)}
            style={activeGroup === g.key ? { borderColor: g.color, color: g.color } : {}}
          >
            {g.label}
            <span className="group-count">{groupCounts[g.key]}</span>
          </button>
        ))}
      </div>

      <div className="filter-bar">
        <div className="filter-item">
          <label>状态</label>
          <select value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)}>
            <option value="">全部状态</option>
            <option value="pending_review">待审核</option>
            <option value="correction">补正中</option>
            <option value="handling">办理中</option>
            <option value="review">复核中</option>
            <option value="archived">已归档</option>
            <option value="returned">已退回</option>
          </select>
        </div>
        <div className="filter-item">
          <label>异常类型</label>
          <select value={filters.exception_type} onChange={(e) => handleFilterChange('exception_type', e.target.value)}>
            <option value="">全部异常</option>
            <option value="missing_materials">缺材料</option>
            <option value="overdue">逾期</option>
            <option value="returned">退回</option>
            <option value="concurrent_conflict">并发冲突</option>
          </select>
        </div>
        <div className="filter-item">
          <label>关键词</label>
          <input
            type="text"
            placeholder="订单号/供应商/商品"
            value={filters.keyword}
            onInput={(e) => handleFilterChange('keyword', e.target.value)}
          />
        </div>
      </div>

      {selectedIds.length > 0 && (
        <BatchActions
          selectedIds={selectedIds}
          onComplete={refreshList}
          onClear={() => setSelectedIds([])}
          userRole={user?.role}
        />
      )}

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: '40px' }}>
                <input
                  type="checkbox"
                  checked={selectedIds.length === orders.length && orders.length > 0}
                  onChange={handleSelectAll}
                />
              </th>
              <th>询价单号</th>
              <th>供应商</th>
              <th>商品名称</th>
              <th>数量</th>
              <th>金额(元)</th>
              <th>状态</th>
              <th>当前处理角色</th>
              <th>截止时间</th>
              <th>异常</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '40px' }}>加载中...</td>
              </tr>
            ) : filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '40px', color: '#999' }}>暂无数据</td>
              </tr>
            ) : (
              filteredOrders.map(order => (
                <tr key={order.id} className={`order-row ${order.is_overdue ? 'row-overdue' : ''} ${order.is_expiring ? 'row-expiring' : ''}`}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(order.id)}
                      onChange={(e) => handleSelect(order.id, e.target.checked)}
                    />
                  </td>
                  <td>
                    <Link href={`/inquiry-orders/${order.id}`} className="order-no-link">
                      {order.order_no}
                    </Link>
                  </td>
                  <td>{order.supplier_name}</td>
                  <td>{order.product_name}</td>
                  <td>{order.quantity}</td>
                  <td style={{ fontWeight: 500 }}>{order.total_amount.toFixed(2)}</td>
                  <td>
                    <span className={`status-badge ${getStatusBadgeClass(order.status)}`}>
                      {order.status_name}
                    </span>
                  </td>
                  <td>{order.current_role_name}</td>
                  <td>
                    <div className={`deadline ${order.is_overdue ? 'overdue' : order.is_expiring ? 'expiring' : ''}`}>
                      {formatDate(order.deadline)}
                    </div>
                  </td>
                  <td>
                    {order.exception_types && order.exception_types.length > 0 ? (
                      <div className="exception-tags">
                        {order.exception_types.map((et, idx) => (
                          <span key={idx} className={`exc-tag exc-${et}`}>
                            {et === 'missing_materials' ? '缺材料' :
                             et === 'overdue' ? '逾期' :
                             et === 'returned' ? '退回' :
                             et === 'concurrent_conflict' ? '冲突' : et}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: '#ccc' }}>-</span>
                    )}
                  </td>
                  <td>
                    <Link href={`/inquiry-orders/${order.id}`} className="action-link">
                      详情
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <span>共 {pagination.total} 条</span>
        <button
          className="page-btn"
          disabled={pagination.page <= 1}
          onClick={() => handlePageChange(pagination.page - 1)}
        >
          上一页
        </button>
        <span className="page-info">第 {pagination.page} / {totalPages || 1} 页</span>
        <button
          className="page-btn"
          disabled={pagination.page >= totalPages}
          onClick={() => handlePageChange(pagination.page + 1)}
        >
          下一页
        </button>
      </div>

      <style jsx>{`
        .inquiry-list {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .page-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .page-header h2 {
          font-size: 20px;
          font-weight: 600;
        }
        .header-actions {
          display: flex;
          gap: 10px;
        }
        .btn {
          padding: 8px 16px;
          border: 1px solid #d1d5db;
          background: #fff;
          border-radius: 6px;
          font-size: 13px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .btn:hover {
          border-color: #1890ff;
          color: #1890ff;
        }
        .btn-primary {
          background: #1890ff;
          color: #fff;
          border-color: #1890ff;
        }
        .btn-primary:hover {
          background: #40a9ff;
          color: #fff;
        }

        .group-tabs {
          display: flex;
          gap: 0;
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          overflow: hidden;
        }
        .group-tab {
          flex: 1;
          padding: 12px 16px;
          background: #fff;
          border: none;
          border-bottom: 2px solid transparent;
          font-size: 14px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: all 0.2s;
        }
        .group-tab:hover {
          background: #f9fafb;
        }
        .group-tab.active {
          background: #f9fafb;
        }
        .group-count {
          background: #f3f4f6;
          padding: 2px 8px;
          border-radius: 10px;
          font-size: 12px;
        }

        .filter-bar {
          display: flex;
          gap: 16px;
          background: #fff;
          padding: 16px;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          flex-wrap: wrap;
        }
        .filter-item {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .filter-item label {
          font-size: 13px;
          color: #6b7280;
          white-space: nowrap;
        }
        .filter-item select,
        .filter-item input {
          padding: 7px 10px;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          font-size: 13px;
          min-width: 160px;
          outline: none;
        }
        .filter-item select:focus,
        .filter-item input:focus {
          border-color: #1890ff;
        }

        .table-container {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          overflow-x: auto;
        }
        .data-table {
          width: 100%;
          border-collapse: collapse;
        }
        .data-table th {
          padding: 12px 16px;
          text-align: left;
          font-size: 13px;
          font-weight: 600;
          color: #374151;
          background: #f9fafb;
          border-bottom: 1px solid #e5e7eb;
        }
        .data-table td {
          padding: 12px 16px;
          font-size: 13px;
          border-bottom: 1px solid #f3f4f6;
        }
        .order-row:hover {
          background: #f9fafb;
        }
        .row-overdue {
          background: #fff1f0;
        }
        .row-overdue:hover {
          background: #ffccc7;
        }
        .row-expiring {
          background: #fffbe6;
        }
        .row-expiring:hover {
          background: #fff1b8;
        }
        .order-no-link {
          color: #1890ff;
          font-weight: 500;
        }
        .order-no-link:hover {
          text-decoration: underline;
        }

        .status-badge {
          padding: 3px 10px;
          border-radius: 10px;
          font-size: 12px;
          font-weight: 500;
        }
        .status-pending { background: #e6f7ff; color: #1890ff; }
        .status-correction { background: #fff7e6; color: #fa8c16; }
        .status-handling { background: #f6ffed; color: #52c41a; }
        .status-review { background: #e6f4ff; color: #1677ff; }
        .status-archived { background: #f0f0f0; color: #595959; }
        .status-returned { background: #fff1f0; color: #f5222d; }

        .deadline {
          font-size: 12px;
          color: #6b7280;
        }
        .deadline.overdue {
          color: #f5222d;
          font-weight: 500;
        }
        .deadline.expiring {
          color: #fa8c16;
          font-weight: 500;
        }

        .exception-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
        }
        .exc-tag {
          padding: 2px 6px;
          border-radius: 3px;
          font-size: 11px;
        }
        .exc-missing_materials { background: #fef3c7; color: #d97706; }
        .exc-overdue { background: #fee2e2; color: #dc2626; }
        .exc-returned { background: #e0e7ff; color: #4f46e5; }
        .exc-concurrent_conflict { background: #f3e8ff; color: #7c3aed; }

        .action-link {
          color: #1890ff;
          font-size: 13px;
        }
        .action-link:hover {
          text-decoration: underline;
        }

        .pagination {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 12px;
          padding: 16px 0;
        }
        .page-btn {
          padding: 6px 14px;
          border: 1px solid #d1d5db;
          background: #fff;
          border-radius: 6px;
          font-size: 13px;
          cursor: pointer;
        }
        .page-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .page-info {
          font-size: 13px;
          color: #6b7280;
        }
      `}</style>
    </div>
  )
}
