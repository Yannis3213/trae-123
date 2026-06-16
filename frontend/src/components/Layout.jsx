import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import NotificationPanel from './NotificationPanel'
import './Layout.css'

const ROLE_LABELS = {
  production_planner: '排产文员',
  qc_supervisor: '品控主管',
  production_manager: '生产经理',
}

const ROLE_WORKBENCH = {
  production_planner: '/planner',
  qc_supervisor: '/qc',
  production_manager: '/manager',
}

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const workbench = ROLE_WORKBENCH[user?.role] || '/planner'

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h2>中央厨房</h2>
          <p>批次加工单系统</p>
        </div>
        <nav className="sidebar-nav">
          <NavLink to={workbench} className={({ isActive }) => isActive ? 'active' : ''}>
            <span className="nav-icon">🏠</span>工作台
          </NavLink>
          <NavLink to="/statistics" className={({ isActive }) => isActive ? 'active' : ''}>
            <span className="nav-icon">📊</span>统计
          </NavLink>
          <NavLink to="/export" className={({ isActive }) => isActive ? 'active' : ''}>
            <span className="nav-icon">📤</span>导出
          </NavLink>
        </nav>
        <div className="sidebar-footer">
          <button onClick={handleLogout}>
            <span className="nav-icon">🚪</span>退出登录
          </button>
        </div>
      </aside>
      <div className="main-area">
        <header className="header">
          <div className="header-left">
            {location.pathname.includes('/batch-orders/') ? '加工单详情' : '工作台'}
          </div>
          <div className="header-right">
            <NotificationPanel />
            <span className="role-badge">{ROLE_LABELS[user?.role]}</span>
            <span className="user-name">{user?.username}</span>
          </div>
        </header>
        <main className="content">
          {children}
        </main>
      </div>
    </div>
  )
}
