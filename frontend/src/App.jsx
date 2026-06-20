import { useState, useEffect } from 'react'
import { listRoles, getRoleApi } from './api/client'
import RegistrarPage from './pages/RegistrarPage'
import AuditorPage from './pages/AuditorPage'
import ReviewerPage from './pages/ReviewerPage'

function App() {
  const [currentRole, setCurrentRole] = useState('auditor')
  const [roles, setRoles] = useState([])
  const [roleInfo, setRoleInfo] = useState(null)

  useEffect(() => {
    listRoles().then(setRoles).catch(console.error)
  }, [])

  useEffect(() => {
    if (currentRole) {
      const api = getRoleApi(currentRole)
      api.getRoleInfo().then(setRoleInfo).catch(console.error)
    }
  }, [currentRole])

  const renderPage = () => {
    switch (currentRole) {
      case 'registrar':
        return <RegistrarPage />
      case 'auditor':
        return <AuditorPage />
      case 'reviewer':
        return <ReviewerPage />
      default:
        return <AuditorPage />
    }
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1>供应链金融平台</h1>
          <div className="sub-title">批量导入后校验风险预警单系统</div>
        </div>
        <nav className="sidebar-nav">
          <div className={`nav-item ${currentRole === 'registrar' ? 'active' : ''}`} onClick={() => setCurrentRole('registrar')}>
            <span>📝</span>
            <span>风险预警登记</span>
          </div>
          <div className={`nav-item ${currentRole === 'auditor' ? 'active' : ''}`} onClick={() => setCurrentRole('auditor')}>
            <span>🔍</span>
            <span>过程核验办理</span>
          </div>
          <div className={`nav-item ${currentRole === 'reviewer' ? 'active' : ''}`} onClick={() => setCurrentRole('reviewer')}>
            <span>✅</span>
            <span>复核归档管理</span>
          </div>
        </nav>
        <div className="sidebar-footer">
          <div className="role-label">当前角色</div>
          <div className="role-name">{roleInfo?.role_name || '加载中...'}</div>
          <div style={{ fontSize: '11px', opacity: 0.7, marginTop: '4px' }}>
            {roleInfo?.name || ''}
          </div>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <h2>
            {currentRole === 'registrar' && '风险预警单登记'}
            {currentRole === 'auditor' && '过程核验办理'}
            {currentRole === 'reviewer' && '复核归档管理'}
          </h2>
          <div className="topbar-actions">
            <div className="role-selector">
              {roles.map((r) => (
                <button
                  key={r.role}
                  className={`role-btn ${currentRole === r.role ? 'active' : ''}`}
                  onClick={() => setCurrentRole(r.role)}
                >
                  {r.role_name}
                </button>
              ))}
            </div>
          </div>
        </header>
        <div className="page-content">{renderPage()}</div>
      </main>
    </div>
  )
}

export default App
