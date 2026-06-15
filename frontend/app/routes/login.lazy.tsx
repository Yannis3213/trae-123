import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useAuthStore } from '~/lib/store'
import { UserRole } from '~/lib/types'

function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const login = useAuthStore((s) => s.login)
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await login(username, password)
      navigate({ to: '/' })
    } catch (err: any) {
      setError(err.message || '登录失败')
    }
  }

  const demoAccounts = [
    { username: 'registrar', name: '应收确权登记员', role: UserRole.Registrar, password: 'registrar123' },
    { username: 'auditor', name: '应收确权审核主管', role: UserRole.Auditor, password: 'auditor123' },
    { username: 'reviewer', name: '供应链金融平台复核负责人', role: UserRole.Reviewer, password: 'reviewer123' },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-100 rounded-xl mb-4">
            <svg className="w-8 h-8 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">供应链金融平台</h1>
          <p className="text-gray-500 mt-1">应收确权单管理系统</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input w-full"
              placeholder="请输入用户名"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input w-full"
              placeholder="请输入密码"
            />
          </div>

          <button type="submit" className="btn btn-primary w-full">
            登录
          </button>
        </form>

        <div className="mt-6">
          <p className="text-sm text-gray-500 mb-3 text-center">演示账号快速登录</p>
          <div className="space-y-2">
            {demoAccounts.map((acc) => (
              <button
                key={acc.username}
                onClick={async () => {
                  try {
                    await login(acc.username, acc.password)
                    navigate({ to: '/' })
                  } catch (err: any) {
                    setError(err.message || '登录失败')
                  }
                }}
                className="w-full px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-left"
              >
                <span className="font-medium text-gray-900">{acc.name}</span>
                <span className="text-gray-400 ml-2">({acc.username}/{acc.password})</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export const Route = createLazyFileRoute('/login')({
  component: LoginPage,
})
