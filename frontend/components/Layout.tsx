import { useEffect, useState } from "preact/hooks";
import { api } from "../utils/api.ts";
import { currentUser, setUser } from "../utils/store.ts";

interface LayoutProps {
  children: preact.ComponentChildren;
  activeTab?: string;
}

export default function Layout({ children, activeTab }: LayoutProps) {
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      const token = api.getToken();
      if (!token) {
        window.location.href = "/";
        return;
      }

      try {
        const result = await api.getMe();
        setUser(result.user);
      } catch (_err) {
        api.setToken(null);
        window.location.href = "/";
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch (_err) {
      // Ignore
    }
    setUser(null);
    window.location.href = "/";
  };

  if (loading) {
    return (
      <div class="min-h-screen flex items-center justify-center bg-gray-50">
        <div class="text-center">
          <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p class="text-gray-600">加载中...</p>
        </div>
      </div>
    );
  }

  const user = currentUser.value;
  if (!user) {
    return null;
  }

  const tabs = [
    { id: "pending", name: "待确认", icon: "⏳" },
    { id: "abnormal", name: "异常", icon: "⚠️" },
    { id: "reviewed", name: "已复查", icon: "✅" },
  ];

  const getRoleBadgeClass = (role: string) => {
    switch (role) {
      case "registrar":
        return "bg-indigo-100 text-indigo-800";
      case "supervisor":
        return "bg-teal-100 text-teal-800";
      case "principal":
        return "bg-rose-100 text-rose-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <div class="min-h-screen bg-gray-50">
      <nav class="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-50">
        <div class="container mx-auto px-4">
          <div class="flex items-center justify-between h-16">
            <div class="flex items-center gap-4">
              <a href="/confirmations" class="flex items-center gap-2">
                <span class="text-2xl">🏫</span>
                <span class="font-bold text-gray-800 hidden sm:inline">膳食确认单管理系统</span>
              </a>
              <span class="text-gray-300 hidden sm:inline">|</span>
              <span class={`px-2 py-1 rounded-full text-xs font-medium ${getRoleBadgeClass(user.role)}`}>
                {user.role_name}
              </span>
            </div>

            <div class="hidden md:flex items-center gap-6">
              <div class="flex items-center gap-2 text-sm text-gray-600">
                <span class="text-lg">👤</span>
                <span>{user.name}</span>
              </div>
              <button
                onClick={handleLogout}
                class="px-3 py-1.5 text-sm text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
              >
                退出登录
              </button>
            </div>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              class="md:hidden p-2 text-gray-600"
            >
              <span class="text-xl">{mobileMenuOpen ? "✕" : "☰"}</span>
            </button>
          </div>

          {mobileMenuOpen && (
            <div class="md:hidden py-4 border-t border-gray-200">
              <div class="text-sm text-gray-600 mb-3">
                👤 {user.name} ({user.role_name})
              </div>
              <button
                onClick={handleLogout}
                class="w-full text-left px-2 py-2 text-sm text-red-600 hover:bg-red-50 rounded"
              >
                退出登录
              </button>
            </div>
          )}
        </div>
      </nav>

      <div class="bg-white border-b border-gray-200">
        <div class="container mx-auto px-4">
          <div class="flex gap-1">
            {tabs.map((tab) => (
              <a
                key={tab.id}
                href={`/confirmations?tab=${tab.id}`}
                class={`px-4 py-3 text-sm font-medium transition border-b-2 ${
                  activeTab === tab.id
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                <span class="mr-1">{tab.icon}</span>
                {tab.name}
              </a>
            ))}
          </div>
        </div>
      </div>

      <main class="container mx-auto px-4 py-6">
        {children}
      </main>

      <footer class="bg-white border-t border-gray-200 py-4 mt-8">
        <div class="container mx-auto px-4 text-center text-sm text-gray-500">
          <p>幼儿园-月底集中处理膳食确认单系统 v1.0.0 | 前端端口：3008 | 后端端口：8008</p>
        </div>
      </footer>
    </div>
  );
}
