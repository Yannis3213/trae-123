import { Link, Outlet, useNavigate, useLocation } from "@remix-run/react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "~/utils/api";

const allNavItems = [
  { label: "冷链配送单", to: "/orders", roles: ["履约专员", "城市经理", "团长运营"] },
  { label: "批量导入", to: "/batch/import", roles: ["履约专员", "城市经理"] },
  { label: "导入记录", to: "/batch", roles: ["履约专员", "城市经理", "团长运营"] },
  { label: "审计日志", to: "/audit", roles: ["履约专员", "城市经理", "团长运营"] },
];

export default function Layout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const userStr = localStorage.getItem("user");
    if (!token || !userStr) {
      navigate("/login", { replace: true });
      return;
    }
    try {
      setUser(JSON.parse(userStr));
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login", { replace: true });
  };

  if (!user && location.pathname !== "/login") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  const navItems = allNavItems.filter((item) =>
    user ? item.roles.includes(user.role) : false
  );

  if (location.pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen flex bg-gray-50">
      <aside className="w-60 bg-white border-r border-gray-200 flex flex-col">
        <div className="h-16 flex items-center px-6 border-b border-gray-200">
          <h1 className="text-base font-bold text-blue-600 truncate">冷链配送单管理</h1>
        </div>
        <nav className="flex-1 py-4">
          {navItems.map((item) => {
            const isActive =
              item.to === "/orders"
                ? location.pathname === "/orders" || location.pathname.startsWith("/orders/")
                : item.to === "/batch"
                ? location.pathname === "/batch" || location.pathname.startsWith("/batch/")
                : location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`block px-6 py-3 text-sm transition-colors ${
                  isActive
                    ? "bg-blue-50 text-blue-600 font-medium border-r-2 border-blue-600"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6">
          <h2 className="text-lg font-semibold text-gray-800">
            {navItems.find((item) => {
              if (item.to === "/orders") {
                return location.pathname === "/orders" || location.pathname.startsWith("/orders/");
              }
              if (item.to === "/batch") {
                return location.pathname === "/batch" || location.pathname.startsWith("/batch/");
              }
              return location.pathname === item.to;
            })?.label || ""}
          </h2>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600">
              {user?.display_name}（{user?.role}）
            </span>
            <button
              onClick={handleLogout}
              className="text-sm text-gray-500 hover:text-red-600 transition-colors"
            >
              退出登录
            </button>
          </div>
        </header>
        <main className="flex-1 p-6 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
