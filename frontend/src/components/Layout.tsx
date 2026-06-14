import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { RoleSwitcher } from './RoleSwitcher'
import { ClipboardList, ScrollText, Zap } from 'lucide-react'

const navItems = [
  { to: '/replacement-orders', label: '更换单列表', icon: ClipboardList },
  { to: '/audit-trail', label: '审计轨迹', icon: ScrollText },
]

export function Layout() {
  const location = useLocation()

  return (
    <div className="flex h-screen bg-slate-100">
      <aside className="w-60 bg-slate-800 flex flex-col shrink-0">
        <div className="px-5 py-5 border-b border-slate-700">
          <div className="flex items-center gap-2">
            <Zap size={22} className="text-amber-500" />
            <h1 className="text-white font-bold text-base">备件更换单系统</h1>
          </div>
          <p className="text-slate-400 text-xs mt-1">光伏运维管理平台</p>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive =
              location.pathname === item.to || location.pathname.startsWith(item.to + '/')
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                  isActive
                    ? 'bg-amber-500/15 text-amber-400 font-medium'
                    : 'text-slate-300 hover:bg-slate-700/50 hover:text-white'
                }`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
        <div className="px-3 py-4 border-t border-slate-700">
          <RoleSwitcher />
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
