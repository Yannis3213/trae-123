import { useAuth } from '../context/AuthContext.jsx'
import { route, Link } from 'preact-router'
import { useState } from 'preact/hooks'

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const [active, setActive] = useState('dashboard')

  const handleLogout = () => {
    logout()
    route('/login', true)
  }

  const navItems = [
    { key: 'dashboard', label: '工作台', path: '/' },
    { key: 'inquiry-orders', label: '询价单管理', path: '/inquiry-orders' },
    { key: 'audit-trail', label: '审计轨迹', path: '/audit-trail' },
  ]

  const getRoleBadgeClass = (role) => {
    switch (role) {
      case 'inquiry_registrar': return 'badge-registrar'
      case 'inquiry_supervisor': return 'badge-supervisor'
      case 'b2b_reviewer': return 'badge-reviewer'
      default: return ''
    }
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon">B2B</div>
          <div className="logo-text">月底集中处理询价单</div>
        </div>
        <nav className="nav">
          {navItems.map(item => (
            <Link
              key={item.key}
              href={item.path}
              className={`nav-item ${active === item.key ? 'active' : ''}`}
              onClick={() => setActive(item.key)}
            >
              <span className="nav-icon">●</span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="business-line-title">业务线</div>
          <div className="business-lines">
            <div className="business-line-item">
              <span className="dot dot-registration"></span>
              <span>询价单登记</span>
            </div>
            <div className="business-line-item">
              <span className="dot dot-verification"></span>
              <span>过程核验</span>
            </div>
            <div className="business-line-item">
              <span className="dot dot-review"></span>
              <span>复核归档</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="header">
          <div className="header-left">
            <span className="page-title">B2B批发平台-月底集中处理询价单系统</span>
          </div>
          <div className="header-right">
            <span className={`role-badge ${getRoleBadgeClass(user?.role)}`}>
              {user?.role_name}
            </span>
            <span className="user-name">{user?.name}</span>
            <button className="logout-btn" onClick={handleLogout}>退出</button>
          </div>
        </header>
        <main className="content">
          {children}
        </main>
      </div>

      <style jsx>{`
        .layout {
          display: flex;
          min-height: 100vh;
        }
        .sidebar {
          width: 240px;
          background: #001529;
          color: #fff;
          display: flex;
          flex-direction: column;
        }
        .logo {
          padding: 20px 16px;
          border-bottom: 1px solid #1f3a56;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .logo-icon {
          width: 40px;
          height: 40px;
          background: #1890ff;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          font-size: 12px;
        }
        .logo-text {
          font-size: 14px;
          font-weight: 500;
          line-height: 1.3;
        }
        .nav {
          flex: 1;
          padding: 12px 0;
        }
        .nav-item {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 20px;
          color: rgba(255,255,255,0.75);
          cursor: pointer;
          transition: all 0.2s;
        }
        .nav-item:hover {
          color: #fff;
          background: rgba(255,255,255,0.05);
        }
        .nav-item.active {
          color: #fff;
          background: #1890ff;
        }
        .nav-icon {
          font-size: 10px;
          width: 16px;
        }
        .sidebar-footer {
          padding: 16px;
          border-top: 1px solid #1f3a56;
        }
        .business-line-title {
          font-size: 12px;
          color: rgba(255,255,255,0.5);
          margin-bottom: 10px;
        }
        .business-lines {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .business-line-item {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          color: rgba(255,255,255,0.65);
        }
        .dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }
        .dot-registration { background: #1890ff; }
        .dot-verification { background: #52c41a; }
        .dot-review { background: #faad14; }

        .main {
          flex: 1;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .header {
          height: 60px;
          background: #fff;
          border-bottom: 1px solid #e5e7eb;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 24px;
        }
        .page-title {
          font-size: 16px;
          font-weight: 500;
        }
        .header-right {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .role-badge {
          padding: 4px 10px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: 500;
        }
        .badge-registrar {
          background: #e6f7ff;
          color: #1890ff;
        }
        .badge-supervisor {
          background: #f6ffed;
          color: #52c41a;
        }
        .badge-reviewer {
          background: #fff7e6;
          color: #fa8c16;
        }
        .user-name {
          font-size: 14px;
        }
        .logout-btn {
          padding: 6px 14px;
          border: 1px solid #d9d9d9;
          background: #fff;
          border-radius: 4px;
          font-size: 13px;
          transition: all 0.2s;
        }
        .logout-btn:hover {
          border-color: #1890ff;
          color: #1890ff;
        }
        .content {
          flex: 1;
          padding: 20px;
          overflow-y: auto;
        }
      `}</style>
    </div>
  )
}
