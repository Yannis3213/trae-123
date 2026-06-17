import { useState } from 'preact/hooks'
import { useAuth } from '../context/AuthContext'
import { route } from 'preact-router'

const demoAccounts = [
  { username: 'reg_clerk', role: '会员用药登记员', password: '123456' },
  { username: 'audit_super', role: '会员用药审核主管', password: '123456' },
  { username: 'review_mgr', role: '连锁药房复核负责人', password: '123456' },
  { username: 'store_clerk', role: '门店店员', password: '123456' },
  { username: 'pharmacist', role: '执业药师', password: '123456' },
  { username: 'area_mgr', role: '区域经理', password: '123456' },
]

export default function LoginPage() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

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
      route('/orders')
    } catch (err) {
      setError(err.response?.data?.error || '登录失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  const quickLogin = async (account) => {
    setLoading(true)
    setError('')
    try {
      await login(account.username, account.password)
      route('/orders')
    } catch (err) {
      setError(err.response?.data?.error || '登录失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <h2>连锁药房</h2>
        <p className="subtitle">月底集中处理会员用药单系统</p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              disabled={loading}
            />
          </div>

          {error && <div className="error-message">{error}</div>}

          <button type="submit" className="btn btn-primary login-btn" disabled={loading}>
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="demo-accounts">
          <h4>演示账号（点击快速登录）</h4>
          {demoAccounts.map((account) => (
            <div key={account.username} className="account-item">
              <span className="account-role">{account.role}</span>
              <span
                className="account-user"
                onClick={() => quickLogin(account)}
              >
                {account.username}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
