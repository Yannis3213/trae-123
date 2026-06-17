import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import Layout from '../components/Layout'
import { orderApi } from '../utils/api'
import { useAuth } from '../context/AuthContext'

const statusOptions = [
  { value: '', label: '全部状态' },
  { value: 'draft', label: '草稿' },
  { value: 'pending_submit', label: '待提交' },
  { value: 'submitted', label: '已提交' },
  { value: 'in_purchase', label: '购药中' },
  { value: 'purchase_completed', label: '购药完成' },
  { value: 'in_reminder', label: '用药提醒中' },
  { value: 'reminder_completed', label: '用药提醒完成' },
  { value: 'in_followup', label: '回访登记中' },
  { value: 'followup_completed', label: '回访完成' },
  { value: 'returned', label: '已退回' },
  { value: 'reviewing', label: '复核中' },
  { value: 'archived', label: '已归档' },
]

const stageOptions = [
  { value: '', label: '全部阶段' },
  { value: 'registration', label: '登记阶段' },
  { value: 'purchase', label: '购药阶段' },
  { value: 'reminder', label: '用药提醒阶段' },
  { value: 'followup', label: '回访登记阶段' },
  { value: 'review', label: '复核阶段' },
  { value: 'archived', label: '已归档' },
]

const warningOptions = [
  { value: '', label: '全部预警' },
  { value: 'normal', label: '正常' },
  { value: 'near_due', label: '临期' },
  { value: 'overdue', label: '逾期' },
]

const statusLabels = {
  draft: '草稿',
  pending_submit: '待提交',
  submitted: '已提交',
  in_purchase: '购药中',
  purchase_completed: '购药完成',
  in_reminder: '用药提醒中',
  reminder_completed: '用药提醒完成',
  in_followup: '回访登记中',
  followup_completed: '回访完成',
  returned: '已退回',
  reviewing: '复核中',
  archived: '已归档',
  overdue: '已逾期',
}

const warningLabels = {
  normal: '正常',
  near_due: '临期',
  overdue: '逾期',
}

