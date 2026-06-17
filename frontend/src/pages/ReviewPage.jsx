import { createSignal, onMount } from 'solid-js'
import { api, statusMap, formatDate } from '../api.js'

export default function ReviewPage({ user, onViewDetail }) {
  const [applications, setApplications] = createSignal([])
  const [statusFilter, setStatusFilter] = createSignal('received')
  const [keyword, setKeyword] = createSignal('')
  const [loading, setLoading] = createSignal(true)
  const [selectedDept, setSelectedDept] = createSignal('all')

  const loadData = async () => {
    setLoading(true)
    try {
      const params = {}
      if (statusFilter() !== 'all') params.status = statusFilter()
      if (keyword()) params.keyword = keyword()

      const data = await api.listApplications(params)
      let filtered = data || []

      if (selectedDept() !== 'all') {
        filtered = filtered.filter(a => {
          if (selectedDept() === 'circulation') return a.created_by_name === '张流通'
          if (selectedDept() === 'acquisitions') return a.created_by_name === '李采编'
          return true
        })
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
    { value: 'received', label: '待复核（已签收）' },
    { value: 'reviewed', label: '已复核' },
    { value: 'archived', label: '已归档' },
    { value: 'pending_receive', label: '待签收' },
    { value: 'exception', label: '异常回传' },
    { value: 'correction', label: '退回补正' }
  ]

  const deptOptions = [
    { value: 'all', label: '全部部门' },
    { value: 'circulation', label: '流通部（张流通）' },
    { value: 'acquisitions', label: '采编部（李采编）' }
  ]

  return (
    <div>
      <div class="page-title">复核归档</div>

      <div class="alert alert-info">
        <strong>馆长您好！</strong> 您可以查看所有馆员的互借申请记录，并对已签收完成的申请进行复核和归档。
        所有操作均会留存审计记录。
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="label">待复核</div>
          <div class="value blue">
            {applications().filter(a => a.status === 'received').length}
          </div>
        </div>
        <div class="stat-card">
          <div class="label">已复核</div>
          <div class="value green">
            {applications().filter(a => a.status === 'reviewed').length}
          </div>
        </div>
        <div class="stat-card">
          <div class="label">已归档</div>
          <div class="value" style={{color: '#6b7280'}}>
            {applications().filter(a => a.status === 'archived').length}
          </div>
        </div>
        <div class="stat-card">
          <div class="label">异常待处理</div>
          <div class="value orange">
            {applications().filter(a => a.status === 'exception').length}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="form-group" style="flex: 1; min-width: 200px;">
            <label>搜索</label>
            <input
              type="text"
              placeholder="搜索申请编号、书名、馆员..."
              value={keyword()}
              onInput={(e) => setKeyword(e.target.value)}
            />
          </div>
          <div class="form-group">
            <label>状态</label>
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
            <label>创建人部门</label>
            <select
              value={selectedDept()}
              onChange={(e) => setSelectedDept(e.target.value)}
            >
              {deptOptions.map(opt => (
                <option value={opt.value}>{opt.label}</option>
              ))}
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
                <th>标题</th>
                <th>图书</th>
                <th>创建人</th>
                <th>状态</th>
                <th>签收时间</th>
                <th>复核人</th>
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
                    <td>{app.title}</td>
                    <td>
                      <div style="font-size: 12px;">{app.book_title}</div>
                      <div style="font-size: 11px; color: #9ca3af;">{app.book_author}</div>
                    </td>
                    <td>
                      <div style="font-size: 12px;">{app.created_by_name}</div>
                      <div style="font-size: 11px; color: #9ca3af;">
                        {app.created_by_name === '张流通' ? '流通部' : app.created_by_name === '李采编' ? '采编部' : ''}
                      </div>
                    </td>
                    <td>
                      <span
                        class="status-badge"
                        style={{ background: statusMap[app.status]?.color || '#9ca3af' }}
                      >
                        {statusMap[app.status]?.label || app.status}
                      </span>
                      {app.is_overdue && <span class="overdue-tag">逾期</span>}
                    </td>
                    <td style="font-size: 12px; color: #6b7280;">
                      {app.received_at ? formatDate(app.received_at) : '-'}
                    </td>
                    <td style="font-size: 12px;">{app.reviewer_name || '-'}</td>
                    <td>
                      <button
                        class="link-btn"
                        onClick={() => onViewDetail(app.id)}
                      >
                        查看/复核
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
