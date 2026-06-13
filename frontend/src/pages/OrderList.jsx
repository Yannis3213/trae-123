import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import { useAuth } from '../context/auth.jsx'
import { orderApi, statsApi } from '../api.js'
import {
  STATUS_NAMES, STATUS_COLORS, PRIORITY_NAMES, PRIORITY_COLORS,
  OVERDUE_STATUS_NAMES, OVERDUE_STATUS_COLORS, formatDate, formatCurrency,
  formatDateTime
} from '../utils.js'
import BatchModal from '../components/BatchModal.jsx'

const FILTER_STATUSES = [
  { value: '', label: '全部状态' },
  { value: 'pending_accept', label: '待接单' },
  { value: 'accepted', label: '已接单' },
  { value: 'inspection_passed', label: '验收通过' },
  { value: 'draft', label: '草稿' },
  { value: 'purchasing', label: '采购中' },
  { value: 'delivered', label: '已到馆' },
  { value: 'shelved', label: '已上架' },
  { value: 'archived', label: '已归档' },
  { value: 'rejected', label: '已拒绝' },
  { value: 'returned_for_correction', label: '退回补正' },
]

const FILTER_PRIORITIES = [
  { value: '', label: '全部优先级' },
  { value: 'urgent', label: '紧急' },
  { value: 'high', label: '高' },
  { value: 'medium', label: '中' },
  { value: 'low', label: '低' },
]

const FILTER_OVERDUE = [
  { value: '', label: '全部到期状态' },
  { value: 'normal', label: '正常' },
  { value: 'approaching', label: '临期' },
  { value: 'overdue', label: '逾期' },
]

