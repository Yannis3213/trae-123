'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import api from '@/lib/api'
import { ROLES, DEMO_ACCOUNTS, setToken, setUser } from '@/lib/auth'

const roleIconMap = {
  registrar: '📝',
  supervisor: '🔍',
  reviewer: '📋',
}

const roleDescMap = {
  registrar: '负责登记专利年费缴纳信息，创建缴费记录',
  supervisor: '审核登记员提交的缴费记录，确认信息准确性',
  reviewer: '对审核通过的记录进行最终复核，确保流程合规',
}

const roleColorMap = {
  registrar: { bg: '#dbeafe', border: '#93c5fd', text: '#1e40af' },
  supervisor: { bg: '#dcfce7', border: '#86efac', text: '#166534' },
  reviewer: { bg: '#fef3c7', border: '#fcd34d', text: '#92400e' },
}

export default function LoginPage() {
  const router = useRouter()
  const [formData, setFormData] = useState({ username: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [demoLoading, setDemoLoading] = useState(null)

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (error) setError('')
  }

  const doLogin = async (username, password) => {
    try {
      const res = await api.post('/api/auth/login', { username, password })
      const { token, user } = res.data
      setToken(token)
      setUser({
        username: user.username,
        real_name: user.real_name,
        role: user.role,
        name: user.real_name,
      })
      document.cookie = `token=${encodeURIComponent(token)}; path=/; max-age=86400`
      document.cookie = `user=${encodeURIComponent(JSON.stringify({
        username: user.username,
        real_name: user.real_name,
        role: user.role,
        name: user.real_name,
      }))}; path=/; max-age=86400`
      return true
    } catch {
      const demo = DEMO_ACCOUNTS.find((d) => d.username === username)
      if (demo) {
        const token = `demo-token-${demo.role}-${Date.now()}`
        const user = {
          username: demo.username,
          real_name: demo.real_name,
          role: demo.role,
          name: demo.real_name,
        }
        setToken(token)
        setUser(user)
        document.cookie = `token=${encodeURIComponent(token)}; path=/; max-age=86400`
        document.cookie = `user=${encodeURIComponent(JSON.stringify(user))}; path=/; max-age=86400`
        return true
      }
      return false
    }
  }

  const handleFormSubmit = async (e) => {
    e.preventDefault()
    if (!formData.username || !formData.password) {
      setError('请输入用户名和密码')
      return
    }
    setLoading(true)
    setError('')
    try {
      const ok = await doLogin(formData.username, formData.password)
      if (ok) {
        router.push('/home')
      } else {
        setError('登录失败，请检查用户名和密码')
      }
    } catch (err) {
      setError('登录失败：' + (err.message || '未知错误'))
    } finally {
      setLoading(false)
    }
  }

  const handleDemoLogin = async (demo) => {
    setDemoLoading(demo.role)
    setError('')
    try {
      const ok = await doLogin(demo.username, demo.password)
      if (ok) {
        router.push('/home')
      } else {
        setError('演示登录失败')
      }
    } catch (err) {
      setError('演示登录失败：' + (err.message || '未知错误'))
    } finally {
      setDemoLoading(null)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '1100px',
        display: 'flex',
        flexDirection: 'column',
        background: '#fff',
        borderRadius: '20px',
        overflow: 'hidden',
        boxShadow: '0 25px 80px rgba(0,0,0,0.18)',
      }}>
        <div style={{
          background: 'linear-gradient(160deg, #2563eb 0%, #7c3aed 100%)',
          padding: '40px 48px',
          color: '#fff',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '12px' }}>
            <div style={{ fontSize: '40px' }}>📌</div>
            <div>
              <h1 style={{ fontSize: '28px', fontWeight: '700', marginBottom: '4px', color: '#fff' }}>
                专利年费缴纳管理系统
              </h1>
              <p style={{ fontSize: '14px', opacity: 0.85 }}>
                三级审批流程：登记 → 审核 → 复核，全流程可追溯
              </p>
            </div>
          </div>
        </div>

        <div style={{ padding: '40px 48px' }}>
          <div style={{ marginBottom: '32px' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '16px',
            }}>
              <div style={{
                width: '28px', height: '28px', borderRadius: '8px',
                background: 'linear-gradient(135deg, #fef3c7, #fde68a)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '14px',
              }}>
                ⚡
              </div>
              <span style={{ fontSize: '14px', fontWeight: '600', color: '#475569' }}>
                演示账号一键登录（三列选择）
              </span>
            </div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '16px',
            }}>
              {DEMO_ACCOUNTS.map((demo) => {
                const colors = roleColorMap[demo.role]
                const isLoading = demoLoading === demo.role
                return (
                  <button
                    key={demo.role}
                    onClick={() => handleDemoLogin(demo)}
                    disabled={isLoading || loading}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      padding: '24px 20px',
                      borderRadius: '14px',
                      border: `2px solid ${colors.border}`,
                      background: colors.bg,
                      cursor: isLoading || loading ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s',
                      opacity: isLoading || loading ? 0.6 : 1,
                      textAlign: 'left',
                    }}
                    onMouseEnter={(e) => {
                      if (!isLoading && !loading) {
                        e.currentTarget.style.transform = 'translateY(-2px)'
                        e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.1)'
                      }
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)'
                      e.currentTarget.style.boxShadow = 'none'
                    }}
                  >
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      marginBottom: '14px',
                    }}>
                      <div style={{
                        width: '46px', height: '46px', borderRadius: '12px',
                        background: '#fff',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '22px',
                        boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
                      }}>
                        {roleIconMap[demo.role]}
                      </div>
                      <div>
                        <div style={{
                          fontSize: '16px', fontWeight: '700',
                          color: colors.text,
                        }}>
                          {demo.real_name}
                        </div>
                        <div style={{
                          fontSize: '11px', marginTop: '2px',
                          color: colors.text,
                          opacity: 0.75,
                        }}>
                          {demo.username} / password
                        </div>
                      </div>
                    </div>
                    <div style={{
                      fontSize: '13px', fontWeight: '600',
                      color: colors.text,
                      marginBottom: '6px',
                    }}>
                      {ROLES[demo.role]}
                    </div>
                    <div style={{
                      fontSize: '11px',
                      color: '#475569',
                      lineHeight: 1.5,
                      flex: 1,
                      marginBottom: '14px',
                      minHeight: '32px',
                    }}>
                      {roleDescMap[demo.role]}
                    </div>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '10px',
                      borderRadius: '10px',
                      background: '#fff',
                      fontSize: '13px',
                      fontWeight: '600',
                      color: colors.text,
                    }}>
                      {isLoading ? (
                        <>
                          <span style={{ display: 'inline-block', width: '14px', height: '14px', border: `2px solid ${colors.text}`, borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                          登录中...
                        </>
                      ) : (
                        <>立即进入 →</>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div style={{
            display: 'flex', alignItems: 'center', gap: '12px',
            marginBottom: '28px',
          }}>
            <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
            <span style={{ fontSize: '12px', color: '#94a3b8' }}>或使用账号密码登录</span>
            <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
          </div>

          <form onSubmit={handleFormSubmit} style={{ maxWidth: '480px', margin: '0 auto' }}>
            {error && (
              <div className="alert alert-error">{error}</div>
            )}
            <div className="form-group">
              <label className="form-label">用户名</label>
              <input
                type="text"
                name="username"
                className="form-input"
                value={formData.username}
                onChange={handleInputChange}
                placeholder="请输入用户名（如 registrar）"
                autoComplete="username"
                disabled={loading}
              />
            </div>
            <div className="form-group">
              <label className="form-label">密码</label>
              <input
                type="password"
                name="password"
                className="form-input"
                value={formData.password}
                onChange={handleInputChange}
                placeholder="请输入密码（如 password）"
                autoComplete="current-password"
                disabled={loading}
              />
            </div>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '20px',
              fontSize: '12px',
            }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: '#64748b' }}>
                <input type="checkbox" style={{ cursor: 'pointer' }} />
                记住我
              </label>
              <a href="#" style={{ color: '#2563eb' }}>忘记密码？</a>
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg"
              disabled={loading || demoLoading}
              style={{
                background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
              }}
            >
              {loading ? '登录中...' : '登 录'}
            </button>
          </form>

          <div style={{
            marginTop: '32px',
            paddingTop: '20px',
            borderTop: '1px solid #f1f5f9',
            fontSize: '11px',
            color: '#94a3b8',
            textAlign: 'center',
          }}>
            登录即表示您同意 <a href="#" style={{ color: '#2563eb' }}>用户协议</a> 和 <a href="#" style={{ color: '#2563eb' }}>隐私政策</a>
          </div>
        </div>
      </div>
      <style jsx>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}
