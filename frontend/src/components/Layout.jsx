import { h } from 'preact'
import { useState, useEffect } from 'preact/hooks'
import { Router } from 'preact-router'

const menuItems = [
  { key: 'dashboard', icon: '📊', label: '数据总览', path: '/' },
  { key: 'orders', icon: '📋', label: '服务单队列', path: '/orders', badge: true },
  { key: 'import', icon: '📥', label: '批量导入中心', path: '/import' },
  { key: 'failures', icon: '⚠️', label: '导入失败查询', path: '/import/failures' },
  { key: 'members', icon: '👥', label: '会员列表', path: '/members' },
]

const roleLabels = {
  admin: '系统管理员',
  clinic_manager: '门店经理',
  finance: '财务',
  nurse: '导诊护士',
  auditor: '审计员',
}

export default function Layout({ children, user, onLogout }) {
  const [currentPath, setCurrentPath] = useState(window.location.hash.replace('#', '') || '/')
  const [showUserMenu, setShowUserMenu] = useState(false)

  useEffect(() => {
    const handler = () => setCurrentPath(window.location.hash.replace('#', '') || '/')
    window.addEventListener('hashchange', handler)
    return () => window.removeEventListener('hashchange', handler)
  }, [])

  const navigate = (path) => {
    window.location.hash = path
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* 侧边栏 */}
      <aside style={{
        width: 240,
        background: '#001529',
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}>
        <div style={{
          padding: '20px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}>
          <span style={{ fontSize: 28 }}>🦷</span>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>口腔连锁门诊</div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>会员服务单校验系统</div>
          </div>
        </div>

        <nav style={{ padding: '12px 8px', flex: 1, overflowY: 'auto' }}>
          {menuItems.map((item) => {
            const isActive = currentPath === item.path || (item.path !== '/' && currentPath.startsWith(item.path))
            return (
              <div
                key={item.key}
                onClick={() => navigate(item.path)}
                style={{
                  padding: '10px 16px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  fontSize: 14,
                  transition: 'all 0.2s',
                  marginBottom: 4,
                  background: isActive ? '#1890ff' : 'transparent',
                  color: isActive ? '#fff' : 'rgba(255,255,255,0.75)',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.08)'
                    e.currentTarget.style.color = '#fff'
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.background = 'transparent'
                    e.currentTarget.style.color = 'rgba(255,255,255,0.75)'
                  }
                }}
              >
                <span style={{ fontSize: 16 }}>{item.icon}</span>
                <span style={{ flex: 1 }}>{item.label}</span>
              </div>
            )
          })}
        </nav>

        <div style={{ padding: 16, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{
            fontSize: 12,
            opacity: 0.7,
            marginBottom: 8,
          }}>当前角色</div>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            background: 'rgba(24,144,255,0.2)',
            borderRadius: 6,
            border: '1px solid rgba(24,144,255,0.3)',
          }}>
            <span style={{ fontSize: 18 }}>
              {user?.role === 'admin' ? '🛡️' : user?.role === 'clinic_manager' ? '👔' : user?.role === 'finance' ? '💰' : user?.role === 'auditor' ? '🔍' : '🩺'}
            </span>
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                {user?.realName}
              </div>
              <div style={{ fontSize: 11, opacity: 0.7 }}>
                {roleLabels[user?.role] || user?.role}
                {user?.clinic ? ` · ${user.clinic}` : ''}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* 主内容区 */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* 顶部栏 */}
        <header style={{
          height: 56,
          background: '#fff',
          boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid #f0f0f0',
        }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>
              {menuItems.find((m) => currentPath === m.path || (m.path !== '/' && currentPath.startsWith(m.path)))?.label || '系统'}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              padding: '6px 12px',
              background: '#f6ffed',
              color: '#389e0d',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 500,
              border: '1px solid #b7eb8f',
            }}>
              🟢 SQLite 本地数据库已连接
            </div>

            <div style={{ position: 'relative' }}>
              <div
                onClick={() => setShowUserMenu(!showUserMenu)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 12px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  background: showUserMenu ? '#f5f5f5' : 'transparent',
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = '#f5f5f5'}
                onMouseLeave={(e) => { if (!showUserMenu) e.currentTarget.style.background = 'transparent' }}
              >
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #1890ff, #722ed1)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 600,
                  fontSize: 13,
                }}>
                  {user?.realName?.[0] || 'U'}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{user?.realName}</div>
                  <div style={{ fontSize: 11, color: '#8c8c8c' }}>{roleLabels[user?.role]}</div>
                </div>
                <span style={{ fontSize: 10, color: '#8c8c8c' }}>▼</span>
              </div>

              {showUserMenu && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: 8,
                  background: '#fff',
                  borderRadius: 8,
                  boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                  minWidth: 200,
                  padding: 8,
                  zIndex: 100,
                }} onClick={(e) => e.stopPropagation()}>
                  <div style={{ padding: '8px 12px', fontSize: 12, color: '#8c8c8c', borderBottom: '1px solid #f0f0f0' }}>
                    <div>账号信息</div>
                    <div style={{ marginTop: 4, color: '#262626', fontWeight: 500 }}>{user?.username}</div>
                    <div style={{ color: '#262626' }}>{user?.clinic}</div>
                  </div>
                  <div
                    onClick={onLogout}
                    style={{
                      padding: '10px 12px',
                      cursor: 'pointer',
                      color: '#ff4d4f',
                      fontSize: 13,
                      borderRadius: 4,
                      marginTop: 4,
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#fff2f0'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    🚪 退出登录
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* 内容区 */}
        <main style={{
          flex: 1,
          padding: 24,
          overflowY: 'auto',
          background: '#f0f2f5',
        }}>
          {children}
        </main>
      </div>
    </div>
  )
}
