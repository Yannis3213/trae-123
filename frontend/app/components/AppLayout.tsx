import { Link, useLocation, useNavigate } from "@remix-run/react";
import { useEffect, useState } from "react";
import { getCurrentUser, logout } from "~/utils/api";
import type { User } from "~/types";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const currentUser = getCurrentUser();
    if (!currentUser) {
      navigate("/login");
      return;
    }
    setUser(currentUser);
  }, [navigate]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const navItems = [
    { path: "/", label: "工单列表", icon: "📋" },
    { path: "/import", label: "批量导入", icon: "📥" },
    { path: "/ledgers", label: "离线台账", icon: "📚" },
  ];

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      <aside className="w-64 bg-water-900 text-white flex flex-col">
        <div className="p-6 border-b border-water-700">
          <h1 className="text-xl font-bold">🚰 水务营业厅</h1>
          <p className="text-water-300 text-sm mt-1">抢修工单校验系统</p>
        </div>

        <nav className="flex-1 p-4">
          <ul className="space-y-2">
            {navItems.map((item) => (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                    location.pathname === item.path
                      ? "bg-water-700 text-white"
                      : "text-water-200 hover:bg-water-800"
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="p-4 border-t border-water-700">
          <div className="bg-water-800 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-water-600 flex items-center justify-center text-white font-bold">
                {user.name.charAt(0)}
              </div>
              <div>
                <div className="font-medium">{user.name}</div>
                <div className="text-water-300 text-sm">{user.roleName}</div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="mt-3 w-full py-2 text-sm text-water-300 hover:text-white transition-colors"
            >
              退出登录
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <header className="bg-white border-b border-gray-200 px-8 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              抢修工单管理
            </h2>
            <p className="text-sm text-gray-500">
              批量导入后校验 - 三环节审核流程
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-sm text-gray-500">当前角色</div>
              <div className="font-medium text-water-600">{user.roleName}</div>
            </div>
          </div>
        </header>

        <div className="p-8">{children}</div>
      </main>
    </div>
  );
}