export default function OrderListPage() {
  const { user, hasRole } = useAuth()
  const [orders, setOrders] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [warningStats, setWarningStats] = useState({ normal: 0, near_due: 0, overdue: 0, total: 0 })
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [batchResult, setBatchResult] = useState(null)

  const [filters, setFilters] = useState({
    status: '',
    stage: '',
    member_name: '',
    warning_level: '',
  })

  const [activeTab, setActiveTab] = useState('all')

  const loadOrders = async () => {
    setLoading(true)
    try {
      const params = {
        page,
        page_size: pageSize,
        ...filters,
      }
      if (activeTab === 'my') {
        params.my_queue = true
      }
      const data = await orderApi.getList(params)
      setOrders(data.items)
      setTotal(data.total)
      setTotalPages(data.total_pages)
    } catch (err) {
      console.error('加载订单失败:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadWarningStats = async () => {
    try {
      const data = await orderApi.getWarningStats()
      setWarningStats(data)
    } catch (err) {
      console.error('加载预警统计失败:', err)
    }
  }

  useEffect(() => {
    loadOrders()
    loadWarningStats()
  }, [page, filters, activeTab])

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
  }

  const handleViewDetail = (id) => {
    route(`/orders/${id}`)
  }

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(orders.map((o) => o.id))
    } else {
      setSelectedIds([])
    }
  }

  const handleSelect = (id, checked) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id])
    } else {
      setSelectedIds((prev) => prev.filter((i) => i !== id))
    }
  }

  const handleBatchSubmit = async () => {
    if (selectedIds.length === 0) return
    if (!confirm(`确认提交选中的 ${selectedIds.length} 条单据吗？`)) return

    try {
      const result = await orderApi.batchOperation({
        order_ids: selectedIds,
        action: 'submit',
        remark: '批量提交',
      })
      setBatchResult(result)
      setSelectedIds([])
      loadOrders()
      loadWarningStats()
      setTimeout(() => setBatchResult(null), 3000)
    } catch (err) {
      alert(err.response?.data?.error || '批量操作失败')
    }
  }

  const handleBatchReturn = async () => {
    if (selectedIds.length === 0) return
    const reason = prompt('请输入退回原因：')
    if (!reason) return

    try {
      const result = await orderApi.batchOperation({
        order_ids: selectedIds,
        action: 'return',
        remark: reason,
      })
      setBatchResult(result)
      setSelectedIds([])
      loadOrders()
      setTimeout(() => setBatchResult(null), 3000)
    } catch (err) {
      alert(err.response?.data?.error || '批量操作失败')
    }
  }

  const canCreate = hasRole('registration_clerk')
  const canBatchSubmit = hasRole('registration_clerk')
  const canBatchReturn = hasRole(['audit_supervisor', 'review_manager'])

  const [formData, setFormData] = useState({
    member_id: '',
    member_name: '',
    member_phone: '',
    store_id: 'store_001',
    store_name: '北方大药房总店',
    diagnosis: '',
    medications: '',
    due_date: '',
  })

  const handleCreateOrder = async (e) => {
    e.preventDefault()
    try {
      await orderApi.create(formData)
      setShowCreateModal(false)
      setFormData({
        member_id: '',
        member_name: '',
        member_phone: '',
        store_id: 'store_001',
        store_name: '北方大药房总店',
        diagnosis: '',
        medications: '',
        due_date: '',
      })
      loadOrders()
      loadWarningStats()
    } catch (err) {
      alert(err.response?.data?.error || '创建失败')
    }
  }

  return (
    <Layout>
      <div className="page-header">
        <h2>会员用药单列表</h2>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            + 新建用药单
          </button>
        )}
      </div>

      <div className="stats-bar">
        <div className="stat-card total">
          <div className="label">待处理总数</div>
          <div className="value">{warningStats.total}</div>
        </div>
        <div className="stat-card normal">
          <div className="label">正常</div>
          <div className="value">{warningStats.normal}</div>
        </div>
        <div className="stat-card near-due">
          <div className="label">临期（3天内）</div>
          <div className="value">{warningStats.near_due}</div>
        </div>
        <div className="stat-card overdue">
          <div className="label">逾期</div>
          <div className="value">{warningStats.overdue}</div>
        </div>
      </div>

      <div className="nav-tabs">
        <div
          className={`nav-tab ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => { setActiveTab('all'); setPage(1) }}
        >
          全部单据
        </div>
        <div
          className={`nav-tab ${activeTab === 'my' ? 'active' : ''}`}
          onClick={() => { setActiveTab('my'); setPage(1) }}
        >
          我的队列
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-item">
          <label>状态</label>
          <select
            value={filters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="filter-item">
          <label>阶段</label>
          <select
            value={filters.stage}
            onChange={(e) => handleFilterChange('stage', e.target.value)}
          >
            {stageOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="filter-item">
          <label>预警级别</label>
          <select
            value={filters.warning_level}
            onChange={(e) => handleFilterChange('warning_level', e.target.value)}
          >
            {warningOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="filter-item">
          <label>会员姓名</label>
          <input
            type="text"
            value={filters.member_name}
            onChange={(e) => handleFilterChange('member_name', e.target.value)}
            placeholder="输入会员姓名搜索"
          />
        </div>

        <button
          className="btn btn-default"
          onClick={() => {
            setFilters({ status: '', stage: '', member_name: '', warning_level: '' })
            setPage(1)
          }}
        >
          重置筛选
        </button>
      </div>

      {batchResult && (
        <div className="success-message" style={{ marginBottom: '16px' }}>
          批量操作完成：成功 {batchResult.success_count} 条，失败 {batchResult.failed_count} 条
          {batchResult.failed_orders?.length > 0 && (
            <div style={{ marginTop: '8px' }}>
              失败明细：
              {batchResult.failed_orders.map((f) => (
                <div key={f.order_id}>
                  {f.order_no}: {f.reason}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="table-container">
        <div className="table-toolbar">
          <div className="selected-count">
            已选择 <span>{selectedIds.length}</span> 项
            {selectedIds.length > 0 && (
              <>
                {canBatchSubmit && (
                  <button className="btn btn-primary btn-sm" style={{ marginLeft: '12px' }} onClick={handleBatchSubmit}>
                    批量提交
                  </button>
                )}
                {canBatchReturn && (
                  <button className="btn btn-warning btn-sm" style={{ marginLeft: '8px' }} onClick={handleBatchReturn}>
                    批量退回
                  </button>
                )}
              </>
            )}
          </div>
          <div>共 {total} 条记录</div>
        </div>

        <table>
          <thead>
            <tr>
              <th style={{ width: '40px' }}>
                <input
                  type="checkbox"
                  checked={selectedIds.length === orders.length && orders.length > 0}
                  onChange={handleSelectAll}
                />
              </th>
              <th>单据编号</th>
              <th>会员信息</th>
              <th>门店</th>
              <th>诊断</th>
              <th>状态</th>
              <th>预警</th>
              <th>到期日</th>
              <th>创建人</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="10" className="loading">加载中...</td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan="10" className="empty-state">
                  <div className="empty-state-icon">📋</div>
                  暂无数据
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr
                  key={order.id}
                  className={selectedIds.includes(order.id) ? 'selected' : ''}
                  onClick={() => handleViewDetail(order.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(order.id)}
                      onChange={(e) => handleSelect(order.id, e.target.checked)}
                    />
                  </td>
                  <td>{order.order_no}</td>
                  <td>
                    <div>{order.member_name}</div>
                    <div style={{ fontSize: '12px', color: '#999' }}>{order.member_phone}</div>
                  </td>
                  <td>{order.store_name}</td>
                  <td style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {order.diagnosis}
                  </td>
                  <td>
                    <span className={`status-tag status-${order.status}`}>
                      {statusLabels[order.status] || order.status}
                    </span>
                    {order.status === 'returned' && <span className="exception-badge">异常</span>}
                  </td>
                  <td>
                    <span className={`warning-tag warning-${order.warning_level}`}>
                      {warningLabels[order.warning_level] || order.warning_level}
                    </span>
                  </td>
                  <td>{order.due_date}</td>
                  <td>{order.created_by_name}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button
                      className="btn btn-default btn-sm"
                      onClick={() => handleViewDetail(order.id)}
                    >
                      详情
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {totalPages > 1 && (
          <div className="pagination">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
              上一页
            </button>
            <span className="page-info">
              第 {page} / {totalPages} 页
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
            >
              下一页
            </button>
          </div>
        )}
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>新建会员用药单</h3>
              <button className="modal-close" onClick={() => setShowCreateModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateOrder}>
              <div className="modal-body">
                <div className="form-group">
                  <label>会员编号</label>
                  <input
                    type="text"
                    value={formData.member_id}
                    onChange={(e) => setFormData({ ...formData, member_id: e.target.value })}
                    placeholder="请输入会员编号"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>会员姓名</label>
                  <input
                    type="text"
                    value={formData.member_name}
                    onChange={(e) => setFormData({ ...formData, member_name: e.target.value })}
                    placeholder="请输入会员姓名"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>联系电话</label>
                  <input
                    type="tel"
                    value={formData.member_phone}
                    onChange={(e) => setFormData({ ...formData, member_phone: e.target.value })}
                    placeholder="请输入联系电话"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>诊断</label>
                  <input
                    type="text"
                    value={formData.diagnosis}
                    onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })}
                    placeholder="请输入诊断"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>用药信息</label>
                  <textarea
                    value={formData.medications}
                    onChange={(e) => setFormData({ ...formData, medications: e.target.value })}
                    placeholder="请输入用药信息"
                    rows={3}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>到期日期</label>
                  <input
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-default" onClick={() => setShowCreateModal(false)}>
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  创建
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  )
}
