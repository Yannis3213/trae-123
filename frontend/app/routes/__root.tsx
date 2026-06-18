import { Outlet, createRootRoute, Link, HeadContent, Scripts } from "@tanstack/react-router"
import { useEffect } from "react"
import { useAuth } from "~/store/auth"
import Sidebar from "~/components/Sidebar"
import TopBar from "~/components/TopBar"
import "~/styles/globals.css"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "水务营业厅-月底集中处理抢修工单系统" },
    ],
  }),
  component: RootComponent,
  notFoundComponent: () => (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-slate-700 mb-4">404</h1>
        <p className="text-slate-500 mb-6">页面不存在</p>
        <Link to="/" className="btn-primary">返回首页</Link>
      </div>
    </div>
  ),
})

function RootComponent() {
  const { init, user } = useAuth()

  useEffect(() => {
    init()
  }, [init])

  const pathname = typeof location !== "undefined" ? location.pathname : "/"
  const isLoginPage = pathname.startsWith("/login")

  if (isLoginPage) {
    return (
      <html lang="zh-CN">
        <head>
          <HeadContent />
        </head>
        <body>
          <div className="min-h-screen bg-gradient-to-br from-water-50 via-white to-slate-100">
            <Outlet />
          </div>
          <Scripts />
        </body>
      </html>
    )
  }

  return (
    <html lang="zh-CN">
      <head>
        <HeadContent />
      </head>
      <body>
        <div className="min-h-screen flex bg-slate-50">
          <Sidebar />
          <div className="flex-1 flex flex-col min-w-0">
            <TopBar />
            <main className="flex-1 p-6 overflow-auto">
              <Outlet />
            </main>
            <footer className="px-6 py-3 text-xs text-slate-400 border-t border-slate-200 bg-white">
              水务营业厅-月底集中处理抢修工单系统 · 前端端口 3002 · 后端端口 8002
            </footer>
          </div>
        </div>
        <Scripts />
      </body>
    </html>
  )
}
