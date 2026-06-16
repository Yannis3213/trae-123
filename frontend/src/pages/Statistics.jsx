import { useState, useEffect } from 'react'
import { getStatsOverview, getStatsByStatus, getStatsByMonth } from '../api/client'
import './Statistics.css'

const STATUS_MAP = {
  draft: '草稿',
  pending_review: '待复核',
  archived: '已归档',
}

const STATUS_COLORS = {
  draft: '#9e9e9e',
  pending_review: '#ff9800',
  archived: '#4caf50',
}

export default function Statistics() {
  const [overview, setOverview] = useState({})
  const [byStatus, setByStatus] = useState([])
  const [byMonth, setByMonth] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([getStatsOverview(), getStatsByStatus(), getStatsByMonth()])
      .then(([o, s, m]) => {
        setOverview(o || {})
        setByStatus(s || [])
        setByMonth(m || [])
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="loading">加载中...</div>

  const totalOrders = overview.total_orders || 0
  const maxStatus = Math.max(...byStatus.map((s) => s.count), 1)
  const maxMonth = Math.max(...byMonth.map((m) => m.count), 1)

  return (
    <div className="statistics">
      <h2>统计概览</h2>

      <div className="stats-overview">
        <div className="stat-card">
          <div className="stat-value">{overview.total_orders || 0}</div>
          <div className="stat-label">加工单总数</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{overview.draft_count || 0}</div>
          <div className="stat-label">草稿</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{overview.pending_review_count || 0}</div>
          <div className="stat-label">待复核</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{overview.archived_count || 0}</div>
          <div className="stat-label">已归档</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: '#f44336' }}>{overview.overdue_count || 0}</div>
          <div className="stat-label">逾期</div>
        </div>
      </div>

      <div className="status-distribution card">
        <h3 style={{ marginBottom: 16, fontSize: 16 }}>状态分布</h3>
        {byStatus.length === 0 ? (
          <div className="empty-state">暂无数据</div>
        ) : (
          byStatus.map((s) => (
            <div key={s.status} className="dist-item">
              <span className="dist-label">{STATUS_MAP[s.status] || s.status}</span>
              <div className="dist-bar">
                <div
                  className="dist-bar-fill"
                  style={{
                    width: `${(s.count / maxStatus) * 100}%`,
                    background: STATUS_COLORS[s.status] || '#1a73e8',
                  }}
                />
              </div>
              <span className="dist-count">{s.count}</span>
            </div>
          ))
        )}
      </div>

      <div className="monthly-chart card">
        <h3 style={{ marginBottom: 16, fontSize: 16 }}>月度趋势</h3>
        {byMonth.length === 0 ? (
          <div className="empty-state">暂无数据</div>
        ) : (
          byMonth.map((m) => (
            <div key={m.month} className="month-row">
              <span className="month-label">{m.month}</span>
              <div className="month-bar">
                <div
                  className="month-bar-fill"
                  style={{ width: `${(m.count / maxMonth) * 100}%` }}
                />
              </div>
              <span className="month-count">{m.count}</span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
