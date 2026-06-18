import { A, useNavigate, useLocation } from '@solidjs/router'
import { user, setUser, setToken } from '../store'
import toast from 'solid-toast'
import { createEffect } from 'solid-js'

const roleLabels = {
  registrar: '外协派登记员',
  supervisor: '外协派审核主管',
  reviewer: '服装加工厂复核负责人'
}

function Layout(props) {
  const navigate = useNavigate()
  const location = useLocation()

  createEffect(() => {
    const storedUser = localStorage.getItem('user') || sessionStorage.getItem('user')
    if (storedUser && !user()) {
      setUser(JSON.parse(storedUser))
    }
  })

  const handleLogout = () => {
    setUser(null)
    setToken('')
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    sessionStorage.removeItem('token')
    sessionStorage.removeItem('user')
    toast.success('已退出登录')
    navigate('/login')
  }

  const menuItems = () => {
    const role = user()?.role
    const items = [
      { path: '/orders', label: '工单列表', icon: '📋' },
      { path: '/statistics', label: '统计', icon: '📊' },
      { path: '/audit-logs', label: '操作记录', icon: '📝' }
    ]

    if (role === 'registrar') {
      items.unshift({ path: '/orders/create', label: '创建工单', icon: '➕' })
    }

    if (role === 'supervisor' || role === 'reviewer') {
      items.splice(1, 0, { path: '/orders/batch', label: '批量处理', icon: '⚙️' })
    }

    return items
  }

  const isActive = (path) => {
    if (path === '/orders') {
      return location.pathname === '/orders' || location.pathname.startsWith('/orders/')
    }
    return location.pathname === path
  }

  const getRoleLabel = (role) => {
    return roleLabels[role] || role
  }

  return (
    <div class="layout">
      <header class="layout-header">
        <div class="header-left">
          <h1 class="header-title">服装加工厂-月底集中处理外协派工单系统</h1>
        </div>
        <div class="header-right">
          <div class="user-info">
            <span class="user-name">{user()?.name || '用户'}</span>
            <span class="user-role">{user()?.role ? getRoleLabel(user()?.role) : ''}</span>
          </div>
          <button class="logout-btn" onClick={handleLogout}>
            退出登录
          </button>
        </div>
      </header>

      <div class="layout-body">
        <aside class="layout-sidebar">
          <nav class="sidebar-nav">
            {menuItems().map((item) => (
              <A
                href={item.path}
                class={`nav-item ${isActive(item.path) ? 'active' : ''}`}
              >
                <span class="nav-icon">{item.icon}</span>
                <span class="nav-label">{item.label}</span>
              </A>
            ))}
          </nav>
        </aside>

        <main class="layout-main">
          {props.children}
        </main>
      </div>
    </div>
  )
}

export default Layout
