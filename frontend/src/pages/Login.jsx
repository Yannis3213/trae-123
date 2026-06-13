import { useState } from 'preact/hooks'
import { useAuth } from '../context/auth.jsx'
import { ROLE_NAMES } from '../utils.js'

const demoAccounts = [
  { username: 'registrar', password: 'registrar123', name: '张流通', role: 'registrar' },
  { username: 'registrar2', password: 'registrar123', name: '李流通', role: 'registrar' },
  { username: 'reviewer', password: 'reviewer123', name: '王采编', role: 'reviewer' },
  { username: 'reviewer2', password: 'reviewer123', name: '赵采编', role: 'reviewer' },
  { username: 'director', password: 'director123', name: '刘馆长', role: 'director' },
]

export default function Login() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(username, password)
      window.location.href = '/'
    } catch (err) {
      setError(err.response?.data?.detail || '登录失败，请检查用户名和密码')
    } finally {
      setLoading(false)
    }
  }

  const handleQuickLogin = async (account) => {
    setError('')
    setLoading(true)
    try {
      await login(account.username, account.password)
      window.location.href = '/'
    } catch (err) {
      setError(err.response?.data?.detail || '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div class="login-container">
      <div class="login-card">
        <h1 class="login-title">📚 图书馆图书采购单系统</h1>
        <p class="login-subtitle">图书采购管理 · 角色分工 · 流程管控</p>

        {error && <div class="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div class="form-group">
            <label class="form-label">用户名</label>
            <input
              type="text"
              class="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              required
            />
          </div>
          <div class="form-group">
            <label class="form-label">密码</label>
            <input
              type="password"
              class="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              required
            />
          </div>
          <button
            type="submit"
            class="btn btn-primary btn-lg login-btn"
            disabled={loading}
          >
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div class="demo-accounts">
          <div class="demo-accounts-title">演示账号（一键登录）：</div>
          {demoAccounts.map((acc) => (
            <div
              key={acc.username}
              class="demo-account"
              style={{ cursor: 'pointer' }}
              onClick={() => handleQuickLogin(acc)}
            >
              <span>
                <strong>{acc.name}</strong>
                <span style={{ color: '#6b7280', marginLeft: '8px' }}>
                  ({ROLE_NAMES[acc.role]})
                </span>
              </span>
              <span style={{ color: '#6b7280', fontSize: '12px' }}>{acc.username}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
