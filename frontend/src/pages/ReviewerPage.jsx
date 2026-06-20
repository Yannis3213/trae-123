import { useState, useEffect } from 'react'
import { getRoleApi } from '../api/client'
import WarningDetail from '../components/WarningDetail'
import BatchLedgerPage from '../components/BatchLedgerPage'
import DuplicateInterceptionPage from '../components/DuplicateInterceptionPage'

const ROLE = 'reviewer'

function ReviewerPage() {
  const api = getRoleApi(ROLE)
  const [warnings, setWarnings] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [stats, setStats] = useState({})
  const [view, setView] = useState('pending_review')
  const [keyword, setKeyword] = useState('')
  const [activeModule, setActiveModule] = useState('warnings')

  const loadData = () => {
    const params = { view }
    if (keyword) params.keyword = keyword

    api.getStatistics().then(setStats).catch(console.error)
    api.listWarnings(params).then(setWarnings).catch(console.error)
  }

  useEffect(() => {
    loadData()
  }, [view, keyword])

  useEffect(() => {
    const timer = setInterval(loadData, 30000)
    return () => clearInterval(timer)
  }, [])

  const handleUpdated = () => {
    loadData()
  }

  const pendingReviewList = warnings.filter(w => w.status === 'processing' && w.current_queue === 'funds_manager')
  const closedList = warnings.filter(w => w.status === 'closed')

  return (
    <div>
      <div className="role-banner">
        <div className="role-info">
          <div className="role-icon">✅</div>
          <div>
            <div className="role-title">供应链金融平台复核负责人工作台</div>
            <div className="role-desc">负责风险预警单复核、归档和最终收口</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <span className="section-badge warning">待复核 {stats.pending_review || 0}</span>
          <span className="section-badge success">今日归档 {stats.today_closed || 0}</span>
        </div>
      </div>

      <div className="module-tabs" style={{ background: 'white', borderBottom: '1px solid #e5e7eb', marginBottom: '20px' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', gap: '4px' }}>
          {[
            { key: 'warnings', label: '📋 预警单管理' },
            { key: 'batch-ledger', label: '📊 批次台账' },
            { key: 'duplicate-interception', label: '🚫 重复回填拦截' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveModule(tab.key)}
              className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeModule === tab.key ? 'border-blue-500 text-blue-600 bg-blue-50' : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeModule === 'warnings' && (
        <>
          <div className="stats-row">
        <div className="stat-card warning">
          <div className="stat-value">{stats.pending_review || 0}</div>
          <div className="stat-label">待复核</div>
        </div>
        <div className="stat-card success">
          <div className="stat-value">{stats.today_closed || 0}</div>
          <div className="stat-label">今日归档</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.total_closed || 0}</div>
          <div className="stat-label">累计归档</div>
        </div>
        <div className="stat-card danger">
          <div className="stat-value">{stats.overdue || 0}</div>
          <div className="stat-label">待复核逾期</div>
        </div>
      </div>

      <div className="filter-bar">
        <input
          type="text"
          placeholder="搜索预警单号、客户名称..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <div className="queue-tabs" style={{ marginBottom: 0 }}>
          <div className={`queue-tab ${view === 'pending_review' ? 'active' : ''}`} onClick={() => setView('pending_review')}>
            待复核 <span className="count">{stats.pending_review || 0}</span>
          </div>
          <div className={`queue-tab ${view === 'archived' ? 'active' : ''}`} onClick={() => setView('archived')}>
            已归档 <span className="count">{stats.total_closed || 0}</span>
          </div>
          <div className={`queue-tab ${view === 'all' ? 'active' : ''}`} onClick={() => setView('all')}>
            全部 <span className="count">{warnings.length}</span>
          </div>
        </div>
      </div>

      <div className="work-area">
        <div className="work-section">
          <div className="work-section-header">
            <h3>🔍 风险预警单登记</h3>
            <span className="section-badge">来源追踪</span>
          </div>
          <div className="work-section-body">
            {warnings.slice(0, 5).map((w) => (
              <div
                key={w.id}
                className={`warning-card ${selectedId === w.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(w.id)}
              >
                <div className="warning-card-title">{w.warning_no}</div>
                <div className="warning-card-meta">
                  <span style={{ fontSize: '12px' }}>{w.customer_name}</span>
                </div>
                <div style={{ marginTop: '4px', fontSize: '11px', color: '#6b7280' }}>
                  批次: {w.batch_no} | 来源: {w.source_display}
                </div>
              </div>
            ))}
            {warnings.length === 0 && <div className="empty-state">暂无数据</div>}
          </div>
        </div>

        <div className="work-section">
          <div className="work-section-header">
            <h3>⚙️ 过程核验</h3>
            <span className="section-badge">{pendingReviewList.length} 待复核</span>
          </div>
          <div className="work-section-body">
            {pendingReviewList.map((w) => (
              <div
                key={w.id}
                className={`warning-card ${selectedId === w.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(w.id)}
              >
                <div className="warning-card-title">{w.warning_no} - {w.customer_name}</div>
                <div className="warning-card-meta">
                  <span className="status-badge processing">待复核</span>
                  <span>{w.warning_type}</span>
                </div>
                {w.is_overdue && (
                  <div style={{ marginTop: '4px' }}>
                    <span className="tag danger">已逾期</span>
                  </div>
                )}
                {w.has_status_conflict && (
                  <div style={{ marginTop: '4px' }}>
                    <span className="tag warning">状态冲突</span>
                  </div>
                )}
              </div>
            ))}
            {pendingReviewList.length === 0 && <div className="empty-state">暂无待复核数据</div>}
          </div>
        </div>

        <div className="work-section">
          <div className="work-section-header">
            <h3>📁 复核归档</h3>
            <span className="section-badge success">{closedList.length} 已归档</span>
          </div>
          <div className="work-section-body">
            {closedList.slice(0, 5).map((w) => (
              <div
                key={w.id}
                className={`warning-card ${selectedId === w.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(w.id)}
              >
                <div className="warning-card-title">{w.warning_no} - {w.customer_name}</div>
                <div className="warning-card-meta">
                  <span className="status-badge closed">已归档</span>
                  <span style={{ fontSize: '12px' }}>{w.closed_by}</span>
                </div>
                <div style={{ marginTop: '4px', fontSize: '11px', color: '#6b7280' }}>
                  归档时间: {new Date(w.closed_at).toLocaleDateString()}
                </div>
              </div>
            ))}
            {closedList.length === 0 && <div className="empty-state">暂无已归档数据</div>}
          </div>
        </div>
      </div>

      <div className="detail-panel" style={{ marginTop: '16px' }}>
        <div className="detail-header">
          <h3>风险预警单列表</h3>
          <div style={{ fontSize: '13px', color: '#6b7280' }}>共 {warnings.length} 条记录</div>
        </div>
        <div style={{ padding: '0 20px 20px' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>预警单号</th>
                <th>客户名称</th>
                <th>预警类型</th>
                <th>状态</th>
                <th>当前队列</th>
                <th>来源</th>
                <th>批次</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {warnings.map((w) => (
                <tr key={w.id}>
                  <td style={{ fontWeight: 500 }}>{w.warning_no}</td>
                  <td>{w.customer_name}</td>
                  <td>{w.warning_type}</td>
                  <td>
                    <span className={`status-badge ${w.status === 'closed' ? 'closed' : w.status === 'pending_dispatch' ? 'pending' : 'processing'} ${w.is_overdue ? 'overdue' : ''}`}>
                      {w.is_overdue ? '已逾期' : w.status_display}
                    </span>
                  </td>
                  <td>{w.current_queue_display}</td>
                  <td>{w.source_display}</td>
                  <td style={{ fontSize: '12px', color: '#6b7280' }}>{w.batch_no}</td>
                  <td style={{ fontSize: '12px', color: '#6b7280' }}>
                    {new Date(w.created_at).toLocaleDateString()}
                  </td>
                  <td>
                    <button className="link-btn" onClick={() => setSelectedId(w.id)}>查看详情</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {activeModule === 'batch-ledger' && (
        <BatchLedgerPage
          role={ROLE}
          onSelectWarning={(id) => {
            setSelectedId(id)
            setActiveModule('warnings')
          }}
        />
      )}

      {activeModule === 'duplicate-interception' && (
        <DuplicateInterceptionPage
          role={ROLE}
          onSelectWarning={(id) => {
            setSelectedId(id)
            setActiveModule('warnings')
          }}
        />
      )}

      {selectedId && (
        <WarningDetail
          warningId={selectedId}
          role={ROLE}
          onClose={() => setSelectedId(null)}
          onUpdated={handleUpdated}
        />
      )}
    </div>
  )
}

export default ReviewerPage
