import { Link, useLocation } from "@tanstack/react-router"
import { useAuth } from "../../src/store/auth"
import { ROLE_LABEL } from "../../src/types"
import { cls } from "../../src/utils/cls"

const MENU = [
  { to: "/", label: "工作台", icon: "📊" },
  { to: "/orders", label: "抢修工单", icon: "🔧" },
  { to: "/orders/create", label: "新建工单", icon: "➕" },
  { to: "/batch", label: "批量处理", icon: "📦" },
]

export default function Sidebar() {
  const { user } = useAuth()
  const loc = useLocation()

  return (
    <aside className="w-60 bg-slate-900 text-slate-100 flex flex-col shrink-0">
      <div className="h-16 flex items-center px-5 border-b border-slate-800">
        <div className="text-2xl mr-2">💧</div>
        <div>
          <div className="font-semibold text-white leading-tight">水务抢修</div>
          <div className="text-[11px] text-slate-400 leading-tight">
            月底集中处理系统
          </div>
        </div>
      </div>

      {user && (
        <div className="px-4 py-3 border-b border-slate-800">
          <div className="text-sm font-medium">{user.full_name}</div>
          <div className="text-xs text-slate-400 mt-0.5">
            {ROLE_LABEL[user.role]}
          </div>
        </div>
      )}

      <nav className="flex-1 px-2 py-3 space-y-1">
        {MENU.map((item) => {
          const active =
            loc.pathname === item.to ||
            (item.to !== "/" && loc.pathname.startsWith(item.to))
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cls(
                "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors",
                active
                  ? "bg-water-600 text-white shadow"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="p-3 border-t border-slate-800 text-[11px] text-slate-500 space-y-1">
        <div>职责队列：按角色自动拆分</div>
        <div>状态：草稿 / 待复核 / 已归档</div>
      </div>
    </aside>
  )
}
