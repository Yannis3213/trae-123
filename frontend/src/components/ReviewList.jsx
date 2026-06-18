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

function formatDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

function getDaysLeft(dueDate) {
  const due = new Date(dueDate)
  const now = new Date()
  const diff = Math.ceil((due - now) / (1000 * 60 * 60 * 24))
  return diff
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
              <th>司机档案号</th>
              <th>车牌号</th>
              <th>联系电话</th>
              <th>状态</th>
              <th>异常标记</th>
              <th>证照审核</th>
              <th>派车限制</th>
              <th>当前处理人</th>
              <th>截止日期</th>
              <th>剩余天数</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const days = getDaysLeft(r.due_date)
              return (
                <tr key={r.id}>
                  <td style={{ fontFamily: 'monospace', color: '#3b82f6' }}>{r.review_no}</td>
                  <td><strong>{r.driver_name}</strong></td>
                  <td style={{ fontFamily: 'monospace' }}>{r.driver_id}</td>
                  <td>{r.vehicle_plate || '-'}</td>
                  <td>{r.phone || '-'}</td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status}</span>
                  </td>
                  <td>
                    <span className={`badge ${EXCEPTION_BADGE[r.exception]}`}>{r.exception}</span>
                  </td>
                  <td>{r.license_status}</td>
                  <td>{r.dispatch_limit}</td>
                  <td>{r.current_handler || '-'}</td>
                  <td>{formatDate(r.due_date)}</td>
                  <td style={{
                    color: r.is_overdue ? '#ef4444' : r.is_near_due ? '#f59e0b' : '#10b981',
                    fontWeight: 600,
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
