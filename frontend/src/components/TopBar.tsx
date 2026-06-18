import { Link, useRouter } from "@tanstack/react-router"
import { useAuth } from "../store/auth"
import { ROLE_LABEL } from "../types"

export default function TopBar() {
  const { user, logout } = useAuth()
  const router = useRouter()

  const onLogout = () => {
    logout()
    router.navigate({ to: "/login" })
  }

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center px-6 gap-4 shrink-0">
      <div className="flex-1 min-w-0">
        <h1 className="text-lg font-semibold text-slate-800 truncate">
          水务营业厅 - 抢修工单办理
        </h1>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <div className="hidden md:flex items-center gap-2 text-slate-600">
          <span className="badge bg-water-50 text-water-700 border-water-200">
            {user ? ROLE_LABEL[user.role] : "-"}
          </span>
          <span>{user?.full_name || "未登录"}</span>
        </div>
        <Link to="/batch" className="btn-secondary">
          📦 批量处理
        </Link>
        <button onClick={onLogout} className="btn-ghost">
          🚪 退出
        </button>
      </div>
    </header>
  )
}
