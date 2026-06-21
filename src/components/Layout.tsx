import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { ClipboardList, BarChart3, LogOut, Leaf } from 'lucide-react'
import { useAuthStore, ROLE_LABELS } from '@/store/auth'

const navItems = [
  { to: '/orders', label: '采购单队列', icon: ClipboardList },
  { to: '/statistics', label: '统计面板', icon: BarChart3 },
]

export default function Layout() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="flex h-screen bg-gray-900">
      <aside className="w-60 bg-[#0f172a] flex flex-col shrink-0">
        <div className="flex items-center gap-2 px-5 py-5 border-b border-gray-800">
          <Leaf className="text-emerald-500" size={24} />
          <span className="text-white font-bold text-lg tracking-wide">生鲜采购追溯</span>
        </div>
        <nav className="flex-1 py-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-5 py-3 text-sm transition-colors ${
                  isActive
                    ? 'bg-emerald-500/10 text-emerald-400 border-r-2 border-emerald-500'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
                }`
              }
            >
              <item.icon size={18} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-gray-800">
          <div className="text-xs text-gray-600 text-center">v1.0.0</div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-gray-800 border-b border-gray-700 flex items-center justify-between px-6 shrink-0">
          <div />
          <div className="flex items-center gap-4">
            {user && (
              <>
                <span className="text-gray-300 text-sm">{user.display_name}</span>
                <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">
                  {ROLE_LABELS[user.role]}
                </span>
                <button
                  onClick={handleLogout}
                  className="text-gray-400 hover:text-red-400 transition-colors ml-2"
                  title="退出登录"
                >
                  <LogOut size={18} />
                </button>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
