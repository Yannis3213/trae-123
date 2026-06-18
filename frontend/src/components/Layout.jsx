import { useAuth } from '../context/auth.jsx'
import { route } from 'preact-router'

function Layout({ children }) {
  const { user, logout } = useAuth()

  const handleLogout = () => {
    logout()
    route('/')
  }

  const navItems = [
    { path: '/tickets', label: '投诉工单列表' },
    { path: '/batch-result', label: '批量操作结果' },
  ]

  return (
    <div class="layout">
      <div class="sidebar">
        <div class="logo">公交投诉工单系统</div>
        <div class="nav">
          {navItems.map((item) => (
            <a href={item.path} onClick={(e) => {
              e.preventDefault()
              route(item.path)
            }}>
              {item.label}
            </a>
          ))}
        </div>
      </div>
      <div class="main">
        <div class="header">
          <div class="page-title" style={{ marginBottom: 0, fontSize: 18 }}>
            月底集中处理投诉工单
          </div>
          <div class="user-info">
            <span class="role-tag">{user.role_label}</span>
            <span>{user.name}</span>
            <button class="btn btn-sm" onClick={handleLogout}>
              退出
            </button>
          </div>
        </div>
        <div class="content">{children}</div>
      </div>
    </div>
  )
}

export default Layout
