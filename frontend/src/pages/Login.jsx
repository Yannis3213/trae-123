import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api.js'

export default function Login() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const res = await api.login(username, password)
      localStorage.setItem('user', JSON.stringify(res.data.user))
      navigate('/dashboard')
    } catch (err) {
      setError(err.response?.data?.error || '登录失败')
    }
  }

  const accounts = [
    { role: '客服专员', user: 'kefu', pass: '123456' },
    { role: '调度主管', user: 'diaodu', pass: '123456' },
    { role: '运营经理', user: 'yunying', pass: '123456' },
  ]

  return (
    <div className="login-container">
      <div className="login-box">
        <h2>货运物流公司</h2>
        <p className="subtitle">月底集中处理司机审核单系统</p>
        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              autoComplete="username"
            />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              autoComplete="current-password"
            />
          </div>
          {error && <div style={{ color: '#ef4444', fontSize: '13px', marginBottom: '12px' }}>{error}</div>}
          <button type="submit" className="btn btn-primary">登录</button>
        </form>
        <div className="demo-tip">
          <strong>演示账号：</strong>
          <div style={{ marginTop: '8px' }}>
            {accounts.map((a) => (
              <div key={a.user} style={{ margin: '3px 0' }}>
                {a.role}：{a.user} / {a.pass}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
