import { useState } from 'preact/hooks'
import { useAuth } from '../context/AuthContext.jsx'
import { route } from 'preact-router'
import { toast } from '../components/Toast.jsx'

export default function Login() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!username || !password) {
      toast('请输入用户名和密码', 'error')
      return
    }
    setLoading(true)
    try {
      await login(username, password)
      toast('登录成功', 'success')
      route('/')
    } catch (err) {
      toast(err.message || '登录失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  const quickLogin = (user, pass) => {
    setUsername(user)
    setPassword(pass)
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <h2>🏨 酒店集团客房任务系统</h2>
        <p className="subtitle">月底集中处理 · 角色接力 · 证据留痕</p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              autoComplete="username"
            />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              autoComplete="current-password"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={loading}
          >
            {loading ? '登录中...' : '登 录'}
          </button>
        </form>

        <div className="login-hint">
          <h4>🎯 演示账号（点击快速填入）</h4>
          <ul>
            <li>
              <a href="#" onClick={(e) => { e.preventDefault(); quickLogin('clerk', '123456') }}>
                <strong>clerk</strong> / 123456 — 前厅登记员（发起/补正）
              </a>
            </li>
            <li>
              <a href="#" onClick={(e) => { e.preventDefault(); quickLogin('supervisor', '123456') }}>
                <strong>supervisor</strong> / 123456 — 客房审核主管（办理）
              </a>
            </li>
            <li>
              <a href="#" onClick={(e) => { e.preventDefault(); quickLogin('manager', '123456') }}>
                <strong>manager</strong> / 123456 — 值班经理（复核归档）
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}
