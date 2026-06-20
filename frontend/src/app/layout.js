'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { getUser, ROLES, clearAuth, setUser, setToken, DEMO_ACCOUNTS } from '@/lib/auth'
import './globals.css'

export default function RootLayout({ children }) {
  const [user, setUserState] = useState(null)
  const [mounted, setMounted] = useState(false)
  const [showRoleMenu, setShowRoleMenu] = useState(false)
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    setMounted(true)
    const currentUser = getUser()
    setUserState(currentUser)
  }, [])

  useEffect(() => {
    const handleStorageChange = () => {
      setUserState(getUser())
    }
    window.addEventListener('storage', handleStorageChange)
    const checkInterval = setInterval(() => {
      const currentUser = getUser()
      const currentUserStr = JSON.stringify(currentUser)
      const userStateStr = JSON.stringify(user)
      if (currentUserStr !== userStateStr) {
        setUserState(currentUser)
      }
    }, 500)
    return () => {
      window.removeEventListener('storage', handleStorageChange)
      clearInterval(checkInterval)
    }
  }, [user])

  const handleSwitchRole = (role) => {
    const demo = DEMO_ACCOUNTS.find((d) => d.role === role)
    if (demo) {
      const newUser = { username: demo.username, name: demo.name, role: demo.role }
      setToken(`demo-token-${role}-${Date.now()}`)
      setUser(newUser)
      setUserState(newUser)
      setShowRoleMenu(false)
      router.push('/home')
    }
  }

  const handleLogout = () => {
    clearAuth()
    setUserState(null)
    router.push('/login')
  }

  const isLoginPage = pathname === '/login'

  const currentRole = user?.role
  const navItems = [
    { key: 'home', label: '工作台', icon: '🏠', path: '/home', roles: ['registrar', 'supervisor', 'reviewer'] },
    { key: 'import', label: '批量导入', icon: '⬆️', path: '/import', roles: ['registrar'] },
    { key: 'records', label: '登记记录', icon: '📋', path: '/home', roles: ['registrar', 'supervisor', 'reviewer'] },
    { key: 'pending', label: '待办事项', icon: '⏳', path: '/home', roles: ['registrar', 'supervisor', 'reviewer'] },
    { key: 'reports', label: '统计报表', icon: '📊', path: '/home', roles: ['registrar', 'supervisor', 'reviewer'] },
    { key: 'settings', label: '系统设置', icon: '⚙️', path: '/home', roles: ['registrar', 'supervisor', 'reviewer'] },
  ].filter((item) => currentRole ? item.roles.includes(currentRole) : true)

  const getInitial = (name) => {
    if (!name) return 'U'
    return name.charAt(0)
  }

  if (!mounted) {
    return (
      <html lang="zh-CN">
        <body>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#f8fafc' }}>
            <div style={{ color: '#64748b', fontSize: '14px' }}>加载中...</div>
          </div>
        </body>
      </html>
    )
  }

  if (isLoginPage) {
    return (
      <html lang="zh-CN">
        <body>{children}</body>
      </html>
    )
  }

  return (
    <html lang="zh-CN">
      <body>
        <div className="layout">
          <div className="topbar">
            <div className="topbar-left">
              <h1 className="topbar-title">专利年费缴纳管理系统</h1>
            </div>
            <div className="topbar-right">
              <div style={{ position: 'relative' }}>
                <div className="role-switcher" onClick={() => setShowRoleMenu(!showRoleMenu)}>
                  <span className="role-switcher-label">切换角色(演示):</span>
                  <span className="role-switcher-value">🔀</span>
                </div>
                {showRoleMenu && (
                  <div style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 8px)',
                    background: '#fff',
                    borderRadius: '10px',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
                    border: '1px solid #e2e8f0',
                    zIndex: 100,
                    minWidth: '240px',
                    overflow: 'hidden',
                  }}>
                    <div style={{ padding: '10px 16px', fontSize: '12px', color: '#94a3b8', borderBottom: '1px solid #f1f5f9' }}>
                      快速切换角色（演示用）
                    </div>
                    {DEMO_ACCOUNTS.map((demo) => (
                      <div
                        key={demo.role}
                        onClick={() => handleSwitchRole(demo.role)}
                        style={{
                          padding: '12px 16px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'background 0.15s',
                          background: user?.role === demo.role ? '#dbeafe' : 'transparent',
                        }}
                        onMouseEnter={(e) => { if (user?.role !== demo.role) e.currentTarget.style.background = '#f8fafc' }}
                        onMouseLeave={(e) => { if (user?.role !== demo.role) e.currentTarget.style.background = 'transparent' }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: '500', color: '#0f172a' }}>{demo.name}</div>
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{ROLES[demo.role]}</div>
                        </div>
                        {user?.role === demo.role && (
                          <span style={{ color: '#2563eb', fontSize: '14px' }}>✓</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="user-info">
                <div className="user-avatar">{getInitial(user?.name)}</div>
                <div className="user-meta">
                  <span className="user-name">{user?.name || '未登录'}</span>
                  <span className="user-role">{user?.role ? ROLES[user.role] : '请先登录'}</span>
                </div>
                <button
                  className="btn btn-outline"
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                  onClick={handleLogout}
                >
                  退出
                </button>
              </div>
            </div>
          </div>

          <div className="layout-main">
            <aside className="sidebar">
              <div className="sidebar-header">
                <div className="sidebar-logo">📌 年费管理</div>
                <div className="sidebar-subtitle">Annual Fee Management</div>
              </div>
              <nav className="sidebar-nav">
                {navItems.map((item) => (
                  <div
                    key={item.key}
                    className={`sidebar-nav-item ${pathname === item.path ? 'active' : ''}`}
                    onClick={() => router.push(item.path)}
                  >
                    <span>{item.icon}</span>
                    <span>{item.label}</span>
                  </div>
                ))}
              </nav>
              <div className="sidebar-footer">
                <div style={{ fontSize: '11px', color: '#64748b' }}>版本 v1.0.0</div>
              </div>
            </aside>

            <main className="layout-content">
              {children}
            </main>
          </div>
        </div>
      </body>
    </html>
  )
}
