// AppLayout island：客户端交互需要（导航高亮、退出登录等）
import { useMemo } from "preact/hooks";
import { getCurrentUser, clearAuth } from "../utils/auth.ts";
import { useEffect, useState } from "preact/hooks";

interface AppLayoutProps {
  children: any;
}

const navItems = [
  { href: "/complaints", label: "退货入库单队列", icon: "📦" },
  { href: "/imports", label: "批量导入", icon: "📥" },
];

export default function AppLayout({ children }: AppLayoutProps) {
  const [user, setUser] = useState<ReturnType<typeof getCurrentUser>>(null);
  const [pathname, setPathname] = useState<string>(typeof window !== "undefined" ? window.location.pathname : "/complaints");

  useEffect(() => {
    setUser(getCurrentUser());
    setPathname(window.location.pathname);
  }, []);

  const handleLogout = () => {
    clearAuth();
    window.location.href = "/login";
  };

  const roleBadgeClass = useMemo(() => {
    switch (user?.role) {
      case "库管员":
        return "bg-blue-100 text-blue-700 border-blue-200";
      case "仓储主管":
        return "bg-purple-100 text-purple-700 border-purple-200";
      case "运营经理":
        return "bg-green-100 text-green-700 border-green-200";
      default:
        return "bg-gray-100 text-gray-700 border-gray-200";
    }
  }, [user?.role]);

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-8">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🏭</span>
                <span className="font-bold text-gray-900 text-lg">
                  仓储配送中心 - 退货入库管理
                </span>
              </div>
              <div className="flex gap-1">
                {navItems.map((item) => {
                  const isActive =
                    item.href === pathname ||
                    (item.href !== "/" && pathname.startsWith(item.href));
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                        isActive
                          ? "bg-blue-50 text-blue-700"
                          : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                      }`}
                    >
                      <span>{item.icon}</span>
                      {item.label}
                    </a>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {user && (
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${roleBadgeClass}`}
                  >
                    {user.role}
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white text-sm font-medium">
                      {user.real_name.charAt(0)}
                    </div>
                    <span className="text-sm text-gray-700 font-medium">
                      {user.real_name}
                    </span>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="ml-2 inline-flex items-center px-3 py-1.5 text-sm text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                  >
                    退出登录
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
