const STATUS_BADGE = {
  '待审核': 'badge-pending',
  '审核通过': 'badge-approved',
  '已同步': 'badge-synced',
}

const EXCEPTION_BADGE = {
  '正常': 'badge-normal',
  '缺材料': 'badge-missing',
  '逾期': 'badge-overdue',
  '退回补正': 'badge-returned',
  '状态冲突': 'badge-conflict',
}

const ROLE_NAMES = {
  customer_service: '客服专员',
  dispatcher: '调度主管',
  operations: '运营经理',
}

function formatDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

function getDaysLeft(dueDate) {
  const due = new Date(dueDate)
  const now = new Date()
  const diff = Math.ceil((due - now) / (1000 * 60 * 60 * 24))
  return diff
}

function getLicenseColor(status) {
  if (status === '已通过') return '#10b981'
  if (status === '未核验' || status === '待复核') return '#9ca3af'
  if (status === '状态异常') return '#ef4444'
  return '#f59e0b'
}

function getDispatchColor(status) {
  if (status === '无限制') return '#10b981'
  if (status === '未核验' || status === '待确认') return '#9ca3af'
  if (status === '已限制派车') return '#ef4444'
  return '#f59e0b'
}

export default function ReviewList({ reviews, filters, setFilters, onSelect, user, loading, onRefresh }) {
  const overdueList = reviews.filter((r) => r.is_overdue)
  const nearDueList = reviews.filter((r) => r.is_near_due && !r.is_overdue)
  const doneList = reviews.filter((r) => r.status === '已同步')
  const normalList = reviews.filter((r) => !r.is_overdue && !r.is_near_due && r.status !== '已同步')

  const renderTable = (list) => (
    <div className="table-container">
      {list.length === 0 ? (
        <div className="empty-state">暂无数据</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>审核单号</th>
              <th>司机姓名</th>
              <th>车牌号</th>
              <th>状态</th>
              <th>异常标记</th>
              <th>异常说明</th>
              <th>证照审核</th>
              <th>派车限制</th>
              <th>当前处理人</th>
              <th>最后操作</th>
              <th>截止日期</th>
              <th>剩余</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const days = getDaysLeft(r.due_date)
              const isMyTask = r.current_role === user.role
              const corrections = r.corrections || []
              const allResolved = corrections.length > 0 && corrections.every(c => c.is_resolved)
              const hasResolvedReturn = allResolved && ['退回补正', '缺材料', '状态冲突'].includes(r.exception) && r.current_role === 'customer_service'
              return (
                <tr key={r.id} style={{
                  background: isMyTask && r.status !== '已同步' ? '#f0f9ff' : 'inherit',
                }}>
                  <td style={{ fontFamily: 'monospace', color: '#3b82f6' }}>{r.review_no}</td>
                  <td>
                    <strong>{r.driver_name}</strong>
                    {hasResolvedReturn && (
                      <span className="badge" style={{ marginLeft: '6px', background: '#dbeafe', color: '#1d4ed8', fontSize: '10px', padding: '1px 6px' }}>
                        补正完成待重提
                      </span>
                    )}
                  </td>
                  <td>{r.vehicle_plate || '-'}</td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status}</span>
                  </td>
                  <td>
                    <span className={`badge ${EXCEPTION_BADGE[r.exception]}`}>{r.exception}</span>
                  </td>
                  <td style={{ fontSize: '12px', color: '#6b7280', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.exception_reason || ''}>
                    {r.exception_reason || '-'}
                  </td>
                  <td style={{ color: getLicenseColor(r.license_status), fontWeight: 500 }}>
                    {r.license_status}
                  </td>
                  <td style={{ color: getDispatchColor(r.dispatch_limit), fontWeight: 500 }}>
                    {r.dispatch_limit}
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{r.current_handler || '-'}</div>
                    <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                      {ROLE_NAMES[r.current_role] || ''}
                      {isMyTask && r.status !== '已同步' && (
                        <span style={{ color: '#3b82f6', marginLeft: '4px' }}>· 我的任务</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '12px' }}>{r.last_action || '-'}</div>
                    <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                      {r.last_operator || ''} · {formatDateTime(r.last_action_at)}
                    </div>
                  </td>
                  <td>{formatDate(r.due_date)}</td>
                  <td style={{
                    color: r.is_overdue ? '#ef4444' : r.is_near_due ? '#f59e0b' : '#10b981',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}>
                    {r.is_overdue ? `逾期${Math.abs(days)}天` : `${days}天`}
                  </td>
                  <td>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSelect(r)}
                    >
                      查看详情
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )

  return (
    <div>
      <div className="filter-bar">
        <div className="form-group">
          <input
            type="text"
            placeholder="搜索司机姓名/档案号/电话/车牌"
            value={filters.driver_keyword}
            onChange={(e) => setFilters({ ...filters, driver_keyword: e.target.value })}
            style={{ width: '260px' }}
          />
        </div>
        <div className="form-group">
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">全部状态</option>
            <option value="待审核">待审核</option>
            <option value="审核通过">审核通过</option>
            <option value="已同步">已同步</option>
          </select>
        </div>
        <div className="form-group">
          <select
            value={filters.exception}
            onChange={(e) => setFilters({ ...filters, exception: e.target.value })}
          >
            <option value="">全部异常</option>
            <option value="正常">正常</option>
            <option value="缺材料">缺材料</option>
            <option value="逾期">逾期</option>
            <option value="退回补正">退回补正</option>
            <option value="状态冲突">状态冲突</option>
          </select>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={onRefresh}>
          🔄 刷新
        </button>
        <div style={{ marginLeft: 'auto', fontSize: '12px', color: '#6b7280' }}>
          共 <strong style={{ color: '#1e293b' }}>{reviews.length}</strong> 条记录
          {reviews.filter(r => r.current_role === user.role && r.status !== '已同步').length > 0 && (
            <span style={{ marginLeft: '12px' }}>
              我的待办：<strong style={{ color: '#3b82f6' }}>
                {reviews.filter(r => r.current_role === user.role && r.status !== '已同步').length}
              </strong> 条
            </span>
          )}
        </div>
      </div>

      {loading && <div className="empty-state">加载中...</div>}

      {!loading && (
        <>
          {overdueList.length > 0 && (
            <div className="group-section">
              <div className="group-header overdue">
                🚨 逾期未处理 ({overdueList.length}) - 请优先处理，已影响派车
              </div>
              {renderTable(overdueList)}
            </div>
          )}

          {nearDueList.length > 0 && (
            <div className="group-section">
              <div className="group-header near-due">
                ⚠️ 临期提醒（72小时内） ({nearDueList.length}) - 请尽快处理
              </div>
              {renderTable(nearDueList)}
            </div>
          )}

          {normalList.length > 0 && (
            <div className="group-section">
              <div className="group-header normal">
                📋 处理中 ({normalList.length})
              </div>
              {renderTable(normalList)}
            </div>
          )}

          {doneList.length > 0 && (
            <div className="group-section">
              <div className="group-header done">
                ✅ 已完成归档 ({doneList.length})
              </div>
              {renderTable(doneList)}
            </div>
          )}

          {reviews.length === 0 && (
            <div className="empty-state">暂无符合条件的审核单</div>
          )}
        </>
      )}
    </div>
  )
}
