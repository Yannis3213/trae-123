import { userRole, roleLabel, currentUser, setUser } from '../store.js'
import { login } from '../api.js'
import { STATUS_MAP } from './StatusBadge.jsx'

const ROLE_DEMO = {
  service_staff: { username: 'kefu01', password: 'demo123' },
  dispatcher: { username: 'diaodu01', password: 'demo123' },
  manager: { username: 'jingli01', password: 'demo123' },
}

export function Sidebar({ currentPath, onNavigate }) {
  const role = userRole.value

  const navItems = [
    { path: '/', label: '工单列表', icon: '📋' },
    { path: '/import', label: '批量导入', icon: '📤', roles: ['service_staff'] },
    { path: '/audit', label: '审计查询', icon: '🔍' },
  ]

  async function switchRole(newRole) {
    const demo = ROLE_DEMO[newRole]
    if (demo) {
      try {
        const user = await login(demo.username, demo.password)
        setUser(user)
      } catch (e) {
        console.error('切换角色失败', e)
      }
    }
  }

  function handleLogout() {
    setUser(null)
  }

  return (
    <aside
      style={{
        width: '240px',
        minHeight: '100vh',
        backgroundColor: '#1e293b',
        color: '#e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      <div style={{ padding: '20px 16px', borderBottom: '1px solid #334155' }}>
        <h1 style={{ fontSize: '16px', fontWeight: 700, margin: 0, lineHeight: 1.4 }}>
          维修服务平台
        </h1>
        <p style={{ fontSize: '12px', color: '#94a3b8', margin: '4px 0 0' }}>
          批量导入后校验返修工单
        </p>
      </div>

      {currentUser.value && (
        <div style={{ padding: '12px 16px', borderBottom: '1px solid #334155' }}>
          <div style={{ fontSize: '13px', fontWeight: 600 }}>{currentUser.value.username}</div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
            {roleLabel.value}
          </div>
          <div style={{ display: 'flex', gap: '4px', marginTop: '8px', flexWrap: 'wrap' }}>
            {Object.entries(ROLE_DEMO).map(([r]) => (
              <button
                key={r}
                onClick={() => switchRole(r)}
                style={{
                  padding: '2px 8px',
                  fontSize: '10px',
                  borderRadius: '4px',
                  border: r === role ? '1px solid #f59e0b' : '1px solid #475569',
                  backgroundColor: r === role ? '#f59e0b' : 'transparent',
                  color: r === role ? '#1e293b' : '#94a3b8',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                {r === 'service_staff' ? '客服' : r === 'dispatcher' ? '调度' : '经理'}
              </button>
            ))}
          </div>
        </div>
      )}

      <nav style={{ flex: 1, padding: '8px 0' }}>
        {navItems
          .filter((item) => !item.roles || item.roles.includes(role))
          .map((item) => (
            <a
              key={item.path}
              onClick={() => onNavigate(item.path)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 16px',
                fontSize: '13px',
                cursor: 'pointer',
                backgroundColor: currentPath === item.path ? '#334155' : 'transparent',
                color: currentPath === item.path ? '#f59e0b' : '#cbd5e1',
                borderLeft: currentPath === item.path ? '3px solid #f59e0b' : '3px solid transparent',
                textDecoration: 'none',
                transition: 'all 0.15s',
              }}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </a>
          ))}
      </nav>

      {currentUser.value && (
        <div style={{ padding: '12px 16px', borderTop: '1px solid #334155' }}>
          <button
            onClick={handleLogout}
            style={{
              width: '100%',
              padding: '8px',
              fontSize: '12px',
              borderRadius: '6px',
              border: '1px solid #475569',
              backgroundColor: 'transparent',
              color: '#94a3b8',
              cursor: 'pointer',
            }}
          >
            退出登录
          </button>
        </div>
      )}
    </aside>
  )
}