export default function OrderList() {
  const { user } = useAuth()
  const [orders, setOrders] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState({})
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    overdue_status: '',
    search: ''
  })
  const [showBatchModal, setShowBatchModal] = useState(false)
  const [batchAction, setBatchAction] = useState('')
  const [alert, setAlert] = useState(null)

  const loadData = async () => {
    setLoading(true)
    try {
      const [ordersRes, statsRes] = await Promise.all([
        orderApi.list(filters),
        statsApi.get()
      ])
      setOrders(ordersRes.data)
      setStats(statsRes.data)
    } catch (err) {
      console.error('Failed to load data:', err)
      setAlert({ type: 'error', message: '加载数据失败' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [filters])

  const selectedCount = Object.values(selected).filter(Boolean).length
  const selectedIds = Object.keys(selected).filter(id => selected[id]).map(Number)

  const toggleSelect = (id) => {
    setSelected(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const toggleSelectAll = () => {
    if (selectedCount === orders.length) {
      setSelected({})
    } else {
      const newSelected = {}
      orders.forEach(o => { newSelected[o.id] = true })
      setSelected(newSelected)
    }
  }

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }))
    setSelected({})
  }

  const openBatchModal = (action) => {
    setBatchAction(action)
    setShowBatchModal(true)
  }

  const handleBatchComplete = (results) => {
    setShowBatchModal(false)
    setSelected({})
    const successCount = results.filter(r => r.success).length
    const failedCount = results.filter(r => !r.success).length
    if (successCount > 0 && failedCount === 0) {
      setAlert({ type: 'success', message: `批量操作成功，共处理 ${successCount} 条` })
    } else if (successCount > 0 && failedCount > 0) {
      setAlert({
        type: 'warning',
        message: `批量操作部分成功：成功 ${successCount} 条，失败 ${failedCount} 条`
      })
    } else {
      setAlert({ type: 'error', message: `批量操作全部失败，共 ${failedCount} 条` })
    }
    loadData()
    setTimeout(() => setAlert(null), 5000)
  }

  const getAvailableBatchActions = () => {
    const selectedOrders = orders.filter(o => selected[o.id])
    if (selectedOrders.length === 0) return []

    const allActions = new Set()
    selectedOrders.forEach(o => {
      (o.available_actions || []).forEach(a => allActions.add(a))
    })

    const batchable = []
    allActions.forEach(action => {
      const count = selectedOrders.filter(o => (o.available_actions || []).includes(action)).length
      if (count > 0) {
        batchable.push({
          value: action,
          label: `批量${ACTION_NAMES[action] || action}（${count}条）`,
          count
        })
      }
    })

    batchable.sort((a, b) => b.count - a.count)
    return batchable
  }

  if (loading) return <div class="loading">加载中...</div>

  return (
    <div>
      {alert && (
        <div class={`alert alert-${alert.type}`}>
          {alert.message}
        </div>
      )}

      {stats && (
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">全部采购单</div>
            <div class="stat-value">{stats.total}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">待接单</div>
            <div class="stat-value" style={{ color: STATUS_COLORS.pending_accept }}>
              {stats.pending_accept}
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-label">已接单</div>
            <div class="stat-value" style={{ color: STATUS_COLORS.accepted }}>
              {stats.accepted}
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-label">验收通过</div>
            <div class="stat-value" style={{ color: STATUS_COLORS.inspection_passed }}>
              {stats.inspection_passed}
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-label">正常</div>
            <div class="stat-value" style={{ color: OVERDUE_STATUS_COLORS.normal }}>
              {stats.normal}
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-label">临期</div>
            <div class="stat-value warn">{stats.approaching}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">逾期</div>
            <div class="stat-value danger">{stats.overdue}</div>
          </div>
        </div>
      )}

      <div class="filter-bar">
        <div class="filter-group">
          <label>状态：</label>
          <select
            value={filters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
          >
            {FILTER_STATUSES.map(s => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        <div class="filter-group">
          <label>优先级：</label>
          <select
            value={filters.priority}
            onChange={(e) => handleFilterChange('priority', e.target.value)}
          >
            {FILTER_PRIORITIES.map(p => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </div>
        <div class="filter-group">
          <label>到期：</label>
          <select
            value={filters.overdue_status}
            onChange={(e) => handleFilterChange('overdue_status', e.target.value)}
          >
            {FILTER_OVERDUE.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
        <div class="filter-group">
          <label>搜索：</label>
          <input
            type="text"
            placeholder="单号/标题"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
          />
        </div>
        <div class="filter-group" style={{ marginLeft: 'auto' }}>
          <button class="btn btn-sm btn-outline" onClick={loadData}>
            🔄 刷新
          </button>
        </div>
      </div>

      {selectedCount > 0 && (
        <div class="batch-toolbar">
          <div class="batch-toolbar-info">
            已选择 <strong>{selectedCount}</strong> 条采购单
          </div>
          <div class="batch-toolbar-actions">
            {getAvailableBatchActions().map(action => (
              <button
                key={action.value}
                class="btn btn-sm btn-primary"
                onClick={() => openBatchModal(action.value)}
              >
                {action.label}
              </button>
            ))}
            <button
              class="btn btn-sm btn-secondary"
              onClick={() => setSelected({})}
            >
              取消选择
            </button>
          </div>
        </div>
      )}

      <div class="table-container">
        <table class="table">
          <thead>
            <tr>
              <th style={{ width: '40px' }}>
                <input
                  type="checkbox"
                  class="checkbox"
                  checked={selectedCount === orders.length && orders.length > 0}
                  onChange={toggleSelectAll}
                />
              </th>
              <th>单号</th>
              <th>标题</th>
              <th>状态</th>
              <th>优先级</th>
              <th>责任人</th>
              <th>当前处理人</th>
              <th>截止时间</th>
              <th>到期状态</th>
              <th>金额</th>
              <th>异常标签</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan="12">
                  <div class="empty-state">暂无数据</div>
                </td>
              </tr>
            ) : orders.map(order => (
              <tr
                key={order.id}
                className={selected[order.id] ? 'table-row-selected' : ''}
              >
                <td>
                  <input
                    type="checkbox"
                    class="checkbox"
                    checked={!!selected[order.id]}
                    onChange={() => toggleSelect(order.id)}
                  />
                </td>
                <td>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      route(`/orders/${order.id}`)
                    }}
                    style={{ color: '#2563eb', textDecoration: 'none' }}
                  >
                    {order.order_no}
                  </a>
                </td>
                <td>
                  <div style={{ maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {order.title}
                  </div>
                  <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '2px' }}>
                    {order.has_attachment && <span class="badge badge-attachment">📎</span>}
                    {' '}
                    {order.has_evidence && <span class="badge badge-evidence">✓</span>}
                    {' '}
                    共 {order.book_count} 册
                  </div>
                </td>
                <td>
                  <span
                    class="badge badge-status"
                    style={{ background: STATUS_COLORS[order.status] }}
                  >
                    {STATUS_NAMES[order.status]}
                  </span>
                </td>
                <td>
                  <span
                    class="badge badge-priority"
                    style={{ background: PRIORITY_COLORS[order.priority] }}
                  >
                    {PRIORITY_NAMES[order.priority]}
                  </span>
                </td>
                <td>{order.responsible_person_name || '-'}</td>
                <td>{order.current_handler_name || '-'}</td>
                <td>{formatDate(order.deadline)}</td>
                <td>
                  {order.overdue_status && (
                    <span
                      class="badge badge-overdue"
                      style={{ background: OVERDUE_STATUS_COLORS[order.overdue_status] }}
                    >
                      {OVERDUE_STATUS_NAMES[order.overdue_status]}
                    </span>
                  )}
                </td>
                <td>{formatCurrency(order.total_amount)}</td>
                <td>
                  {order.exception_tag && (
                    <span class="exception-tag">⚠️ {order.exception_tag}</span>
                  )}
                </td>
                <td>
                  <button
                    class="btn btn-sm btn-outline"
                    onClick={() => route(`/orders/${order.id}`)}
                  >
                    详情
                  </button>
                  {order.available_actions && order.available_actions.length > 0 && (
                    <button
                      class="btn btn-sm btn-primary"
                      style={{ marginLeft: '4px' }}
                      onClick={() => route(`/orders/${order.id}`)}
                    >
                      {ACTION_NAMES[order.available_actions[0]] || '办理'}
                    </button>
                  )}
                  {order.not_actionable_reason && !order.available_actions?.length && (
                    <span style={{
                      fontSize: '11px',
                      color: '#9ca3af',
                      display: 'block',
                      marginTop: '2px',
                      maxWidth: '140px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                    title={order.not_actionable_reason}
                    >
                      🔒 {order.not_actionable_reason}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showBatchModal && (
        <BatchModal
          action={batchAction}
          orderIds={selectedIds}
          orders={orders.filter(o => selected[o.id])}
          onClose={() => setShowBatchModal(false)}
          onComplete={handleBatchComplete}
        />
      )}
    </div>
  )
}
