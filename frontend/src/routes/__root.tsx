import {
  createRootRoute,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getUser, clearToken, User, ROLE_LABELS } from "../lib/api";

function Layout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const u = getUser();
    if (u) setUser(u);
    else if (!location.pathname.startsWith("/login")) {
      navigate({ to: "/login" });
    }
  }, [location.pathname]);

  const handleLogout = () => {
    clearToken();
    setUser(null);
    navigate({ to: "/login" });
  };

  if (location.pathname.startsWith("/login") || !user) {
    return <>{children}</>;
  }

  const navItems = [
    { to: "/", label: "工作台", icon: "📊" },
    { to: "/manuscripts", label: "稿件审核单", icon: "📋" },
  ];
  if (user.role === "registrar") {
    navItems.push({ to: "/manuscripts/new", label: "登记新稿件", icon: "➕" });
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📰</span>
            <div>
              <h1 className="text-lg font-bold text-gray-900 leading-tight">
                新闻采编中心 · 稿件审核单系统
              </h1>
              <p className="text-xs text-gray-500 leading-tight">
                月底集中处理 · 责任链追溯
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-sm font-medium text-gray-800">
                {user.real_name}
                <span
                  className={`ml-2 inline-block px-2 py-0.5 text-xs rounded-full ${
                    user.role === "registrar"
                      ? "bg-purple-100 text-purple-700"
                      : user.role === "supervisor"
                      ? "bg-blue-100 text-blue-700"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {ROLE_LABELS[user.role]}
                </span>
              </div>
              <div className="text-xs text-gray-500">{user.department}</div>
            </div>
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 text-sm rounded-md text-gray-600 hover:bg-gray-100 border border-gray-200"
            >
              退出登录
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-gray-100">
          <nav className="flex gap-1 -mb-px">
            {navItems.map((item) => {
              const active =
                item.to === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                    active
                      ? "border-primary-600 text-primary-700 bg-primary-50/50"
                      : "border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300"
                  }`}
                >
                  <span className="mr-1.5">{item.icon}</span>
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>
      <footer className="bg-white border-t border-gray-200 py-4 text-center text-xs text-gray-400">
        新闻采编中心-月底集中处理稿件审核单系统 · SQLite 本地数据库
      </footer>
    </div>
  );
}

export const Route = createRootRoute({
  component: () => (
    <Layout>
      <Outlet />
    </Layout>
  ),
  notFoundComponent: () => (
    <Layout>
      <div className="text-center py-24">
        <h2 className="text-2xl font-bold text-gray-700">404 · 页面不存在</h2>
        <Link
          to="/"
          className="mt-4 inline-block text-primary-600 hover:underline"
        >
          返回首页
        </Link>
      </div>
    </Layout>
  ),
});
