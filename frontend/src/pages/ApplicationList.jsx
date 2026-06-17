import { createSignal, onMount, createMemo, Show } from 'solid-js'
import { api, getStatusDisplay, statusFilterOptions, formatDate } from '../api.js'
import CreateApplicationModal from '../components/CreateApplicationModal.jsx'
import BatchProcessModal from '../components/BatchProcessModal.jsx'

export default function ApplicationList({ user, onViewDetail }) {
  const [applications, setApplications] = createSignal([])
  const [statusFilter, setStatusFilter] = createSignal('all')
  const [phaseFilter, setPhaseFilter] = createSignal('all')
  const [keyword, setKeyword] = createSignal('')
  const [monthlyOnly, setMonthlyOnly] = createSignal(false)
  const [showCreateModal, setShowCreateModal] = createSignal(false)
  const [showBatchModal, setShowBatchModal] = createSignal(false)
  const [selectedIds, setSelectedIds] = createSignal([])
  const [loading, setLoading] = createSignal(true)
  const [stats, setStats] = createSignal({ pending: 0, exception: 0, received: 0, overdue: 0 })

  const loadData = async () => {
    setLoading(true)
    try {
      const params = {}
      if (statusFilter() !== 'all') params.status = statusFilter()
      if (phaseFilter() !== 'all') params.phase = phaseFilter()
      if (keyword()) params.keyword = keyword()
      if (monthlyOnly()) params.monthly = '1'

      const data = await api.listApplications(params)
      setApplications(data || [])

      const all = await api.listApplications({ monthly: '1' })
      setStats({
        pending: (all || []).filter(a => a.status === 'pending_receive').length,
        exception: (all || []).filter(a => a.status === 'exception').length,
        received: (all || []).filter(a => a.status === 'received').length,
        overdue: (all || []).filter(a => a.is_overdue).length
      })
    } finally {
      setLoading(false)
    }
  }

  onMount(() => {
    loadData()
  })

  const toggleSelect = (id) => {
    const current = selectedIds()
    if (current.includes(id)) {
      setSelectedIds(current.filter(i => i !== id))
    } else {
      setSelectedIds([...current, id])
    }
  }

  const selectAll = () => {
    if (selectedIds().length === applications().length) {
      setSelectedIds([])
    } else {
      setSelectedIds(applications().map(a => a.id))
    }
  }

  const pageTitle = createMemo(() => {
    if (user.role === 'registrar') return '馆际互借申请'
    if (user.role === 'supervisor') return '申请审核'
    if (user.role === 'reviewer') return '馆际互借总览'
    return '互借申请'
  })

  const canCreate = user.role === 'registrar'
  const canBatch = user.role === 'supervisor' || user.role === 'reviewer'

  const phaseOptions = [
    { value: 'all', label: '全部流程' },
    { value: 'draft', label: '仅草稿' },
    { value: 'correction', label: '退回补正中' },
    { value: 'submitted', label: '已提交' },
    { value: 'reviewed', label: '已复核' },
    { value: 'archived', label: '已归档' }
  ]

  return (
    <div>
      <div class="page-title">{pageTitle()}</div>

      {(user.role === 'supervisor' || user.role === 'reviewer') && (
        <div class="month-end-panel">
          <h3>📅 月底集中处理</h3>
          <p>本月待处理互借申请汇总，支持批量操作。逾期单据需单独处理，不可整批放行。</p>
          <div class="stats-row">
            <div class="stat-item">
              <div class="num">{stats().pending}</div>
              <div class="label">待签收</div>
            </div>
            <div class="stat-item">
              <div class="num">{stats().exception}</div>
              <div class="label">异常回传</div>
            </div>
            <div class="stat-item">
              <div class="num">{stats().received}</div>
              <div class="label">签收完成</div>
            </div>
            <div class="stat-item">
              <div class="num">{stats().overdue}</div>
              <div class="label">超期待处理</div>
            </div>
          </div>
          <button
            class="btn btn-sm"
            onClick={() => {
              setMonthlyOnly(true)
              setStatusFilter('pending_receive')
              loadData()
            }}
          >
            查看本月待处理 →
          </button>
        </div>
      )}

      <div class="card">
        <div class="filter-bar">
          <div class="form-group" style="flex: 1; min-width: 200px;">
            <label>搜索</label>
            <input
              type="text"
              placeholder="搜索申请编号、标题、书名..."
              value={keyword()}
              onInput={(e) => setKeyword(e.target.value)}
            />
          </div>
          <div class="form-group">
            <label>主状态</label>
            <select
              value={statusFilter()}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {statusFilterOptions.map(opt => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div class="form-group">
            <label>流程阶段</label>
            <select
              value={phaseFilter()}
              onChange={(e) => setPhaseFilter(e.target.value)}
            >
              {phaseOptions.map(opt => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div class="form-group">
            <label>仅显示</label>
            <select
              value={monthlyOnly() ? '1' : '0'}
              onChange={(e) => setMonthlyOnly(e.target.value === '1')}
            >
              <option value="0">全部申请</option>
              <option value="1">本月批次</option>
            </select>
          </div>
          <button class="btn btn-primary" onClick={loadData}>查询</button>
          {canCreate && (
            <button
              class="btn btn-success"
              onClick={() => setShowCreateModal(true)}
            >
              + 新建申请
            </button>
          )}
        </div>

        {canBatch && selectedIds().length > 0 && (
          <div class="batch-toolbar">
            <span class="count">已选择 {selectedIds().length} 项</span>
            <button
              class="btn btn-success btn-sm"
              onClick={() => setShowBatchModal(true)}
            >
              批量签收
            </button>
            <button
              class="btn btn-secondary btn-sm"
              onClick={() => setSelectedIds([])}
            >
              取消选择
            </button>
          </div>
        )}

        {loading() ? (
          <div style="text-align: center; padding: 40px; color: #9ca3af;">加载中...</div>
        ) : (
          <table class="table">
            <thead>
              <tr>
                {canBatch && <th style="width: 36px;"><input type="checkbox" checked={selectedIds().length === applications().length && applications().length > 0} onChange={selectAll} /></th>}
                <th>申请编号</th>
                <th>标题</th>
                <th>图书</th>
                <th>借入/借出馆</th>
                <th>状态</th>
                <th>创建人</th>
                <th>预计归还</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {applications().length === 0 ? (
                <tr>
                  <td colspan={canBatch ? 10 : 9}>
                    <div class="empty-state">暂无数据</div>
                  </td>
                </tr>
              ) : (
                applications().map(app => {
                  const sd = getStatusDisplay(app)
                  return (
                    <tr>
                      {canBatch && <td><input type="checkbox" checked={selectedIds().includes(app.id)} onChange={() => toggleSelect(app.id)} /></td>}
                      <td style="font-family: monospace; color: #1e3a8a; font-weight: 500;">
                        {app.application_no}
                        {app.is_monthly_batch && <span class="monthly-tag">本月</span>}
                      </td>
                      <td>{app.title}</td>
                      <td>
                        <div style="font-size: 12px;">{app.book_title}</div>
                        <div style="font-size: 11px; color: #9ca3af;">{app.book_author}</div>
                      </td>
                      <td>
                        <div style="font-size: 12px;">借: {app.borrower_library}</div>
                        <div style="font-size: 12px;">还: {app.lender_library}</div>
                      </td>
                      <td>
                        <span
                          class="status-badge"
                          style={{ background: sd.color }}
                        >
                          {sd.fullLabel}
                        </span>
                        {app.is_overdue && <span class="overdue-tag">逾期</span>}
                      </td>
                      <td>{app.created_by_name}</td>
                      <td style="font-size: 12px;">{app.expected_return_date || '-'}</td>
                      <td style="font-size: 12px; color: #6b7280;">
                        {formatDate(app.created_at)}
                      </td>
                      <td>
                        <button
                          class="link-btn"
                          onClick={() => onViewDetail(app.id)}
                        >
                          查看详情
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {showCreateModal() && (
        <CreateApplicationModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false)
            loadData()
          }}
        />
      )}

      {showBatchModal() && (
        <BatchProcessModal
          ids={selectedIds()}
          onClose={() => setShowBatchModal(false)}
          onSuccess={() => {
            setShowBatchModal(false)
            setSelectedIds([])
            loadData()
          }}
        />
      )}
    </div>
  )
}
