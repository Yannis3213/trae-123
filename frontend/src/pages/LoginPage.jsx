import { signal } from '@preact/signals'
import { login } from '../api.js'
import { setUser } from '../store.js'

const username = signal('')
const password = signal('')
const error = signal('')
const loading = signal(false)

export function LoginPage() {
  async function handleSubmit(e) {
    e.preventDefault()
    error.value = ''
    loading.value = true
    try {
      const user = await login(username.value, password.value)
      setUser(user)
    } catch (e) {
      error.value = e.error || '登录失败'
    } finally {
      loading.value = false
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#0f172a',
        background: 'radial-gradient(ellipse at top, #1e293b 0%, #0f172a 70%)',
      }}
    >
      <div
        style={{
          width: '400px',
          backgroundColor: '#1e293b',
          borderRadius: '12px',
          padding: '40px',
          border: '1px solid #334155',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '12px',
              backgroundColor: '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
              fontSize: '24px',
            }}
          >
            🔧
          </div>
          <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#f1f5f9', margin: '0 0 4px' }}>
            维修服务平台
          </h1>
          <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
            批量导入后校验返修工单系统
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}>
              用户名
            </label>
            <input
              type="text"
              value={username.value}
              onInput={(e) => (username.value = e.target.value)}
              placeholder="输入用户名"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #334155',
                backgroundColor: '#0f172a',
                color: '#f1f5f9',
                fontSize: '14px',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}>
              密码
            </label>
            <input
              type="password"
              value={password.value}
              onInput={(e) => (password.value = e.target.value)}
              placeholder="输入密码"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #334155',
                backgroundColor: '#0f172a',
                color: '#f1f5f9',
                fontSize: '14px',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {error.value && (
            <div
              style={{
                marginBottom: '16px',
                padding: '8px 12px',
                borderRadius: '6px',
                backgroundColor: '#fee2e2',
                color: '#ef4444',
                fontSize: '13px',
              }}
            >
              {error.value}
            </div>
          )}

          <button
            type="submit"
            disabled={loading.value}
            style={{
              width: '100%',
              padding: '10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#f59e0b',
              color: '#1e293b',
              fontSize: '14px',
              fontWeight: 700,
              cursor: loading.value ? 'not-allowed' : 'pointer',
              opacity: loading.value ? 0.6 : 1,
            }}
          >
            {loading.value ? '登录中...' : '登录'}
          </button>
        </form>

        <div style={{ marginTop: '24px', padding: '12px', borderRadius: '8px', backgroundColor: '#0f172a', border: '1px solid #334155' }}>
          <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 8px', fontWeight: 600 }}>演示账号</p>
          <div style={{ fontSize: '11px', color: '#94a3b8', lineHeight: 1.8 }}>
            <div>客服专员：kefu01 / demo123</div>
            <div>师傅调度：diaodu01 / demo123</div>
            <div>服务经理：jingli01 / demo123</div>
          </div>
        </div>
      </div>
    </div>
  )
}
