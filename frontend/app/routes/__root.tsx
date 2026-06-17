import {
  createRootRoute,
  Outlet,
  Link,
  useRouter,
  useLocation,
  useNavigate,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useState, useEffect } from "react";

type User = {
  id: number;
  username: string;
  role: string;
  name: string;
  role_label: string;
};

function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    const raw = localStorage.getItem("user");
    setUser(raw ? JSON.parse(raw) : null);
  }, []);
  return user;
}

function AppLayout() {
  const user = useAuth();
  const router = useRouter();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user && location.pathname !== "/") {
      navigate({ to: "/" });
    } else if (user && location.pathname === "/") {
      navigate({ to: "/dashboard" });
    }
  }, [user, location.pathname, navigate]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    router.navigate({ to: "/" });
  };

  const isActive = (path: string) => location.pathname.startsWith(path);

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Outlet />
      </div>
    );
  }

  if (location.pathname === "/") {
    return <div className="p-8 text-gray-500">跳转中...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center space-x-8">
              <div className="text-xl font-bold text-gray-900">
                长租公寓 · 维修工单校验系统
              </div>
              <nav className="flex space-x-4">
                <Link
                  to="/dashboard"
                  className={`px-3 py-2 rounded-md text-sm font-medium ${
                    isActive("/dashboard")
                      ? "bg-blue-50 text-blue-700"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  工作台
                </Link>
                <Link
                  to={"/work-orders" as any}
                  className={`px-3 py-2 rounded-md text-sm font-medium ${
                    isActive("/work-orders")
                      ? "bg-blue-50 text-blue-700"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  维修工单
                </Link>
                <Link
                  to="/batch-import"
                  className={`px-3 py-2 rounded-md text-sm font-medium ${
                    isActive("/batch-import")
                      ? "bg-blue-50 text-blue-700"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  批量导入
                </Link>
              </nav>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-sm text-gray-600">
                <span className="font-medium text-gray-900">{user.name}</span>
                <span className="ml-2 px-2 py-0.5 bg-gray-100 rounded text-xs">
                  {user.role_label}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                退出
              </button>
            </div>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Outlet />
      </main>
    </div>
  );
}

function DefaultCatchBoundary({ error }: { error: Error }) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6">
        <div className="text-red-600 font-semibold text-lg mb-2">出错了</div>
        <div className="text-gray-700 text-sm">{error.message}</div>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6 text-center">
        <div className="text-6xl mb-4">404</div>
        <div className="text-gray-700 text-lg mb-4">页面未找到</div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  component: () => (
    <RootDocument>
      <AppLayout />
    </RootDocument>
  ),
  errorComponent: (props: any) => <DefaultCatchBoundary error={props.error} />,
  notFoundComponent: NotFound,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>长租公寓 · 维修工单校验系统</title>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
