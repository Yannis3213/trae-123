import { Router } from 'preact-router'
import { useState, useEffect, createContext } from 'preact/hooks'
import type { User, Role } from './types'
import { RoleLabel } from './types'
import { authApi } from './api'
import Login from './pages/Login'
import Orders from './pages/Orders'
import OrderDetail from './pages/OrderDetail'
import ImportPage from './pages/ImportPage'
import BatchProcess from './pages/BatchProcess'
import Exceptions from './pages/Exceptions'

export const RefreshContext = createContext<{ refreshKey: number; triggerRefresh: () => void }>({
  refreshKey: 0,
  triggerRefresh: () => {}
})

const rolePasswordMap: Record<Role, string> = {
  registrar: '123456',
  auditor: '123456',
  reviewer: '123456',
  admin: '123456'
}

const roleUsernameMap: Record<Role, string> = {
  registrar: 'registrar',
  auditor: 'auditor',
  reviewer: 'reviewer',
  admin: 'admin'
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [currentPath, setCurrentPath] = useState('/')
  const [refreshKey, setRefreshKey] = useState(0)
  const [switchingRole, setSwitchingRole] = useState(false)

  const triggerRefresh = () => setRefreshKey(k => k + 1)

  useEffect(() => {
    const saved = localStorage.getItem('currentUser')
    if (saved) {
      try {
        const user: User = JSON.parse(saved)
        setCurrentUser(user)
        const hash = window.location.hash.replace('#', '')
        if (!hash || hash === '/') {
          window.location.hash = '#/orders'
        }
      } catch {
        localStorage.removeItem('currentUser')
      }
    } else {
      window.location.hash = '#/login'
    }
    const onHashChange = () => setCurrentPath(window.location.hash.replace('#', '') || '/')
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const switchRole = async (role: Role) => {
    if (!currentUser || switchingRole) return
    setSwitchingRole(true)

    try {
      const username = roleUsernameMap[role]
      const password = rolePasswordMap[role]
      const res = await authApi.login(username, password)
      if (res.code === 0) {
        const newUser = res.data
        setCurrentUser(newUser)
        localStorage.setItem('currentUser', JSON.stringify(newUser))
        triggerRefresh()
      } else {
        const fallbackMap: Record<Role, User> = {
          registrar: { id: 'u_registrar', username: 'registrar', name: '张登记', role: 'registrar', token: 'token_registrar_mock' },
          auditor: { id: 'u_auditor', username: 'auditor', name: '李审核', role: 'auditor', token: 'token_auditor_mock' },
          reviewer: { id: 'u_reviewer', username: 'reviewer', name: '王复核', role: 'reviewer', token: 'token_reviewer_mock' },
          admin: { id: 'u_admin', username: 'admin', name: '赵管理', role: 'admin', token: 'token_admin_mock' }
        }
        const fallback = fallbackMap[role]
        setCurrentUser(fallback)
        localStorage.setItem('currentUser', JSON.stringify(fallback))
        triggerRefresh()
      }
    } catch {
      const fallbackMap: Record<Role, User> = {
        registrar: { id: 'u_registrar', username: 'registrar', name: '张登记', role: 'registrar', token: 'token_registrar_mock' },
        auditor: { id: 'u_auditor', username: 'auditor', name: '李审核', role: 'auditor', token: 'token_auditor_mock' },
        reviewer: { id: 'u_reviewer', username: 'reviewer', name: '王复核', role: 'reviewer', token: 'token_reviewer_mock' },
        admin: { id: 'u_admin', username: 'admin', name: '赵管理', role: 'admin', token: 'token_admin_mock' }
      }
      const fallback = fallbackMap[role]
      setCurrentUser(fallback)
      localStorage.setItem('currentUser', JSON.stringify(fallback))
      triggerRefresh()
    } finally {
      setSwitchingRole(false)
    }
  }

  const handleLogin = (user: User) => {
    setCurrentUser(user)
    localStorage.setItem('currentUser', JSON.stringify(user))
    triggerRefresh()
    window.location.hash = '#/orders'
  }

  const handleLogout = () => {
    setCurrentUser(null)
    localStorage.removeItem('currentUser')
    window.location.hash = '#/login'
  }

  if (!currentUser || currentPath === '/login') {
    return <Login onLogin={handleLogin} />
  }

  const navItems = [
    { path: '/orders', label: '售后处理单登记', icon: '📋' },
    { path: '/orders/verify', label: '过程核验', icon: '🔍' },
    { path: '/orders/review', label: '复核归档', icon: '✅' },
    { path: '/import', label: '批量导入', icon: '📥' },
    { path: '/batch', label: '批量处理', icon: '📦' },
    { path: '/exceptions', label: '异常记录', icon: '⚠️' }
  ]

  return (
    <RefreshContext.Provider value={{ refreshKey, triggerRefresh }}>
      <div className="page">
        <header className="header">
          <h1>🎬 直播电商团队 - 批量导入后校验售后处理单系统</h1>
          <div className="header-right">
            <div className="role-selector">
              <span>👤</span>
              <span>当前角色:</span>
              <select
                value={currentUser.role}
                disabled={switchingRole}
                onChange={(e) => switchRole(e.currentTarget.value as Role)}
              >
                <option value="registrar">{RoleLabel.registrar}</option>
                <option value="auditor">{RoleLabel.auditor}</option>
                <option value="reviewer">{RoleLabel.reviewer}</option>
                <option value="admin">{RoleLabel.admin}</option>
              </select>
              {switchingRole && <span style={{ fontSize: '12px', marginLeft: '4px' }}>切换中...</span>}
            </div>
            <div className="user-info">
              <span>{currentUser.name} ({currentUser.username})</span>
              <button className="logout-btn" onClick={handleLogout}>退出</button>
            </div>
          </div>
        </header>
        <div className="container">
          <aside className="sidebar">
            {navItems.map(item => (
              <a
                key={item.path}
                href={`#${item.path}`}
                className={`nav-item ${(currentPath.startsWith('/orders') && item.path.startsWith('/orders')) || currentPath === item.path ? 'active' : ''}`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </a>
            ))}
          </aside>
          <main className="main">
            <Router>
              <Orders path="/orders" user={currentUser} module="register" refreshKey={refreshKey} />
              <Orders path="/orders/verify" user={currentUser} module="verify" refreshKey={refreshKey} />
              <Orders path="/orders/review" user={currentUser} module="review" refreshKey={refreshKey} />
              <OrderDetail path="/orders/:id" user={currentUser} refreshKey={refreshKey} />
              <ImportPage path="/import" user={currentUser} refreshKey={refreshKey} />
              <BatchProcess path="/batch" user={currentUser} refreshKey={refreshKey} />
              <Exceptions path="/exceptions" user={currentUser} refreshKey={refreshKey} />
            </Router>
          </main>
        </div>
      </div>
    </RefreshContext.Provider>
  )
}
