import { createSignal } from 'solid-js'
import { api } from '../api.js'

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = createSignal('')
  const [password, setPassword] = createSignal('')
  const [error, setError] = createSignal('')
  const [loading, setLoading] = createSignal(false)

  const demoAccounts = [
    { username: 'registrar1', label: '张流通（互借登记员·流通部）' },
    { username: 'registrar2', label: '李采编（互借登记员·采编部）' },
    { username: 'supervisor1', label: '王审核（互借审核主管）' },
    { username: 'reviewer1', label: '赵馆长（图书馆复核负责人）' }
  ]

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const result = await api.login(username(), password())
      if (result) {
        onLogin(result.token, result.user)
      }
    } catch (err) {
      setError(err.message || '登录失败')
    } finally {
      setLoading(false)
    }
  }

  const handleQuickLogin = async (u) => {
    setUsername(u)
    setPassword('123456')
    setError('')
    setLoading(true)

    try {
      const result = await api.login(u, '123456')
      if (result) {
        onLogin(result.token, result.user)
      }
    } catch (err) {
      setError(err.message || '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div class="login-page">
      <div class="login-card">
        <h2>📚 馆际互借系统</h2>
        <p class="subtitle">月底集中处理 · 可追责 · 可退回 · 可复核</p>

        <form onSubmit={handleSubmit}>
          <div class="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </div>
          <div class="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>

          {error() && <div class="alert alert-error">{error()}</div>}

          <button
            type="submit"
            class="btn btn-primary btn-block"
            disabled={loading()}
          >
            {loading() ? '登录中...' : '登 录'}
          </button>
        </form>

        <div class="divider"></div>

        <div style="font-size: 12px; color: #6b7280; margin-bottom: 10px;">
          演示账号（密码均为 123456）：
        </div>
        <div style="display: flex; flex-direction: column; gap: 6px;">
          {demoAccounts.map(acc => (
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => handleQuickLogin(acc.username)}
              style="justify-content: flex-start; text-align: left;"
            >
              {acc.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
