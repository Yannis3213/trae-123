import { createFileRoute, useRouter } from "@tanstack/react-router"
import { useState, useEffect } from "react"
import { useAuth } from "../store/auth"
import { cls } from "../utils/cls"

export const Route = createFileRoute("/login")({
  component: LoginPage,
})

function LoginPage() {
  const [username, setUsername] = useState("window01")
  const [password, setPassword] = useState("123456")
  const { login, isLoading, error, user, setError } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (user && typeof window !== "undefined") {
      router.navigate({ to: "/" })
    }
  }, [user, router])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await login(username, password)
      router.navigate({ to: "/" })
    } catch {}
  }

  const DEMO = [
    { u: "window01", n: "张小窗", r: "窗口人员" },
    { u: "meter01", n: "李抄表", r: "抄表主管" },
    { u: "manager01", n: "王营业", r: "营业经理" },
  ]

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">💧</div>
          <h1 className="text-2xl font-bold text-slate-800">
            水务营业厅-月底集中处理
          </h1>
          <p className="text-slate-500 mt-2 text-sm">
            抢修工单全流程办理系统
          </p>
        </div>

        <div className="card p-6">
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="label">账号</label>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入账号"
                autoComplete="username"
              />
            </div>
            <div>
              <label className="label">密码</label>
              <input
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="btn-primary w-full py-2.5"
            >
              {isLoading ? "登录中..." : "登录"}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="text-xs text-slate-500 mb-2.5">
              演示账号（密码均为 123456）：
            </div>
            <div className="space-y-1.5">
              {DEMO.map((d) => (
                <button
                  key={d.u}
                  type="button"
                  onClick={() => {
                    setUsername(d.u)
                    setPassword("123456")
                  }}
                  className={cls(
                    "w-full text-left px-3 py-2 rounded-md text-sm border transition-colors",
                    username === d.u
                      ? "bg-water-50 border-water-200 text-water-700"
                      : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                  )}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-medium">{d.n}</span>
                    <span className="text-xs text-slate-400">
                      [{d.r}] {d.u}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 text-center text-xs text-slate-400">
          前端 http://localhost:3002 &nbsp;·&nbsp; 后端 http://localhost:8002
        </div>
      </div>
    </div>
  )
}
