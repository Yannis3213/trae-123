import { useState } from 'preact/hooks'
import type { User } from '../types'
import { authApi } from '../api'

interface Props {
  onLogin: (user: User) => void
}

export default function Login({ onLogin }: Props) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [demoUsers, setDemoUsers] = useState<User[] | null>(null)

  const demoAccounts: { username: string; password: string; role: string; name: string }[] = [
    { username: 'registrar', password: '123456', role: '售后处理登记员', name: '张登记' },
    { username: 'auditor', password: '123456', role: '售后处理审核主管', name: '李审核' },
    { username: 'reviewer', password: '123456', role: '直播电商团队复核负责人', name: '王复核' },
    { username: 'admin', password: '123456', role: '系统管理员', name: '赵管理' }
  ]

  const handleSubmit = async (e: Event) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await authApi.login(username, password)
      if (res.code === 0) {
        onLogin(res.data)
      } else {
        setError(res.message || '登录失败')
      }
    } catch (err: any) {
      if (err.code === 'ERR_NETWORK' || !err.code) {
        const userMap: Record<string, User> = {
          registrar: { id: 'u_registrar', username: 'registrar', name: '张登记', role: 'registrar', token: 'token_registrar_mock' },
          auditor: { id: 'u_auditor', username: 'auditor', name: '李审核', role: 'auditor', token: 'token_auditor_mock' },
          reviewer: { id: 'u_reviewer', username: 'reviewer', name: '王复核', role: 'reviewer', token: 'token_reviewer_mock' },
          admin: { id: 'u_admin', username: 'admin', name: '赵管理', role: 'admin', token: 'token_admin_mock' }
        }
        if (userMap[username] && password === '123456') {
          onLogin(userMap[username])
        } else {
          setError('用户名或密码错误')
        }
      } else {
        setError(err.message || '登录失败')
      }
    } finally {
      setLoading(false)
    }
  }

  const quickLogin = (username: string, password: string) => {
    setUsername(username)
    setPassword(password)
    setTimeout(() => {
      const form = document.getElementById('login-form') as HTMLFormElement | null
      if (form) form.requestSubmit()
    }, 50)
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <h2>🎬 直播电商售后处理系统</h2>
        <p className="subtitle">批量导入后校验售后处理单</p>
        {error && <div className="alert alert-error">{error}</div>}
        <form id="login-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">用户名</label>
            <input
              className="form-control"
              type="text"
              value={username}
              onInput={(e) => setUsername(e.currentTarget.value)}
              placeholder="请输入用户名"
            />
          </div>
          <div className="form-group">
            <label className="form-label">密码</label>
            <input
              className="form-control"
              type="password"
              value={password}
              onInput={(e) => setPassword(e.currentTarget.value)}
              placeholder="请输入密码"
            />
          </div>
          <button className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
        </form>
        <div className="demo-users">
          <div className="demo-users-title">💡 演示账号（密码均为 123456）</div>
          {demoAccounts.map(acc => (
            <button
              key={acc.username}
              className="demo-user-btn"
              type="button"
              onClick={() => quickLogin(acc.username, '123456')}
            >
              {acc.name} - {acc.role} ({acc.username})
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
