import { useState, useEffect } from 'react'
import { getRoleApi } from '../api/client'
import WarningDetail from '../components/WarningDetail'
import CreateWarningModal from '../components/CreateWarningModal'
import BatchLedgerPage from '../components/BatchLedgerPage'
import DuplicateInterceptionPage from '../components/DuplicateInterceptionPage'

const ROLE = 'registrar'

function RegistrarPage() {
  const api = getRoleApi(ROLE)
  const [warnings, setWarnings] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [stats, setStats] = useState({})
  const [filter, setFilter] = useState('all')
  const [showCreate, setShowCreate] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [activeModule, setActiveModule] = useState('warnings')

  const loadData = () => {
    const params = {}
    if (filter === 'returned') params.is_returned = true
    if (filter === 'pending') params.status = 'pending_dispatch'
    if (keyword) params.keyword = keyword

    api.getStatistics().then(setStats).catch(console.error)
    api.listWarnings(params).then(setWarnings).catch(console.error)
  }

  useEffect(() => {
    loadData()
  }, [filter, keyword])

  useEffect(() => {
    const timer = setInterval(loadData, 30000)
    return () => clearInterval(timer)
  }, [])

  const handleCreated = () => {
    setShowCreate(false)
    loadData()
  }

  const handleUpdated = () => {
    loadData()
  }

  const pendingList = warnings.filter(w => w.status === 'pending_dispatch')
  const returnedList = warnings.filter(w => w.is_returned)
  const processingList = warnings.filter(w => w.status === 'processing')

  return (
    <div>
      <div className="role-banner">
      <div className="role-info">
        <div className="role-icon">📝</div>
        <div>
          <div className="role-title">风险预警登记员工作台</div>
          <div className="role-desc">负责风险预警单发起、补录和补正，客户运营补齐材料</div>
        </div>
      </div>
      <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
        + 新建预警单
      </button>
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
          <div className="stat-value">{stats.total || 0}</div>
          <div className="stat-label">预警单总数</div>
        </div>
        <div className="stat-card warning">
          <div className="stat-value">{stats.pending_dispatch || 0}</div>
          <div className="stat-label">待派发</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.processing || 0}</div>
          <div className="stat-label">处理中</div>
        </div>
        <div className="stat-card danger">
          <div className="stat-value">{stats.returned || 0}</div>
          <div className="stat-label">退回补正</div>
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
          <div className={`queue-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>全部 <span className="count">{warnings.length}</span></div>
          <div className={`queue-tab ${filter === 'pending' ? 'active' : ''}`} onClick={() => setFilter('pending')}>待派发 <span className="count">{stats.pending_dispatch || 0}</span></div>
          <div className={`queue-tab ${filter === 'returned' ? 'active' : ''}`} onClick={() => setFilter('returned')}>退回补正 <span className="count">{stats.returned || 0}</span></div>
        </div>
      </div>

      <div className="work-area">
        <div className="work-section">
          <div className="work-section-header">
            <h3>📋 待登记预警单</h3>
            <span className="section-badge">{pendingList.length} 条</span>
          </div>
          <div className="work-section-body">
            {pendingList.length === 0 && <div className="empty-state">暂无待登记数据</div>}
            {pendingList.map((w) => (
              <div
                key={w.id}
                className={`warning-card ${selectedId === w.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(w.id)}
              >
                <div className="warning-card-title">{w.warning_no} - {w.customer_name}</div>
                <div className="warning-card-meta">
                  <span className="status-badge pending">待派发</span>
                  <span>{w.warning_type}</span>
                </div>
                {w.is_returned && (
                  <div style={{ marginTop: '6px' }}>
                    <span className="tag danger">退回补正</span>
                  </div>
                )}
                {w.has_material_missing && (
                  <div style={{ marginTop: '4px' }}>
                    <span className="tag warning">缺材料</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="work-section">
          <div className="work-section-header">
            <h3>🔄 处理中</h3>
            <span className="section-badge">{processingList.length} 条</span>
          </div>
          <div className="work-section-body">
            {processingList.length === 0 && <div className="empty-state">暂无处理中数据</div>}
            {processingList.map((w) => (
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
                {w.is_overdue && (
                  <div style={{ marginTop: '6px' }}>
                  <span className="tag danger">已逾期</span>
                </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="work-section">
          <div className="work-section-header">
            <h3>🔙 退回补正</h3>
            <span className="section-badge danger">{returnedList.length} 条</span>
          </div>
          <div className="work-section-body">
            {returnedList.length === 0 && <div className="empty-state">暂无退回补正数据</div>}
            {returnedList.map((w) => (
              <div
                key={w.id}
                className={`warning-card ${selectedId === w.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(w.id)}
              >
                <div className="warning-card-title">{w.warning_no} - {w.customer_name}</div>
                <div className="warning-card-meta">
                  <span className="status-badge returned">退回补正</span>
                  <span>{w.warning_type}</span>
                </div>
                <div style={{ fontSize: '12px', color: '#dc2626', marginTop: '6px' }}>
                  {w.exception_reason}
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

      {showCreate && (
        <CreateWarningModal
          role={ROLE}
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  )
}

export default RegistrarPage
