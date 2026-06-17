import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import Layout from '../components/Layout'
import { orderApi } from '../utils/api'
import { useAuth } from '../context/AuthContext'

const statusOptions = [
  { value: '', label: '全部状态' },
  { value: 'pending_submit', label: '待提交' },
  { value: 'returned', label: '已退回' },
  { value: 'submitted', label: '已提交' },
  { value: 'in_purchase', label: '购药中' },
  { value: 'purchase_completed', label: '购药完成' },
  { value: 'in_reminder', label: '用药提醒中' },
  { value: 'reminder_completed', label: '用药提醒完成' },
  { value: 'in_followup', label: '回访登记中' },
  { value: 'followup_completed', label: '回访完成' },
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

const roleLabels = {
  registration_clerk: '登记阶段',
  store_clerk: '门店工作',
  pharmacist: '用药提醒',
  audit_supervisor: '全流程办理',
  review_manager: '复核归档',
  area_manager: '区域管理',
}

const welcomeTitles = {
  registration_clerk: '您负责的登记单据',
  store_clerk: '门店办理队列',
  pharmacist: '用药提醒队列',
  audit_supervisor: '全流程办理',
  review_manager: '复核归档队列',
  area_manager: '区域总览',
}

const storeOptions = [
  { value: 'store_001', label: '北方大药房总店', area_id: 'area_north', area_name: '华北区域' },
  { value: 'store_002', label: '北方大药房朝阳店', area_id: 'area_north', area_name: '华北区域' },
  { value: 'store_003', label: '南方大药房总店', area_id: 'area_south', area_name: '华南区域' },
  { value: 'store_004', label: '南方大药房天河店', area_id: 'area_south', area_name: '华南区域' },
  { value: 'store_005', label: '东方大药房浦东店', area_id: 'area_east', area_name: '华东区域' },
]

const storeRoleList = ['registration_clerk', 'store_clerk', 'pharmacist']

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
  const [activeTab, setActiveTab] = useState('my')
  const [actionLoading, setActionLoading] = useState(false)

  const [filters, setFilters] = useState({
    status: '',
    stage: '',
    member_name: '',
    warning_level: '',
  })

  const getDefaultStore = () => {
    if (user && storeRoleList.includes(user.role) && user.store_id) {
      const matched = storeOptions.find(s => s.value === user.store_id)
      return {
        store_id: user.store_id,
        store_name: matched?.label || user.store_name || '',
      }
    }
    return {
      store_id: storeOptions[0]?.value || '',
      store_name: storeOptions[0]?.label || '',
    }
  }

  const defaultStore = getDefaultStore()

  const [formData, setFormData] = useState({
    member_id: '',
    member_name: '',
    member_phone: '',
    store_id: defaultStore.store_id,
    store_name: defaultStore.store_name,
    diagnosis: '',
    medications: '',
    due_date: '',
  })

  const isStoreLocked = user && storeRoleList.includes(user.role)

  const availableStoreOptions = (() => {
    if (!user) return storeOptions
    if (storeRoleList.includes(user.role)) {
      return storeOptions.filter(s => s.value === user.store_id)
    }
    if (user.role === 'area_manager' && user.area_id) {
      return storeOptions.filter(s => s.area_id === user.area_id)
    }
    return storeOptions
  })()

  const loadWarningStats = async () => {
    try {
      const data = await orderApi.getWarningStats()
      setWarningStats(data)
    } catch (err) {
      console.error('加载预警统计失败:', err)
    }
  }

  const loadMyQueue = async () => {
    setLoading(true)
    try {
      const data = await orderApi.getMyQueue()
      setOrders(data)
      setTotal(data.length)
      setTotalPages(1)
    } catch (err) {
      console.error('加载我的队列失败:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadAllOrders = async () => {
    setLoading(true)
    try {
      const params = {
        page,
        page_size: pageSize,
      }
      Object.keys(filters).forEach(key => {
        if (filters[key]) params[key] = filters[key]
      })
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

  useEffect(() => {
    loadWarningStats()
  }, [])

  useEffect(() => {
    setSelectedIds([])
    if (activeTab === 'my') {
      loadMyQueue()
    } else {
      loadAllOrders()
    }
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
    if (!window.confirm(`确认提交选中的 ${selectedIds.length} 条单据吗？`)) return
    const remark = window.prompt('请输入提交备注：')
    if (!remark) return

    setActionLoading(true)
    try {
      const result = await orderApi.batchOperation({
        order_ids: selectedIds,
        action: 'submit',
        remark: remark,
      })
      setBatchResult(result)
      setSelectedIds([])
      loadAllOrders()
      loadWarningStats()
      setTimeout(() => setBatchResult(null), 5000)
    } catch (err) {
      alert(err.response?.data?.error || '批量操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleBatchReturn = async () => {
    if (selectedIds.length === 0) return
    const reason = window.prompt('请输入退回原因（必填）：')
    if (!reason) return

    setActionLoading(true)
    try {
      const result = await orderApi.batchOperation({
        order_ids: selectedIds,
        action: 'return',
        remark: reason,
      })
      setBatchResult(result)
      setSelectedIds([])
      if (activeTab === 'my') {
        loadMyQueue()
      } else {
        loadAllOrders()
      }
      loadWarningStats()
      setTimeout(() => setBatchResult(null), 5000)
    } catch (err) {
      alert(err.response?.data?.error || '批量操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleBatchStartPurchase = async () => {
    if (selectedIds.length === 0) return
    if (!window.confirm(`确认开始购药选中的 ${selectedIds.length} 条单据吗？`)) return
    const remark = window.prompt('请输入备注（可选）：', '开始购药办理')

    setActionLoading(true)
    try {
      const result = await orderApi.batchOperation({
        order_ids: selectedIds,
        action: 'start_purchase',
        remark: remark || '',
      })
      setBatchResult(result)
      setSelectedIds([])
      if (activeTab === 'my') {
        loadMyQueue()
      } else {
        loadAllOrders()
      }
      loadWarningStats()
      setTimeout(() => setBatchResult(null), 5000)
    } catch (err) {
      alert(err.response?.data?.error || '批量操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const handleBatchArchive = async () => {
    if (selectedIds.length === 0) return
    if (!window.confirm(`确认归档选中的 ${selectedIds.length} 条单据吗？归档后不可修改。`)) return
    const remark = window.prompt('请输入备注（可选）：', '复核完成，归档')

    setActionLoading(true)
    try {
      const result = await orderApi.batchOperation({
        order_ids: selectedIds,
        action: 'archive',
        remark: remark || '',
      })
      setBatchResult(result)
      setSelectedIds([])
      if (activeTab === 'my') {
        loadMyQueue()
      } else {
        loadAllOrders()
      }
      loadWarningStats()
      setTimeout(() => setBatchResult(null), 5000)
    } catch (err) {
      alert(err.response?.data?.error || '批量操作失败')
    } finally {
      setActionLoading(false)
    }
  }

  const canCreate = hasRole('registration_clerk')
  const canBatchSubmit = hasRole('registration_clerk')
  const canBatchReturn = hasRole(['audit_supervisor', 'review_manager'])
  const canBatchStartPurchase = hasRole(['audit_supervisor', 'store_clerk'])
  const canBatchArchive = hasRole('review_manager')

  const handleCreateOrder = async (e) => {
    e.preventDefault()
    if (!formData.member_id || !formData.member_name || !formData.diagnosis || !formData.medications || !formData.due_date) {
      alert('请填写所有必填项：会员编号、姓名、诊断、用药、到期日')
      return
    }
    setActionLoading(true)
    try {
      await orderApi.create(formData)
      setShowCreateModal(false)
      const ds = getDefaultStore()
      setFormData({
        member_id: '',
        member_name: '',
        member_phone: '',
        store_id: ds.store_id,
        store_name: ds.store_name,
        diagnosis: '',
        medications: '',
        due_date: '',
      })
      loadAllOrders()
      loadWarningStats()
      alert('创建成功！')
    } catch (err) {
      alert(err.response?.data?.error || '创建失败')
    } finally {
      setActionLoading(false)
    }
  }

  const welcomeTitle = (() => {
    if (user?.role === 'area_manager' && user?.area_name) {
      return `${user.area_name}总览`
    }
    return welcomeTitles[user?.role] || '会员用药单管理'
  })()

  return (
    <Layout>
      <div className="page-header">
        <h2>{welcomeTitle}</h2>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)} disabled={actionLoading}>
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
          <div className="label">正常（{'>'}3天）</div>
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
          📋 全部单据
        </div>
        <div
          className={`nav-tab ${activeTab === 'my' ? 'active' : ''}`}
          onClick={() => { setActiveTab('my'); setPage(1) }}
        >
          🎯 我的队列 ({roleLabels[user?.role] || '按角色'})
        </div>
      </div>

      {activeTab === 'all' && (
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
            <label>预警</label>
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
              placeholder="搜索会员姓名"
              onKeyDown={(e) => { if (e.key === 'Enter') setPage(1) }}
            />
          </div>

          <button
            className="btn btn-default"
            onClick={() => {
              setFilters({ status: '', stage: '', member_name: '', warning_level: '' })
              setPage(1)
            }}
          >
            重置
          </button>

          <button
            className="btn btn-primary"
            onClick={() => {
              if (activeTab === 'my') loadMyQueue()
              else loadAllOrders()
              loadWarningStats()
            }}
          >
            🔄 刷新
          </button>
        </div>
      )}

      {batchResult && (
        <div style={{
          background: batchResult.failed_count === 0 ? '#f6ffed' : '#fff7e6',
          border: `1px solid ${batchResult.failed_count === 0 ? '#b7eb8f' : '#ffd591'}`,
          color: batchResult.failed_count === 0 ? '#389e0d' : '#d48806',
          padding: '12px 16px',
          borderRadius: '4px',
          marginBottom: '16px',
        }}>
          <strong>批量操作完成：</strong>成功 {batchResult.success_count} 条，失败 {batchResult.failed_count} 条
          {batchResult.failed_orders?.length > 0 && (
            <div style={{ marginTop: '8px', fontSize: '13px' }}>
              <strong>失败明细：</strong>
              {batchResult.failed_orders.map((f, idx) => {
                const reason = f.reason || ''
                let tagColor, tagBg, tagIcon, tagLabel
                if (reason.includes('角色无权限') || reason.includes('需要') || reason.includes('角色')) {
                  tagColor = '#ff4d4f'
                  tagBg = '#fff1f0'
                  tagIcon = '🔒'
                  tagLabel = '角色无权限'
                } else if (reason.includes('无门店/区域权限') || reason.includes('越权')) {
                  tagColor = '#ff4d4f'
                  tagBg = '#fff1f0'
                  tagIcon = '🔒'
                  tagLabel = '门店/区域无权限'
                } else if (reason.includes('状态') || reason.includes('不可')) {
                  tagColor = '#faad14'
                  tagBg = '#fffbe6'
                  tagIcon = '⚠️'
                  tagLabel = '状态不满足'
                } else if (reason.includes('冲突') || reason.includes('version')) {
                  tagColor = '#fa8c16'
                  tagBg = '#fff7e6'
                  tagIcon = '⚡'
                  tagLabel = '并发冲突'
                } else {
                  tagColor = '#8c8c8c'
                  tagBg = '#f5f5f5'
                  tagIcon = '❌'
                  tagLabel = '失败'
                }
                return (
                  <div key={idx} style={{ padding: '4px 0' }}>
                    <span style={{
                      display: 'inline-block',
                      padding: '1px 8px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      marginRight: '8px',
                      color: tagColor,
                      background: tagBg,
                    }}>
                      {tagIcon} {tagLabel}
                    </span>
                    • {f.order_no}: {reason}
                  </div>
                )
              })}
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
                <button
                  className="btn btn-primary btn-sm"
                  style={{ marginLeft: '12px', ...(!canBatchSubmit ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}
                  onClick={handleBatchSubmit}
                  disabled={actionLoading || !canBatchSubmit}
                  title={canBatchSubmit ? '' : '需要登记员角色'}
                >
                  批量提交
                </button>
                <button
                  className="btn btn-warning btn-sm"
                  style={{ marginLeft: '8px', ...(!canBatchReturn ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}
                  onClick={handleBatchReturn}
                  disabled={actionLoading || !canBatchReturn}
                  title={canBatchReturn ? '' : '需要审核主管或复核负责人角色'}
                >
                  批量退回
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ marginLeft: '8px', ...(!canBatchStartPurchase ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}
                  onClick={handleBatchStartPurchase}
                  disabled={actionLoading || !canBatchStartPurchase}
                  title={canBatchStartPurchase ? '' : '需要审核主管或门店工作角色'}
                >
                  批量开始购药
                </button>
                <button
                  className="btn btn-success btn-sm"
                  style={{ marginLeft: '8px', ...(!canBatchArchive ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}
                  onClick={handleBatchArchive}
                  disabled={actionLoading || !canBatchArchive}
                  title={canBatchArchive ? '' : '需要复核负责人角色'}
                >
                  批量归档
                </button>
                <button className="btn btn-default btn-sm" style={{ marginLeft: '8px' }} onClick={() => setSelectedIds([])}>
                  清空选择
                </button>
              </>
            )}
          </div>
          <div>
            共 <strong style={{ color: '#1890ff' }}>{total}</strong> 条记录
            {activeTab === 'my' && orders.length > 0 && (
              <span style={{ color: '#999', marginLeft: '12px', fontSize: '13px' }}>
                按您的角色「{roleLabels[user?.role] || user?.role}」筛选
              </span>
            )}
          </div>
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
              <th>区域</th>
              <th>门店</th>
              <th>会员信息</th>
              <th>诊断</th>
              <th>当前阶段</th>
              <th>状态</th>
              <th>预警</th>
              <th>到期日</th>
              <th>创建/办理人</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="12" className="loading">加载中...</td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan="12" className="empty-state">
                  <div className="empty-state-icon" style={{ fontSize: '48px' }}>
                    {activeTab === 'my' ? '�' : '�📋'}
                  </div>
                  <div style={{ marginTop: '8px' }}>
                    {activeTab === 'my'
                      ? `您的「${roleLabels[user?.role] || ''}」队列暂无待办事项`
                      : '暂无数据，试试调整筛选条件'
                    }
                  </div>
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
                  <td style={{ fontFamily: 'monospace' }}>{order.order_no}</td>
                  <td>{order.area_name || '-'}</td>
                  <td>{order.store_name || '-'}</td>
                  <td>
                    <div style={{ fontWeight: '500' }}>{order.member_name}</div>
                    <div style={{ fontSize: '12px', color: '#999' }}>
                      {order.member_phone} · {order.member_id}
                    </div>
                  </td>
                  <td style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={order.diagnosis}>
                    {order.diagnosis}
                  </td>
                  <td>
                    <span style={{
                      padding: '2px 8px',
                      background: '#e6f7ff',
                      color: '#1890ff',
                      borderRadius: '4px',
                      fontSize: '12px',
                    }}>
                      {{
                        registration: '📝 登记',
                        purchase: '💊 购药',
                        reminder: '⏰ 用药提醒',
                        followup: '📞 回访',
                        review: '✅ 复核',
                        archived: '📦 已归档',
                      }[order.current_stage] || order.current_stage}
                    </span>
                  </td>
                  <td>
                    <span className={`status-tag status-${order.status}`}>
                      {statusLabels[order.status] || order.status}
                    </span>
                    {order.status === 'returned' && <span className="exception-badge">⚠️</span>}
                  </td>
                  <td>
                    <span className={`warning-tag warning-${order.warning_level}`}>
                      {{
                        normal: '🟢 正常',
                        near_due: '🟡 临期',
                        overdue: '🔴 逾期',
                      }[order.warning_level] || order.warning_level}
                    </span>
                  </td>
                  <td style={{
                    color: order.warning_level === 'overdue' ? '#ff4d4f'
                      : order.warning_level === 'near_due' ? '#faad14' : '#333',
                    fontWeight: order.warning_level !== 'normal' ? '500' : 'normal',
                  }}>
                    {order.due_date}
                  </td>
                  <td>
                    <div style={{ fontSize: '13px' }}>创建：{order.created_by_name}</div>
                    {order.assigned_to_name && (
                      <div style={{ fontSize: '12px', color: '#1890ff' }}>
                        办理：{order.assigned_to_name}
                      </div>
                    )}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => handleViewDetail(order.id)}
                    >
                      查看办理 →
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {activeTab === 'all' && totalPages > 1 && (
          <div className="pagination">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1 || loading}>
              ← 上一页
            </button>
            <span className="page-info">
              第 {page} / {totalPages} 页，共 {total} 条
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages || loading}
            >
              下一页 →
            </button>
          </div>
        )}
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: '560px' }}>
            <div className="modal-header">
              <h3>📝 新建会员用药单</h3>
              <button className="modal-close" onClick={() => setShowCreateModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateOrder}>
              <div className="modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div className="form-group">
                    <label>会员编号 *</label>
                    <input
                      type="text"
                      value={formData.member_id}
                      onChange={(e) => setFormData({ ...formData, member_id: e.target.value })}
                      placeholder="如 M001"
                    />
                  </div>
                  <div className="form-group">
                    <label>会员姓名 *</label>
                    <input
                      type="text"
                      value={formData.member_name}
                      onChange={(e) => setFormData({ ...formData, member_name: e.target.value })}
                      placeholder="请输入姓名"
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>联系电话</label>
                  <input
                    type="tel"
                    value={formData.member_phone}
                    onChange={(e) => setFormData({ ...formData, member_phone: e.target.value })}
                    placeholder="请输入联系电话"
                  />
                </div>
                <div className="form-group">
                  <label>门店 *{isStoreLocked && <span style={{ color: '#999', fontSize: '12px', marginLeft: '8px' }}>（已锁定为您所属门店）</span>}</label>
                  <select
                    value={formData.store_id}
                    onChange={(e) => {
                      const selected = storeOptions.find(s => s.value === e.target.value)
                      setFormData({
                        ...formData,
                        store_id: e.target.value,
                        store_name: selected?.label || '',
                      })
                    }}
                    disabled={isStoreLocked}
                    style={isStoreLocked ? { backgroundColor: '#f5f5f5', cursor: 'not-allowed' } : {}}
                  >
                    {availableStoreOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>诊断 *</label>
                  <input
                    type="text"
                    value={formData.diagnosis}
                    onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })}
                    placeholder="如：高血压、糖尿病"
                  />
                </div>
                <div className="form-group">
                  <label>用药信息 *</label>
                  <textarea
                    value={formData.medications}
                    onChange={(e) => setFormData({ ...formData, medications: e.target.value })}
                    placeholder="如：硝苯地平缓释片 10mg*30片，每日1次"
                    rows={3}
                  />
                </div>
                <div className="form-group">
                  <label>到期日期 *</label>
                  <input
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                  />
                  <div style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>
                    到期日决定预警级别：超过3天=正常，3天内=临期，过期=逾期
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-default" onClick={() => setShowCreateModal(false)} disabled={actionLoading}>
                  取消
                </button>
                <button type="submit" className="btn btn-primary" disabled={actionLoading}>
                  {actionLoading ? '创建中...' : '创建并提交待审核'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  )
}
