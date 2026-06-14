import { Link, useRouterState, useNavigate } from '@tanstack/react-router'
import { useAuth, type UserRole } from '../lib/auth'
import { useState, useRef, useEffect, type ReactNode } from 'react'

const NAV_ITEMS = [
  { to: '/orders' as const, label: '备件订单列表', icon: '📋' },
  { to: '/batch' as const, label: '批量处理', icon: '⚡' },
  { to: '/overdue' as const, label: '到期预警', icon: '⚠️' },
  { to: '/stats' as const, label: '统计概览', icon: '📊' },
]

const ROLES: UserRole[] = ['服务顾问', '维修技师', '售后经理']

const ROLE_COLORS: Record<UserRole, string> = {
  服务顾问: 'bg-purple-100 text-purple-800',
  维修技师: 'bg-blue-100 text-blue-800',
  售后经理: 'bg-green-100 text-green-800',
}

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout, switchRole } = useAuth()
  const routerState = useRouterState()
  const navigate = useNavigate()
  const [roleOpen, setRoleOpen] = useState(false)
  const roleRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) {
        setRoleOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const currentPath = routerState.location.pathname

  const handleLogout = () => {
    logout()
    navigate({ to: '/login' })
  }

  return (
    <div className="min-h-screen flex bg-gray-100">
      <aside className="w-56 bg-white shadow-md flex flex-col flex-shrink-0">
        <div className="p-5 border-b border-gray-200">
          <h1 className="text-lg font-bold text-gray-900">4S店备件系统</h1>
          <p className="text-xs text-gray-400 mt-1">月底集中处理平台</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              currentPath === item.to ||
              (item.to === '/orders' && currentPath.startsWith('/orders'))
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="p-3 border-t border-gray-200">
          <button
            onClick={handleLogout}
            className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors"
          >
            <span>🚪</span>
            <span>退出登录</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white shadow-sm flex items-center justify-between px-6 flex-shrink-0">
          <h2 className="text-base font-semibold text-gray-800">
            {NAV_ITEMS.find(
              (i) =>
                currentPath === i.to ||
                (i.to === '/orders' && currentPath.startsWith('/orders')),
            )?.label ?? '4S店备件订单系统'}
          </h2>

          <div className="flex items-center gap-4">
            <div className="relative" ref={roleRef}>
              <button
                onClick={() => setRoleOpen(!roleOpen)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-md hover:bg-gray-50 transition-colors"
              >
                <span className="text-sm text-gray-700">
                  {user?.display_name ?? user?.username}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    ROLE_COLORS[(user?.role ?? '服务顾问') as UserRole]
                  }`}
                >
                  {user?.role ?? '服务顾问'}
                </span>
                <svg
                  className="w-4 h-4 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </button>

              {roleOpen && (
                <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded-md shadow-lg border border-gray-200 py-1 z-50">
                  <div className="px-3 py-1.5 text-xs text-gray-400 border-b border-gray-100">
                    切换角色（演示）
                  </div>
                  {ROLES.map((role) => (
                    <button
                      key={role}
                      onClick={async () => {
                        try {
                          await switchRole(role)
                          setRoleOpen(false)
                          window.location.reload()
                        } catch (e) {
                          alert(e instanceof Error ? e.message : '角色切换失败')
                        }
                      }}
                      className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex items-center justify-between ${
                        user?.role === role
                          ? 'text-blue-600 font-medium'
                          : 'text-gray-700'
                      }`}
                    >
                      <span>{role}</span>
                      {user?.role === role && (
                        <svg
                          className="w-4 h-4"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  )
}
