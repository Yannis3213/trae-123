import { createSignal } from 'solid-js'
import { useNavigate } from '@solidjs/router'
import toast from 'solid-toast'
import request from '../api'
import { setUser, setToken } from '../store'

const demoAccounts = [
  { username: 'registrar', password: '123456', role: 'registrar', name: '张跟单', roleLabel: '外协派登记员' },
  { username: 'supervisor', password: '123456', role: 'supervisor', name: '李主管', roleLabel: '外协派审核主管' },
  { username: 'reviewer', password: '123456', role: 'reviewer', name: '王厂长', roleLabel: '服装加工厂复核负责人' }
]

function Login() {
  const navigate = useNavigate()
  const [username, setUsername] = createSignal('')
  const [password, setPassword] = createSignal('')
  const [remember, setRemember] = createSignal(false)
  const [loading, setLoading] = createSignal(false)

  const handleLogin = async (e) => {
    e.preventDefault()
    
    if (!username() || !password()) {
      toast.error('请输入用户名和密码')
      return
    }

    setLoading(true)
    
    try {
      const res = await request.post('/auth/login', {
        username: username(),
        password: password()
      })

      if (res.code === 200) {
        const { token, user } = res.data
        setToken(token)
        setUser(user)
        
        if (remember()) {
          localStorage.setItem('token', token)
          localStorage.setItem('user', JSON.stringify(user))
        } else {
          sessionStorage.setItem('token', token)
          sessionStorage.setItem('user', JSON.stringify(user))
        }

        toast.success('登录成功')
        navigate('/orders')
      } else {
        toast.error(res.message || '登录失败')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || '登录失败，请检查用户名和密码')
    } finally {
      setLoading(false)
    }
  }

  const fillDemoAccount = (account) => {
    setUsername(account.username)
    setPassword(account.password)
    toast.info(`已填充${account.roleLabel}账号`)
  }

  return (
    <div class="login-container">
      <div class="login-card">
        <h1 class="login-title">服装加工厂-月底集中处理外协派工单系统</h1>
        <p class="login-subtitle">欢迎使用，请登录您的账号</p>
        
        <form class="login-form" onSubmit={handleLogin}>
          <div class="form-group">
            <label for="username">用户名</label>
            <input
              id="username"
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              disabled={loading()}
            />
          </div>
          
          <div class="form-group">
            <label for="password">密码</label>
            <input
              id="password"
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              disabled={loading()}
            />
          </div>
          
          <div class="form-options">
            <label class="checkbox-label">
              <input
                type="checkbox"
                checked={remember()}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>记住密码</span>
            </label>
          </div>
          
          <button type="submit" class="login-btn" disabled={loading()}>
            {loading() ? '登录中...' : '登 录'}
          </button>
        </form>
        
        <div class="demo-accounts">
          <p class="demo-title">演示账号（点击快速填充）：</p>
          <div class="demo-list">
            {demoAccounts.map((account) => (
              <button
                type="button"
                class="demo-btn"
                onClick={() => fillDemoAccount(account)}
                disabled={loading()}
              >
                <span class="demo-role">{account.roleLabel}</span>
                <span class="demo-user">{account.username}</span>
              </button>
            ))}
          </div>
          <p class="demo-tip">所有演示账号密码均为：123456</p>
        </div>
      </div>
    </div>
  )
}

export default Login
