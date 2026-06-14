import { useState, useEffect, type ReactNode } from "react";
import { Outlet, useNavigate, useLoaderData, json, type LoaderFunction, useLocation } from "@remix-run/react";
import type { MetaFunction } from "@remix-run/node";
import { useAuth, type UserRole } from "~/utils/hooks/useAuth";
import { RoleSwitcher } from "~/components/RoleSwitcher";
import { ConfirmModal } from "~/components/ConfirmModal";

export const meta: MetaFunction = () => {
  return [{ title: "访客预约管理系统" }];
};

interface StatsData {
  total: number;
  pending: number;
  completed: number;
  exception: number;
}

interface MenuItem {
  key: string;
  label: string;
  icon: ReactNode;
  roles: UserRole[];
}

const MENU_ITEMS: MenuItem[] = [
  {
    key: "registration",
    label: "访客预约登记",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
    ),
    roles: ["front_desk", "manager"],
  },
  {
    key: "verification",
    label: "过程核验",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
    roles: ["security", "manager"],
  },
  {
    key: "review",
    label: "复核归档",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
      </svg>
    ),
    roles: ["manager"],
  },
  {
    key: "ledger",
    label: "台账",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
    roles: ["front_desk", "security", "manager"],
  },
  {
    key: "audit",
    label: "审计记录",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    roles: ["manager"],
  },
];

const STATS_CARDS = [
  { key: "total", label: "预约总数", color: "blue", icon: "📊" },
  { key: "pending", label: "待处理", color: "yellow", icon: "⏳" },
  { key: "completed", label: "已完成", color: "green", icon: "✅" },
  { key: "exception", label: "异常", color: "red", icon: "⚠️" },
] as const;

export const loader: LoaderFunction = async () => {
  return json({
    initialStats: {
      total: 128,
      pending: 23,
      completed: 98,
      exception: 7,
    },
  });
};

export default function AppointmentsLayout() {
  const { user, isAuthenticated, currentRole, logout, token } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { initialStats } = useLoaderData<typeof loader>();
  const [activeMenu, setActiveMenu] = useState("registration");
  const [stats, setStats] = useState<StatsData>(initialStats);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    const path = location.pathname;
    if (path.includes("/appointments/registration")) {
      setActiveMenu("registration");
    } else if (path.includes("/appointments/verification")) {
      setActiveMenu("verification");
    } else if (path.includes("/appointments/review")) {
      setActiveMenu("review");
    } else if (path.includes("/appointments/ledger")) {
      setActiveMenu("ledger");
    } else if (path.includes("/appointments/audit")) {
      setActiveMenu("audit");
    } else if (path.match(/\/appointments\/\d+/)) {
    } else if (path === "/appointments" || path === "/appointments/") {
      navigate("/appointments/registration", { replace: true });
    }
  }, [location.pathname, navigate]);

  const fetchStats = async (role: UserRole) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/statistics?role=${role}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error("Failed to fetch stats:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = (role: UserRole) => {
    fetchStats(role);
  };

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const filteredMenuItems = MENU_ITEMS.filter((item) => item.roles.includes(currentRole));

  const getStatsColorClass = (color: string) => {
    const colors: Record<string, { bg: string; text: string; light: string }> = {
      blue: { bg: "bg-blue-500", text: "text-blue-600", light: "bg-blue-50" },
      yellow: { bg: "bg-yellow-500", text: "text-yellow-600", light: "bg-yellow-50" },
      green: { bg: "bg-green-500", text: "text-green-600", light: "bg-green-50" },
      red: { bg: "bg-red-500", text: "text-red-600", light: "bg-red-50" },
    };
    return colors[color] || colors.blue;
  };

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col fixed h-full z-20">
        <div className="h-16 flex items-center px-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-900">访客管理</h1>
              <p className="text-xs text-gray-500">Visitor System</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 overflow-y-auto">
          <div className="mb-4">
            <p className="px-3 text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              业务模块
            </p>
            <div className="space-y-1">
              {filteredMenuItems.slice(0, 3).map((item) => (
                <button
                  key={item.key}
                  onClick={() => navigate(`/appointments/${item.key}`)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-all ${
                    activeMenu === item.key
                      ? "bg-primary-50 text-primary-700 font-medium"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <span className={activeMenu === item.key ? "text-primary-600" : "text-gray-400"}>
                    {item.icon}
                  </span>
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="px-3 text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              数据管理
            </p>
            <div className="space-y-1">
              {filteredMenuItems.slice(3).map((item) => (
                <button
                  key={item.key}
                  onClick={() => navigate(`/appointments/${item.key}`)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-all ${
                    activeMenu === item.key
                      ? "bg-primary-50 text-primary-700 font-medium"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  <span className={activeMenu === item.key ? "text-primary-600" : "text-gray-400"}>
                    {item.icon}
                  </span>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </nav>

        <div className="p-3 border-t border-gray-200">
          <div className="bg-gray-50 rounded-lg p-3">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center">
                <span className="text-primary-700 font-semibold">{user.name.charAt(0)}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">{user.name}</p>
                <p className="text-xs text-gray-500 truncate">@{user.username}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              退出登录
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 ml-64 flex flex-col">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold text-gray-900">
              {MENU_ITEMS.find((item) => item.key === activeMenu)?.label || "访客预约管理系统"}
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <RoleSwitcher onRoleChange={handleRoleChange} />
            <div className="w-px h-6 bg-gray-200"></div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                <span className="text-primary-700 text-sm font-semibold">{user.name.charAt(0)}</span>
              </div>
              <span className="text-sm font-medium text-gray-700">{user.name}</span>
            </div>
          </div>
        </header>

        <div className="px-6 py-4 bg-white border-b border-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {STATS_CARDS.map((card) => {
              const colors = getStatsColorClass(card.color);
              return (
                <div
                  key={card.key}
                  className={`rounded-xl p-4 border border-gray-200 ${colors.light} transition-transform hover:scale-[1.02]`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600 mb-1">{card.label}</p>
                      <p className={`text-2xl font-bold ${colors.text}`}>
                        {loading ? (
                          <span className="inline-block w-12 h-8 bg-gray-200 rounded animate-pulse"></span>
                        ) : (
                          stats[card.key as keyof StatsData]
                        )}
                      </p>
                    </div>
                    <div className={`w-12 h-12 ${colors.bg} rounded-xl flex items-center justify-center text-2xl`}>
                      {card.icon}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <main className="flex-1 p-6 overflow-auto">
          <Outlet context={{ activeMenu, currentRole, stats }} />
        </main>
      </div>

      <ConfirmModal
        isOpen={showLogoutModal}
        title="确认退出登录"
        message="您确定要退出当前账户吗？"
        confirmText="退出登录"
        cancelText="取消"
        type="warning"
        onConfirm={confirmLogout}
        onCancel={() => setShowLogoutModal(false)}
      />
    </div>
  );
}
