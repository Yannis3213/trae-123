import { h } from 'preact'
import { useState } from 'preact/hooks'
import api from '../utils/api.js'

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const demoAccounts = [
    { username: 'admin', password: 'admin123', role: '系统管理员', desc: '全部权限，含冲突判定' },
    { username: 'clinic_mgr', password: 'mgr123', role: '朝阳门诊-门店经理', desc: '审批、分配、批量推进' },
    { username: 'finance', password: 'fin123', role: '财务-张静', desc: '金额核验、储值消费对账' },
    { username: 'nurse', password: 'nurse123', role: '导诊护士-王芳', desc: '会员核验、回访录入' },
    { username: 'auditor', password: 'audit123', role: '审计-赵磊', desc: '全流程审计、冲突处理' },
  ]

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!username || !password) {
      setError('请输入用户名和密码')
      return
    }
    setLoading(true)
    try {
      const res = await api.login({ username, password })
      onLogin(res)
      setTimeout(() => { window.location.hash = '#/' }, 100)
    } catch (e) {
      setError(e.message || '登录失败')
    } finally {
      setLoading(false)
    }
  }

  const fillAccount = (u, p) => {
    setUsername(u)
    setPassword(p)
    setError('')
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #1890ff 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    }}>
      <div style={{
        background: '#fff',
        borderRadius: 16,
        boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
        width: '100%',
        maxWidth: 960,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        overflow: 'hidden',
      }}>
        {/* 左侧品牌 */}
        <div style={{
          padding: 40,
          background: 'linear-gradient(135deg, #1890ff 0%, #096dd9 100%)',
          color: '#fff',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 36 }}>🦷</span>
              口腔连锁门诊
            </div>
            <div style={{ fontSize: 16, opacity: 0.9, marginBottom: 32 }}>
              批量导入后校验会员服务单系统
            </div>
            <div style={{
              background: 'rgba(255,255,255,0.15)',
              borderRadius: 12,
              padding: 20,
              backdropFilter: 'blur(10px)',
            }}>
              <div style={{ fontWeight: 600, marginBottom: 12, fontSize: 15 }}>核心能力</div>
              <ul style={{ listStyle: 'none', padding: 0, fontSize: 13, lineHeight: 2 }}>
                <li>✓ 会员服务单队列全流程管理</li>
                <li>✓ 批量导入校验+失败明细追踪</li>
                <li>✓ 角色边界核验+状态冲突保留原值</li>
                <li>✓ 储值/消费/回访证据链完整追溯</li>
                <li>✓ 处理轨迹+附件+审计备注留痕</li>
                <li>✓ 列表统计与明细数据一致</li>
              </ul>
            </div>
          </div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>
            © 2026 口腔连锁门诊管理系统 · v1.0.0
          </div>
        </div>

        {/* 右侧登录 */}
        <div style={{ padding: 40 }}>
          <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 8, color: '#262626' }}>欢迎登录</div>
          <div style={{ color: '#8c8c8c', marginBottom: 28, fontSize: 13 }}>请选择演示账号或输入凭据登录</div>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 500, color: '#595959' }}>用户名</label>
              <input
                type="text"
                value={username}
                onInput={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: '1px solid #d9d9d9',
                  fontSize: 14,
                  outline: 'none',
                }}
                onFocus={(e) => e.target.style.borderColor = '#1890ff'}
                onBlur={(e) => e.target.style.borderColor = '#d9d9d9'}
              />
            </div>
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 500, color: '#595959' }}>密码</label>
              <input
                type="password"
                value={password}
                onInput={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: '1px solid #d9d9d9',
                  fontSize: 14,
                  outline: 'none',
                }}
                onFocus={(e) => e.target.style.borderColor = '#1890ff'}
                onBlur={(e) => e.target.style.borderColor = '#d9d9d9'}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit(e)}
              />
            </div>

            {error && (
              <div class="alert alert-danger" style={{ marginBottom: 16 }}>
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                padding: '12px',
                background: 'linear-gradient(135deg, #1890ff 0%, #096dd9 100%)',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                fontSize: 15,
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.6 : 1,
                transition: 'all 0.2s',
              }}
            >
              {loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div style={{ marginTop: 28 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#595959', marginBottom: 12 }}>
              🔑 演示账号（点击快速填入）
            </div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr',
              gap: 8,
            }}>
              {demoAccounts.map((acc) => (
                <div
                  key={acc.username}
                  onClick={() => fillAccount(acc.username, acc.password)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid #f0f0f0',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    transition: 'all 0.2s',
                    background: username === acc.username ? '#e6f7ff' : '#fafafa',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#1890ff'; e.currentTarget.style.background = '#e6f7ff' }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#f0f0f0'; e.currentTarget.style.background = username === acc.username ? '#e6f7ff' : '#fafafa' }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#262626' }}>{acc.role}</div>
                    <div style={{ fontSize: 11, color: '#8c8c8c', marginTop: 2 }}>{acc.desc}</div>
                  </div>
                  <div style={{ fontSize: 11, color: '#1890ff', fontWeight: 500 }}>
                    {acc.username}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 20, fontSize: 12, color: '#8c8c8c', textAlign: 'center' }}>
            端口：前端 3010 / 后端 8010 | SQLite 本地数据库
          </div>
        </div>
      </div>
    </div>
  )
}
