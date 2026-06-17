import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  Link,
  useRouter,
  useNavigate,
  useLocation,
  useParams,
} from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { WorkOrdersPage } from "./pages/WorkOrdersPage";
import { WorkOrderDetailPage } from "./pages/WorkOrderDetailPage";
import { BatchImportPage } from "./pages/BatchImportPage";
import { NotFound, DefaultCatchBoundary } from "./components/Common";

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

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    router.navigate({ to: "/" });
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Outlet />
      </div>
    );
  }

  const isActive = (path: string) => location.pathname.startsWith(path);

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
                  to="/work-orders"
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

function RequireAuth() {
  const user = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!user) {
      navigate({ to: "/" });
    }
  }, [user, navigate]);
  if (!user) return <div className="p-8 text-gray-500">跳转中...</div>;
  return <Outlet />;
}

const rootRoute = createRootRoute({
  component: AppLayout,
  errorComponent: (props: any) => <DefaultCatchBoundary error={props.error} />,
  notFoundComponent: NotFound,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: LoginPage,
});

const authLayout = createRoute({
  getParentRoute: () => rootRoute,
  id: "_auth",
  component: RequireAuth,
});

const dashboardRoute = createRoute({
  getParentRoute: () => authLayout,
  path: "/dashboard",
  component: DashboardPage,
});

const workOrdersRoute = createRoute({
  getParentRoute: () => authLayout,
  path: "/work-orders",
  component: WorkOrdersPage,
});

const workOrderDetailRoute = createRoute({
  getParentRoute: () => authLayout,
  path: "/work-orders/$id",
  component: WorkOrderDetailPage,
});

const batchImportRoute = createRoute({
  getParentRoute: () => authLayout,
  path: "/batch-import",
  component: BatchImportPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  authLayout.addChildren([
    dashboardRoute,
    workOrdersRoute,
    workOrderDetailRoute,
    batchImportRoute,
  ]),
]);

export { routeTree };
