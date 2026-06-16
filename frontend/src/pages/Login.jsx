import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { login as loginApi } from '../api/client'
import './Login.css'

const ROLE_ROUTES = {
  production_planner: '/planner',
  qc_supervisor: '/qc',
  production_manager: '/manager',
}

const ROLE_LABELS = {
  production_planner: '排产文员',
  qc_supervisor: '品控主管',
  production_manager: '生产经理',
}

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { loginSuccess } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await loginApi(username, password)
      loginSuccess(data.token, data.user)
      const route = ROLE_ROUTES[data.user.role] || '/planner'
      navigate(route)
    } catch (err) {
      setError(err.message || '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>中央厨房</h1>
        <p className="subtitle">月底集中处理批次加工单系统</p>
        <form onSubmit={handleSubmit}>
          {error && <div className="error">{error}</div>}
          <div className="form-group">
            <input
              type="text"
              placeholder="用户名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <input
              type="password"
              placeholder="密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="login-btn" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>
        <div className="demo-hints">
          <h4>演示账号</h4>
          <div className="hint-item">
            <span>排产文员</span>
            <span>planner / planner123</span>
          </div>
          <div className="hint-item">
            <span>品控主管</span>
            <span>qc / qc123</span>
          </div>
          <div className="hint-item">
            <span>生产经理</span>
            <span>manager / manager123</span>
          </div>
        </div>
      </div>
    </div>
  )
}
