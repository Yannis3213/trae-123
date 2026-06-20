import { useState, useEffect } from 'react'
import { getRoleApi } from '../api/client'
import WarningDetail from '../components/WarningDetail'
import BatchLedgerPage from '../components/BatchLedgerPage'
import DuplicateInterceptionPage from '../components/DuplicateInterceptionPage'

const ROLE = 'auditor'

function AuditorPage() {
  const api = getRoleApi(ROLE)
  const [warnings, setWarnings] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [stats, setStats] = useState({})
  const [queueFilter, setQueueFilter] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [activeModule, setActiveModule] = useState('warnings')

  const loadData = () => {
    const params = {}
    if (queueFilter !== 'all') params.queue = queueFilter
    if (keyword) params.keyword = keyword

    api.getStatistics().then(setStats).catch(console.error)
    api.listWarnings(params).then(setWarnings).catch(console.error)
  }

  useEffect(() => {
    loadData()
  }, [queueFilter, keyword])

  useEffect(() => {
    const timer = setInterval(loadData, 30000)
    return () => clearInterval(timer)
  }, [])

  const handleUpdated = () => {
    loadData()
  }

  const customerOpsList = warnings.filter(w => w.current_queue === 'customer_ops')
  const riskControlList = warnings.filter(w => w.current_queue === 'risk_control')
  const fundsManagerList = warnings.filter(w => w.current_queue === 'funds_manager')

  return (
    <div>
      <div className="role-banner">
        <div className="role-info">
          <div className="role-icon">🔍</div>
          <div>
            <div className="role-title">风险预警审核主管工作台</div>
            <div className="role-desc">负责风险预警单派发、审核办理、异常处理和队列调度</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <span className="section-badge warning">待派发 {stats.total_pending || 0}</span>
          <span className="section-badge">处理中 {stats.total_processing || 0}</span>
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
        <div className="stat-card">
          <div className="stat-value">{stats.customer_ops || 0}</div>
          <div className="stat-label">客户运营补齐材料</div>
        </div>
        <div className="stat-card warning">
          <div className="stat-value">{stats.risk_control || 0}</div>
          <div className="stat-label">风控审核办理</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.funds_manager || 0}</div>
          <div className="stat-label">资金经理收口</div>
        </div>
        <div className="stat-card danger">
          <div className="stat-value">{stats.overdue || 0}</div>
          <div className="stat-label">已逾期</div>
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
          <div className={`queue-tab ${queueFilter === 'all' ? 'active' : ''}`} onClick={() => setQueueFilter('all')}>
            全部队列 <span className="count">{warnings.length}</span>
          </div>
          <div className={`queue-tab ${queueFilter === 'customer_ops' ? 'active' : ''}`} onClick={() => setQueueFilter('customer_ops')}>
            客户运营 <span className="count">{customerOpsList.length}</span>
          </div>
          <div className={`queue-tab ${queueFilter === 'risk_control' ? 'active' : ''}`} onClick={() => setQueueFilter('risk_control')}>
            风控审核 <span className="count">{riskControlList.length}</span>
          </div>
          <div className={`queue-tab ${queueFilter === 'funds_manager' ? 'active' : ''}`} onClick={() => setQueueFilter('funds_manager')}>
            资金经理 <span className="count">{fundsManagerList.length}</span>
          </div>
        </div>
      </div>

      <div className="work-area">
        <div className="work-section">
          <div className="work-section-header">
            <h3>📥 待派发</h3>
            <span className="section-badge warning">{stats.total_pending || 0} 条</span>
          </div>
          <div className="work-section-body">
            {warnings.filter(w => w.status === 'pending_dispatch').length === 0 && (
              <div className="empty-state">暂无待派发数据</div>
            )}
            {warnings.filter(w => w.status === 'pending_dispatch').map((w) => (
              <div
                key={w.id}
                className={`warning-card ${selectedId === w.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(w.id)}
              >
                <div className="warning-card-title">{w.warning_no} - {w.customer_name}</div>
                <div className="warning-card-meta">
                  <span className="status-badge pending">待派发</span>
                  <span>{w.current_queue_display}</span>
                </div>
                <div style={{ marginTop: '6px', fontSize: '12px', color: '#6b7280' }}>
                  {w.warning_type}
                </div>
                {w.has_material_missing && (
                  <div style={{ marginTop: '4px' }}>
                    <span className="tag warning">缺材料</span>
                  </div>
                )}
                {w.is_returned && (
                  <div style={{ marginTop: '4px' }}>
                    <span className="tag danger">退回补正</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="work-section">
          <div className="work-section-header">
            <h3>🔄 处理中</h3>
            <span className="section-badge">{stats.total_processing || 0} 条</span>
          </div>
          <div className="work-section-body">
            {warnings.filter(w => w.status === 'processing').length === 0 && (
              <div className="empty-state">暂无处理中数据</div>
            )}
            {warnings.filter(w => w.status === 'processing').map((w) => (
              <div
                key={w.id}
                className={`warning-card ${selectedId === w.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(w.id)}
              >
                <div className="warning-card-title">{w.warning_no} - {w.customer_name}</div>
                <div className="warning-card-meta">
                  <span className="status-badge processing">处理中</span>
                  <span>{w.current_queue_display}</span>
                </div>
                <div style={{ marginTop: '6px', fontSize: '12px', color: '#6b7280' }}>
                  {w.warning_type}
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
          </div>
        </div>

        <div className="work-section">
          <div className="work-section-header">
            <h3>⚠️ 异常预警</h3>
            <span className="section-badge danger">
              {(stats.material_missing || 0) + (stats.overdue || 0) + (stats.status_conflict || 0)} 条
            </span>
          </div>
          <div className="work-section-body">
            {warnings.filter(w => w.is_overdue || w.has_material_missing || w.has_status_conflict || w.is_returned).length === 0 && (
              <div className="empty-state">暂无异常数据</div>
            )}
            {warnings.filter(w => w.is_overdue || w.has_material_missing || w.has_status_conflict || w.is_returned).map((w) => (
              <div
                key={w.id}
                className={`warning-card ${selectedId === w.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(w.id)}
              >
                <div className="warning-card-title">{w.warning_no} - {w.customer_name}</div>
                <div className="warning-card-meta">
                  <span className={`status-badge ${w.is_overdue ? 'overdue' : w.status === 'pending_dispatch' ? 'pending' : 'processing'}`}>
                    {w.is_overdue ? '已逾期' : w.status_display}
                  </span>
                  <span>{w.current_queue_display}</span>
                </div>
                <div style={{ marginTop: '6px' }}>
                  {w.is_overdue && <span className="tag danger">逾期</span>}
                  {w.has_material_missing && <span className="tag warning">缺材料</span>}
                  {w.has_status_conflict && <span className="tag info">状态冲突</span>}
                  {w.is_returned && <span className="tag danger">退回</span>}
                </div>
              </div>
            ))}
          </div>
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

export default AuditorPage
