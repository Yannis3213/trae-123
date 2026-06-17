import { useAuth } from '../context/AuthContext'
import { route } from 'preact-router'

const roleLabels = {
  registration_clerk: '会员用药登记员',
  audit_supervisor: '会员用药审核主管',
  review_manager: '连锁药房复核负责人',
  store_clerk: '门店店员',
  pharmacist: '执业药师',
  area_manager: '区域经理',
}

export default function Layout({ children, title }) {
  const { user, logout } = useAuth()

  const handleLogout = () => {
    logout()
    route('/login')
  }

  return (
    <div className="app-container">
      <header className="header">
        <h1>🏥 连锁药房-月底集中处理会员用药单系统</h1>
        <div className="header-user">
          <span>
            {user?.name}（{roleLabels[user?.role] || user?.role}）
          </span>
          <button className="btn btn-default btn-sm" onClick={handleLogout}>
            退出登录
          </button>
        </div>
      </header>
      <main className="main-content">{children}</main>
    </div>
  )
}
