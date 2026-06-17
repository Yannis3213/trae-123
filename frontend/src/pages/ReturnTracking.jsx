import { createSignal, onMount } from 'solid-js'
import { api, statusMap, formatDate } from '../api.js'

export default function ReturnTracking({ user, onViewDetail }) {
  const [applications, setApplications] = createSignal([])
  const [statusFilter, setStatusFilter] = createSignal('all')
  const [keyword, setKeyword] = createSignal('')
  const [overdueOnly, setOverdueOnly] = createSignal(false)
  const [loading, setLoading] = createSignal(true)

  const loadData = async () => {
    setLoading(true)
    try {
      const params = {}
      if (statusFilter() !== 'all') params.status = statusFilter()
      if (keyword()) params.keyword = keyword()

      const data = await api.listApplications(params)
      let filtered = data || []

      if (overdueOnly()) {
        filtered = filtered.filter(a => a.is_overdue)
      }

      setApplications(filtered)
    } finally {
      setLoading(false)
    }
  }

  onMount(() => {
    loadData()
  })

  const statusOptions = [
    { value: 'all', label: '全部状态' },
    { value: 'pending_receive', label: '待签收' },
    { value: 'exception', label: '异常回传' },
    { value: 'received', label: '签收完成' }
  ]

  return (
    <div>
      <div class="page-title">归还跟踪</div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="label">待签收</div>
          <div class="value blue">
            {applications().filter(a => a.status === 'pending_receive').length}
          </div>
        </div>
        <div class="stat-card">
          <div class="label">异常回传</div>
          <div class="value red">
            {applications().filter(a => a.status === 'exception').length}
          </div>
        </div>
        <div class="stat-card">
          <div class="label">签收完成</div>
          <div class="value green">
            {applications().filter(a => a.status === 'received').length}
          </div>
        </div>
        <div class="stat-card">
          <div class="label">逾期未处理</div>
          <div class="value orange">
            {applications().filter(a => a.is_overdue).length}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="form-group" style="flex: 1; min-width: 200px;">
            <label>搜索</label>
            <input
              type="text"
              placeholder="搜索申请编号、书名..."
              value={keyword()}
              onInput={(e) => setKeyword(e.target.value)}
            />
          </div>
          <div class="form-group">
            <label>状态筛选</label>
            <select
              value={statusFilter()}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {statusOptions.map(opt => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div class="form-group">
            <label>筛选</label>
            <select
              value={overdueOnly() ? '1' : '0'}
              onChange={(e) => setOverdueOnly(e.target.value === '1')}
            >
              <option value="0">全部</option>
              <option value="1">仅逾期</option>
            </select>
          </div>
          <button class="btn btn-primary" onClick={loadData}>查询</button>
        </div>

        {loading() ? (
          <div style="text-align: center; padding: 40px; color: #9ca3af;">加载中...</div>
        ) : (
          <table class="table">
            <thead>
              <tr>
                <th>申请编号</th>
                <th>图书</th>
                <th>借入馆</th>
                <th>状态</th>
                <th>预计归还</th>
                <th>异常原因</th>
                <th>创建人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {applications().length === 0 ? (
                <tr>
                  <td colspan="8">
                    <div class="empty-state">暂无数据</div>
                  </td>
                </tr>
              ) : (
                applications().map(app => (
                  <tr>
                    <td style="font-family: monospace; color: #1e3a8a; font-weight: 500;">
                      {app.application_no}
                      {app.is_monthly_batch && <span class="monthly-tag">本月</span>}
                    </td>
                    <td>
                      <div style="font-size: 12px;">{app.book_title}</div>
                      <div style="font-size: 11px; color: #9ca3af;">{app.book_author}</div>
                    </td>
                    <td style="font-size: 12px;">{app.borrower_library}</td>
                    <td>
                      <span
                        class="status-badge"
                        style={{ background: statusMap[app.status]?.color || '#9ca3af' }}
                      >
                        {statusMap[app.status]?.label || app.status}
                      </span>
                      {app.is_overdue && <span class="overdue-tag">逾期</span>}
                    </td>
                    <td style="font-size: 12px;">{app.expected_return_date || '-'}</td>
                    <td style="font-size: 12px; color: #6b7280; max-width: 200px;">
                      {app.exception_reason || '-'}
                    </td>
                    <td style="font-size: 12px;">{app.created_by_name}</td>
                    <td>
                      <button
                        class="link-btn"
                        onClick={() => onViewDetail(app.id)}
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
