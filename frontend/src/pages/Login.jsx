import { useState } from 'preact/hooks'
import { useAuth } from '../context/AuthContext.jsx'
import { route } from 'preact-router'

export default function Login() {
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
    const result = await login(username, password)
    setLoading(false)
    if (result.success) {
      route('/', true)
    } else {
      setError(result.message || '登录失败')
    }
  }

  const demoAccounts = [
    { username: 'registrar', name: '张登记', role: '询价登记员' },
    { username: 'supervisor', name: '李审核', role: '询价审核主管' },
    { username: 'reviewer', name: '王复核', role: 'B2B批发平台复核负责人' },
  ]

  const quickLogin = (uname) => {
    setUsername(uname)
    setPassword('123456')
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <div className="login-logo">B2B</div>
          <h1 className="login-title">月底集中处理询价单系统</h1>
          <p className="login-subtitle">B2B批发平台 · 询价单责任链管理</p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-item">
            <label>用户名</label>
            <input
              type="text"
              value={username}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              autoComplete="username"
            />
          </div>

          <div className="form-item">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              autoComplete="current-password"
            />
          </div>

          {error && <div className="error-msg">{error}</div>}

          <button className="login-btn" type="submit" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="demo-section">
          <div className="demo-title">演示账号（密码均为 123456）</div>
          <div className="demo-accounts">
            {demoAccounts.map((acc) => (
              <button
                key={acc.username}
                className="demo-account-btn"
                onClick={() => quickLogin(acc.username)}
                type="button"
              >
                <span className="acc-name">{acc.name}</span>
                <span className="acc-role">{acc.role}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <style jsx>{`
        .login-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          padding: 20px;
        }
        .login-card {
          width: 100%;
          max-width: 420px;
          background: #fff;
          border-radius: 12px;
          padding: 40px 36px;
          box-shadow: 0 20px 40px rgba(0,0,0,0.15);
        }
        .login-header {
          text-align: center;
          margin-bottom: 32px;
        }
        .login-logo {
          width: 60px;
          height: 60px;
          background: linear-gradient(135deg, #667eea, #764ba2);
          border-radius: 12px;
          color: #fff;
          font-weight: bold;
          font-size: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px;
        }
        .login-title {
          font-size: 20px;
          font-weight: 600;
          margin-bottom: 6px;
        }
        .login-subtitle {
          font-size: 13px;
          color: #6b7280;
        }
        .login-form {
          margin-bottom: 24px;
        }
        .form-item {
          margin-bottom: 18px;
        }
        .form-item label {
          display: block;
          margin-bottom: 6px;
          font-size: 13px;
          color: #374151;
          font-weight: 500;
        }
        .form-item input {
          width: 100%;
          padding: 10px 12px;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s;
        }
        .form-item input:focus {
          border-color: #667eea;
        }
        .error-msg {
          padding: 10px 12px;
          background: #fef2f2;
          color: #dc2626;
          border-radius: 6px;
          font-size: 13px;
          margin-bottom: 16px;
        }
        .login-btn {
          width: 100%;
          padding: 12px;
          background: linear-gradient(135deg, #667eea, #764ba2);
          color: #fff;
          border: none;
          border-radius: 6px;
          font-size: 15px;
          font-weight: 500;
          cursor: pointer;
          transition: opacity 0.2s;
        }
        .login-btn:hover {
          opacity: 0.9;
        }
        .login-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .demo-section {
          border-top: 1px solid #e5e7eb;
          padding-top: 20px;
        }
        .demo-title {
          font-size: 12px;
          color: #6b7280;
          margin-bottom: 12px;
          text-align: center;
        }
        .demo-accounts {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .demo-account-btn {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px 14px;
          background: #f9fafb;
          border: 1px solid #e5e7eb;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .demo-account-btn:hover {
          background: #f3f4f6;
          border-color: #d1d5db;
        }
        .acc-name {
          font-size: 14px;
          font-weight: 500;
          color: #1f2937;
        }
        .acc-role {
          font-size: 12px;
          color: #6b7280;
        }
      `}</style>
    </div>
  )
}
