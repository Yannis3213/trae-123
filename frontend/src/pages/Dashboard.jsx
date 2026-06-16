import { useState, useEffect } from 'preact/hooks'
import { api } from '../services/api.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Link } from 'preact-router'

export default function Dashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadStats()
  }, [])

  const loadStats = async () => {
    setLoading(true)
    const res = await api.getDashboardStats()
    if (res.code === 0) {
      setStats(res.data)
    }
    setLoading(false)
  }

  const getRoleBusinessLine = () => {
    switch (user?.role) {
      case 'inquiry_registrar':
        return { name: '询价单登记', color: '#1890ff' }
      case 'inquiry_supervisor':
        return { name: '过程核验', color: '#52c41a' }
      case 'b2b_reviewer':
        return { name: '复核归档', color: '#faad14' }
      default:
        return { name: '未知', color: '#999' }
    }
  }

  const businessLine = getRoleBusinessLine()

  const statCards = stats ? [
    { label: '我的待办', value: stats.pending_count + stats.handling_count + stats.review_count, color: '#1890ff', link: '/inquiry-orders' },
    { label: '临期询价单', value: stats.expiring_count, color: '#faad14', link: '/inquiry-orders?status=expiring' },
    { label: '逾期询价单', value: stats.overdue_count, color: '#ff4d4f', link: '/inquiry-orders?status=overdue' },
    { label: '异常询价单', value: stats.exception_count, color: '#722ed1', link: '/inquiry-orders?exception=1' },
  ] : []

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>加载中...</div>
  }

  return (
    <div className="dashboard">
      <div className="welcome-banner">
        <div>
          <h2>欢迎回来，{user?.name}</h2>
          <p>您当前的角色是 <span className="role-tag" style={{ color: businessLine.color }}>{user?.role_name}</span></p>
          <p style={{ marginTop: '8px', fontSize: '13px', color: '#6b7280' }}>
            业务线：<strong style={{ color: businessLine.color }}>{businessLine.name}</strong>
          </p>
        </div>
        <div className="banner-icon">
          <div style={{ fontSize: '48px' }}>📋</div>
        </div>
      </div>

      <div className="stats-grid">
        {statCards.map((card, idx) => (
          <Link key={idx} href={card.link} className="stat-card">
            <div className="stat-value" style={{ color: card.color }}>{card.value}</div>
            <div className="stat-label">{card.label}</div>
            <div className="stat-arrow">→ 查看详情</div>
          </Link>
        ))}
      </div>

      <div className="section-title">责任链说明</div>
      <div className="responsibility-chain">
        <div className="chain-step">
          <div className="step-no" style={{ background: '#1890ff' }}>1</div>
          <div className="step-content">
            <div className="step-title">询价登记员</div>
            <div className="step-desc">负责询价单登记、补正材料</div>
            <div className="step-action">动作：补正</div>
          </div>
        </div>
        <div className="chain-arrow">→</div>
        <div className="chain-step">
          <div className="step-no" style={{ background: '#52c41a' }}>2</div>
          <div className="step-content">
            <div className="step-title">询价审核主管</div>
            <div className="step-desc">负责询价单过程核验、办理</div>
            <div className="step-action">动作：办理</div>
          </div>
        </div>
        <div className="chain-arrow">→</div>
        <div className="chain-step">
          <div className="step-no" style={{ background: '#faad14' }}>3</div>
          <div className="step-content">
            <div className="step-title">B2B批发平台复核负责人</div>
            <div className="step-desc">负责询价单复核、归档</div>
            <div className="step-action">动作：归档</div>
          </div>
        </div>
      </div>

      <div className="section-title">异常类型说明</div>
      <div className="exception-types">
        <div className="exception-item">
          <span className="exception-tag tag-missing">缺材料</span>
          <span>缺少必要的证明材料或资质文件</span>
        </div>
        <div className="exception-item">
          <span className="exception-tag tag-overdue">逾期</span>
          <span>超过办理期限未处理的询价单</span>
        </div>
        <div className="exception-item">
          <span className="exception-tag tag-returned">退回</span>
          <span>审核或复核时被退回补正的询价单</span>
        </div>
        <div className="exception-item">
          <span className="exception-tag tag-concurrent">并发冲突</span>
          <span>多人同时操作导致的数据版本冲突</span>
        </div>
      </div>

      <style jsx>{`
        .dashboard {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .welcome-banner {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: #fff;
          padding: 28px 32px;
          border-radius: 10px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .welcome-banner h2 {
          font-size: 22px;
          margin-bottom: 8px;
        }
        .welcome-banner p {
          font-size: 14px;
          opacity: 0.9;
        }
        .role-tag {
          font-weight: 600;
        }
        .banner-icon {
          opacity: 0.9;
        }
        .stats-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 16px;
        }
        .stat-card {
          background: #fff;
          padding: 20px;
          border-radius: 10px;
          border: 1px solid #e5e7eb;
          display: block;
          transition: all 0.2s;
        }
        .stat-card:hover {
          box-shadow: 0 4px 12px rgba(0,0,0,0.08);
          transform: translateY(-2px);
        }
        .stat-value {
          font-size: 28px;
          font-weight: 600;
          margin-bottom: 6px;
        }
        .stat-label {
          font-size: 13px;
          color: #6b7280;
          margin-bottom: 10px;
        }
        .stat-arrow {
          font-size: 12px;
          color: #1890ff;
        }
        .section-title {
          font-size: 16px;
          font-weight: 600;
          margin-top: 12px;
          margin-bottom: 4px;
        }
        .responsibility-chain {
          background: #fff;
          padding: 24px;
          border-radius: 10px;
          border: 1px solid #e5e7eb;
          display: flex;
          align-items: center;
          justify-content: space-around;
          gap: 12px;
        }
        .chain-step {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          flex: 1;
        }
        .step-no {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 600;
          flex-shrink: 0;
        }
        .step-title {
          font-size: 14px;
          font-weight: 600;
          margin-bottom: 4px;
        }
        .step-desc {
          font-size: 12px;
          color: #6b7280;
          margin-bottom: 6px;
        }
        .step-action {
          font-size: 12px;
          color: #1890ff;
        }
        .chain-arrow {
          font-size: 20px;
          color: #d1d5db;
          flex-shrink: 0;
        }
        .exception-types {
          background: #fff;
          padding: 20px 24px;
          border-radius: 10px;
          border: 1px solid #e5e7eb;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .exception-item {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 13px;
          color: #4b5563;
        }
        .exception-tag {
          padding: 3px 10px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: 500;
        }
        .tag-missing { background: #fef3c7; color: #d97706; }
        .tag-overdue { background: #fee2e2; color: #dc2626; }
        .tag-returned { background: #e0e7ff; color: #4f46e5; }
        .tag-concurrent { background: #f3e8ff; color: #7c3aed; }
      `}</style>
    </div>
  )
}
