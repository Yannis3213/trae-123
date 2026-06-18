import { useState } from 'preact/hooks'
import { useAuth } from '../context/auth.jsx'

function Login() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!username || !password) {
      setError('请输入用户名和密码')
      return
    }
    setLoading(true)
    setError('')
    try {
      await login(username, password)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const quickLogin = (u, p) => {
    setUsername(u)
    setPassword(p)
  }

  return (
    <div class="login-page">
      <div class="login-card">
        <h1>城市公交公司</h1>
        <p class="subtitle">月底集中处理投诉工单系统</p>

        <form onSubmit={handleSubmit}>
          <div class="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </div>
          <div class="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit(e)}
            />
          </div>

          {error && <div class="error-msg">{error}</div>}

          <button type="submit" class="btn btn-primary" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>

        <div class="demo-tip">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>演示账号：</div>
          <div style={{ marginBottom: 4 }}>
            <a href="#" onClick={() => quickLogin('registrar', '123456')}>
              投诉登记员: registrar / 123456
            </a>
          </div>
          <div style={{ marginBottom: 4 }}>
            <a href="#" onClick={() => quickLogin('auditor', '123456')}>
              投诉审核主管: auditor / 123456
            </a>
          </div>
          <div>
            <a href="#" onClick={() => quickLogin('reviewer', '123456')}>
              城市公交公司复核负责人: reviewer / 123456
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
