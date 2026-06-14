import { useAuth } from '../context/AuthContext.jsx'
import { route } from 'preact-router'
import { ToastContainer } from './Toast.jsx'

export default function Header({ title }) {
  const { user, logout } = useAuth()

  const roleNames = {
    clerk: '客房登记员',
    supervisor: '客房审核主管',
    manager: '酒店集团复核负责人',
  }

  const handleLogout = () => {
    logout()
    route('/login')
  }

  return (
    <>
      <ToastContainer />
      <header className="header">
        <h1>🏨 {title || '酒店集团-月底集中处理客房任务系统'}</h1>
        <div className="header-right">
          <div className="user-info">
            <span>{user?.name}</span>
            <span className="role-badge">{roleNames[user?.role] || user?.role}</span>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            退出
          </button>
        </div>
      </header>
    </>
  )
}
