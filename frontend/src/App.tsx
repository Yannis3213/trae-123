import { Router } from 'preact-router'
import { useState, useEffect } from 'preact/hooks'
import type { User, Role } from './types'
import { RoleLabel } from './types'
import Login from './pages/Login'
import Orders from './pages/Orders'
import OrderDetail from './pages/OrderDetail'
import ImportPage from './pages/ImportPage'
import BatchProcess from './pages/BatchProcess'
import Exceptions from './pages/Exceptions'

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [currentPath, setCurrentPath] = useState('/')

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

  const switchRole = (role: Role) => {
    if (!currentUser) return
    const userMap: Record<Role, { name: string; id: string }> = {
      registrar: { name: '张登记', id: 'u_registrar' },
      auditor: { name: '李审核', id: 'u_auditor' },
      reviewer: { name: '王复核', id: 'u_reviewer' },
      admin: { name: '赵管理', id: 'u_admin' }
    }
    const info = userMap[role]
    const newUser: User = {
      ...currentUser,
      role,
      name: info.name,
      id: info.id,
      token: `token_${role}_${Date.now()}`
    }
    setCurrentUser(newUser)
    localStorage.setItem('currentUser', JSON.stringify(newUser))
  }

  const handleLogin = (user: User) => {
    setCurrentUser(user)
    localStorage.setItem('currentUser', JSON.stringify(user))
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
    <div className="page">
      <header className="header">
        <h1>🎬 直播电商团队 - 批量导入后校验售后处理单系统</h1>
        <div className="header-right">
          <div className="role-selector">
            <span>👤</span>
            <span>当前角色:</span>
            <select value={currentUser.role} onChange={(e) => switchRole(e.currentTarget.value as Role)}>
              <option value="registrar">{RoleLabel.registrar}</option>
              <option value="auditor">{RoleLabel.auditor}</option>
              <option value="reviewer">{RoleLabel.reviewer}</option>
              <option value="admin">{RoleLabel.admin}</option>
            </select>
          </div>
          <div className="user-info">
            <span>{currentUser.name}</span>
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
            <Orders path="/orders" user={currentUser} module="register" />
            <Orders path="/orders/verify" user={currentUser} module="verify" />
            <Orders path="/orders/review" user={currentUser} module="review" />
            <OrderDetail path="/orders/:id" user={currentUser} />
            <ImportPage path="/import" user={currentUser} />
            <BatchProcess path="/batch" user={currentUser} />
            <Exceptions path="/exceptions" user={currentUser} />
          </Router>
        </main>
      </div>
    </div>
  )
}
