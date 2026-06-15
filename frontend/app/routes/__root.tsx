import { createRootRoute, Outlet, Link, useNavigate } from "@tanstack/react-router";
import { useAuthStore, useUiStore } from "~/lib/store";
import { STATUS_DISPLAY, ROLE_DISPLAY } from "~/lib/types";
import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "../styles/index.css";

export const Route = createRootRoute({
  component: RootLayout,
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
    },
  },
});

function RootLayout() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const fetchCurrentUser = useAuthStore((state) => state.fetchCurrentUser);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const navigate = useNavigate();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient) {
      fetchCurrentUser();
    }
  }, [isClient, fetchCurrentUser]);

  const handleLogout = () => {
    logout();
    navigate({ to: "/login" });
  };

  return (
    <QueryClientProvider client={queryClient}>
      {!isClient || !user ? (
        <div className="min-h-screen bg-gray-50">
          <Outlet />
        </div>
      ) : (
        <div className="min-h-screen flex bg-gray-50">
      <aside
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 bg-white border-r border-gray-200 overflow-hidden flex-shrink-0`}
      >
        <div className="p-4 border-b border-gray-200">
          <h1 className="text-lg font-bold text-primary-700">
            供应链金融平台
          </h1>
          <p className="text-xs text-gray-500 mt-1">应收确权管理系统</p>
        </div>

        <nav className="p-2">
          <Link
            to="/"
            className="sidebar-link"
            activeProps={{ className: "sidebar-link sidebar-link-active" }}
          >
            <span className="mr-3">📊</span>
            工作台
          </Link>

          <div className="sidebar-link font-medium">
            <span className="mr-3">📋</span>
            应收确权单
          </div>
          <div className="ml-4">
            <Link
              to="/receivables"
              className="sidebar-link text-sm"
              activeProps={{ className: "sidebar-link sidebar-link-active text-sm" }}
            >
              应收账款
            </Link>
            <Link
              to="/receivables/registration"
              className="sidebar-link text-sm"
              activeProps={{ className: "sidebar-link sidebar-link-active text-sm" }}
            >
              确权登记
            </Link>
            <Link
              to="/receivables/verification"
              className="sidebar-link text-sm"
              activeProps={{ className: "sidebar-link sidebar-link-active text-sm" }}
            >
              回款核销
            </Link>
          </div>

          <Link
            to="/batch"
            className="sidebar-link"
            activeProps={{ className: "sidebar-link sidebar-link-active" }}
          >
            <span className="mr-3">📦</span>
            批量导入结果
          </Link>
        </nav>

        <div className="absolute bottom-0 w-64 p-4 border-t border-gray-200 bg-white">
          <div className="text-sm">
            <p className="font-medium text-gray-700">{user.name}</p>
            <p className="text-xs text-gray-500">{user.role_display}</p>
          </div>
          <button
            onClick={handleLogout}
            className="mt-2 text-xs text-gray-500 hover:text-gray-700"
          >
            退出登录
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
          <button
            onClick={toggleSidebar}
            className="p-2 hover:bg-gray-100 rounded"
          >
            {sidebarOpen ? "◀" : "▶"}
          </button>

          <div className="flex items-center space-x-4">
            <span className="text-sm text-gray-600">
              当前身份:{" "}
              <span className="font-medium text-primary-600">
                {user.role_display}
              </span>
            </span>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
      )}
    </QueryClientProvider>
  );
}
