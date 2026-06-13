import { Link } from 'preact-router/match'
import { useState } from 'preact/hooks'
import { useAuth } from '../context/auth.jsx'
import { ROLE_NAMES } from '../utils.js'

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const [showSwitcher, setShowSwitcher] = useState(false)

  const demoAccounts = [
    { username: 'registrar', password: 'registrar123', name: '张流通', role: '图书采购登记员' },
    { username: 'registrar2', password: 'registrar123', name: '李流通', role: '图书采购登记员' },
    { username: 'reviewer', password: 'reviewer123', name: '王采编', role: '图书采购审核主管' },
    { username: 'reviewer2', password: 'reviewer123', name: '赵采编', role: '图书采购审核主管' },
    { username: 'director', password: 'director123', name: '刘馆长', role: '图书馆复核负责人' },
  ]

  const handleSwitchUser = async (account) => {
    try {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    } catch (err) {
      console.error('Switch user failed:', err)
    }
  }

  return (
    <div>
      <header class="header">
        <div class="container header-content">
          <div class="logo">
            <span>📚</span>
            <span>图书馆图书采购单系统</span>
          </div>
          <div class="user-info">
            <span>{user.full_name}</span>
            <span class="user-badge">{ROLE_NAMES[user.role]}</span>
            <button
              class="btn btn-sm btn-outline"
              style={{ background: 'rgba(255,255,255,0.2)', color: 'white', border: 'none' }}
              onClick={() => setShowSwitcher(!showSwitcher)}
            >
              🔄 切换角色
            </button>
            <button
              class="btn btn-sm btn-outline"
              style={{ background: 'rgba(255,255,255,0.2)', color: 'white', border: 'none' }}
              onClick={logout}
            >
              退出
            </button>
          </div>
        </div>
      </header>

      {showSwitcher && (
        <div class="modal-overlay" onClick={() => setShowSwitcher(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">切换角色</h3>
              <button class="modal-close" onClick={() => setShowSwitcher(false)}>×</button>
            </div>
            <div class="modal-body">
              <div class="demo-accounts" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
                <div class="demo-accounts-title">演示账号（点击切换）：</div>
                {demoAccounts.map((acc) => (
                  <div
                    key={acc.username}
                    class="demo-account"
                    style={{ cursor: 'pointer', padding: '10px 0' }}
                    onClick={() => handleSwitchUser(acc)}
                  >
                    <span>
                      <strong>{acc.name}</strong>
                      <span style={{ color: '#6b7280', marginLeft: '8px' }}>({acc.role})</span>
                    </span>
                    <span style={{ color: '#6b7280', fontSize: '12px' }}>{acc.username}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <nav class="nav-tabs">
        <div class="container">
          <Link href="/" activeClassName="active" class="nav-tab">📋 图书采购单列表</Link>
          {user.role === 'registrar' && (
            <Link href="/orders/new" activeClassName="active" class="nav-tab">➕ 新建采购单</Link>
          )}
        </div>
      </nav>

      <main class="container">
        {children}
      </main>
    </div>
  )
}
