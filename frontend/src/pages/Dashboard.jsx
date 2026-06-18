import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api.js'
import ReviewList from '../components/ReviewList.jsx'
import ReviewDetail from '../components/ReviewDetail.jsx'
import CreateReview from '../components/CreateReview.jsx'

const ROLE_NAMES = {
  customer_service: '客服专员',
  dispatcher: '调度主管',
  operations: '运营经理',
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [activeTab, setActiveTab] = useState('list')
  const [reviews, setReviews] = useState([])
  const [stats, setStats] = useState({})
  const [selectedReview, setSelectedReview] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const [filters, setFilters] = useState({ status: '', exception: '', driver_keyword: '' })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('user')
    if (!saved) {
      navigate('/login')
      return
    }
    setUser(JSON.parse(saved))
  }, [navigate])

  useEffect(() => {
    if (user) {
      loadData()
    }
  }, [user, filters, activeTab])

  const loadData = async () => {
    setLoading(true)
    try {
      const [reviewsRes, statsRes] = await Promise.all([
        api.getReviews({ ...filters, role: user.role }),
        api.getStats(),
      ])
      setReviews(reviewsRes.data.data)
      setStats(statsRes.data)
    } catch (err) {
      console.error(err)
    }
    setLoading(false)
  }

  const handleLogout = () => {
    localStorage.removeItem('user')
    navigate('/login')
  }

  const refreshDetail = async () => {
    if (selectedReview) {
      try {
        const res = await api.getReview(selectedReview.id)
        setSelectedReview(res.data)
      } catch (err) {
        console.error(err)
      }
    }
    loadData()
  }

  if (!user) return null

  const canCreate = user.role === 'customer_service'

  return (
    <div className="app-layout">
      <div className="sidebar" style={{ position: 'relative', minHeight: '100vh' }}>
        <div className="sidebar-title">
          货运物流公司<br />司机审核单系统
        </div>
        <div className="sidebar-user">
          <div className="name">{user.name}</div>
          <div className="role">{ROLE_NAMES[user.role]}</div>
        </div>
        <ul className="sidebar-nav">
          <li
            className={activeTab === 'list' ? 'active' : ''}
            onClick={() => setActiveTab('list')}
          >
            📋 审核单台账
          </li>
          {canCreate && (
            <li
              className={activeTab === 'create' ? 'active' : ''}
              onClick={() => setShowCreate(true)}
            >
              ➕ 新建审核单
            </li>
          )}
          <li
            className={activeTab === 'stats' ? 'active' : ''}
            onClick={() => setActiveTab('stats')}
          >
            📊 数据统计
          </li>
        </ul>
        <div className="sidebar-logout" onClick={handleLogout}>
          🚪 退出登录
        </div>
      </div>

      <div className="main-content">
        <div className="page-header">
          <h1>
            {activeTab === 'list' && '司机审核单台账'}
            {activeTab === 'stats' && '数据统计概览'}
          </h1>
          {canCreate && activeTab === 'list' && (
            <button className="btn btn-primary" style={{ width: 'auto' }} onClick={() => setShowCreate(true)}>
              + 新建审核单
            </button>
          )}
        </div>

        <div className="stats-grid">
          <div className="stat-card pending">
            <div className="label">待审核</div>
            <div className="value">{stats.pending || 0}</div>
          </div>
          <div className="stat-card" style={{ color: '#10b981' }}>
            <div className="label">审核通过</div>
            <div className="value" style={{ color: '#10b981' }}>{stats.approved || 0}</div>
          </div>
          <div className="stat-card">
            <div className="label">已同步</div>
            <div className="value" style={{ color: '#6366f1' }}>{stats.synced || 0}</div>
          </div>
          <div className="stat-card overdue">
            <div className="label">逾期</div>
            <div className="value">{stats.overdue || 0}</div>
          </div>
          <div className="stat-card near-due">
            <div className="label">临期（72h内）</div>
            <div className="value">{stats.near_due || 0}</div>
          </div>
          <div className="stat-card">
            <div className="label">缺材料</div>
            <div className="value" style={{ color: '#f59e0b' }}>{stats.missing_docs || 0}</div>
          </div>
          <div className="stat-card">
            <div className="label">退回补正</div>
            <div className="value" style={{ color: '#ec4899' }}>{stats.returned || 0}</div>
          </div>
          <div className="stat-card">
            <div className="label">总计</div>
            <div className="value">{stats.total || 0}</div>
          </div>
        </div>

        {activeTab === 'list' && (
          <ReviewList
            reviews={reviews}
            filters={filters}
            setFilters={setFilters}
            onSelect={setSelectedReview}
            user={user}
            loading={loading}
            onRefresh={loadData}
          />
        )}

        {activeTab === 'stats' && (
          <div className="group-section">
            <div className="group-header normal">
              说明
            </div>
            <div style={{ padding: '24px', fontSize: '14px', lineHeight: 1.8 }}>
              <p><strong>月底集中处理司机审核单系统</strong>用于集中管控司机证照审核流程，确保证照审核逾期不影响派车。</p>
              <p style={{ marginTop: '12px' }}><strong>流转流程：</strong></p>
              <ol style={{ marginLeft: '24px', marginTop: '8px' }}>
                <li>客服专员 → 登记司机审核单，提交至调度主管</li>
                <li>调度主管 → 过程核验（证照、派车限制），通过则流转运营经理，异常则退回补正</li>
                <li>运营经理 → 复核归档，确认后标记「已同步」至派车系统</li>
              </ol>
              <p style={{ marginTop: '12px' }}><strong>状态说明：</strong></p>
              <ul style={{ marginLeft: '24px', marginTop: '8px' }}>
                <li><span className="badge badge-pending">待审核</span> - 客服已提交，等待调度核验</li>
                <li><span className="badge badge-approved">审核通过</span> - 调度核验通过，等待运营确认</li>
                <li><span className="badge badge-synced">已同步</span> - 运营已确认并同步至派车系统</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {selectedReview && (
        <ReviewDetail
          review={selectedReview}
          onClose={() => setSelectedReview(null)}
          user={user}
          onUpdate={refreshDetail}
        />
      )}

      {showCreate && (
        <CreateReview
          onClose={() => setShowCreate(false)}
          user={user}
          onCreated={() => { setShowCreate(false); loadData() }}
        />
      )}
    </div>
  )
}
