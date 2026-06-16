import { useState, useEffect } from "preact/hooks";
import { UserInfo, DashboardStatistics, ROLE_LABELS } from "../utils/types.ts";
import { apiRequest } from "../utils/api.ts";
import DashboardCards from "../components/DashboardCards.tsx";

export default function DashboardPage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [stats, setStats] = useState<DashboardStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState("dashboard");

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    const token = localStorage.getItem("token");

    if (!token || !userStr) {
      window.location.href = "/login";
      return;
    }

    try {
      const userData = JSON.parse(userStr);
      setUser(userData);
      loadStats();
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
      return;
    }
  }, []);

  const loadStats = async () => {
    try {
      const response = await apiRequest<DashboardStatistics>("/statistics/dashboard");
      if (response.code === 0 && response.data) {
        setStats(response.data);
      } else {
        setError(response.message || "加载失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = (e: Event) => {
    e.preventDefault();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  const getMenuItems = (user: UserInfo) => {
    const items: { key: string; label: string; href: string }[] = [
      { key: "dashboard", label: "统计概览", href: "/dashboard" },
    ];

    if (user.role === "clerk") {
      items.push({ key: "orders-initiate", label: "发起/补正", href: "/orders/initiate" });
    }
    if (user.role === "supervisor") {
      items.push({ key: "orders-handle", label: "办理", href: "/orders/handle" });
    }
    if (user.role === "reviewer") {
      items.push({ key: "orders-review", label: "复核归档", href: "/orders/review" });
    }

    items.push({ key: "orders-all", label: "全部补货计划单", href: "/orders" });
    items.push({ key: "batch-imports", label: "批量导入结果", href: "/batch-imports" });

    return items;
  };

  if (loading) {
    return (
      <div class="min-h-screen bg-gray-50 flex items-center justify-center">
        <div class="text-gray-500">加载中...</div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const menuItems = getMenuItems(user);

  return (
    <div class="min-h-screen bg-gray-50">
      <nav class="bg-white shadow-sm border-b">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="flex justify-between h-16">
            <div class="flex items-center">
              <h1 class="text-xl font-bold text-primary-700">
                跨境电商-批量导入后校验补货计划单系统
              </h1>
            </div>
            <div class="flex items-center gap-4">
              <span class="text-sm text-gray-600">
                <span class="font-medium">{user.real_name}</span>
                <span class="mx-2 text-gray-300">|</span>
                <span class="text-primary-600">{ROLE_LABELS[user.role]}</span>
              </span>
              <a
                href="/login"
                onClick={handleLogout}
                class="text-sm text-gray-600 hover:text-red-600 cursor-pointer"
              >
                退出登录
              </a>
            </div>
          </div>
        </div>
      </nav>

      <div class="bg-white border-b">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="flex gap-1 overflow-x-auto">
            {menuItems.map((item) => (
              <a
                key={item.key}
                href={item.href}
                class={`px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  currentPage === item.key
                    ? "border-primary-500 text-primary-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </div>

      <main class="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {error && (
          <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">
            {error}
            <button
              onClick={loadStats}
              class="ml-4 text-sm underline hover:no-underline"
            >
              重试
            </button>
          </div>
        )}

        {stats && (
          <div>
            <div class="mb-6">
              <h2 class="text-2xl font-bold text-gray-900">统计概览</h2>
              <p class="text-gray-500 mt-1">实时统计补货计划单各状态数据</p>
            </div>

            <DashboardCards stats={stats} userRole={user.role} />

            <div class="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div class="bg-white rounded-lg shadow-sm p-6">
                <h3 class="text-lg font-semibold text-gray-900 mb-4">📊 状态说明</h3>
                <div class="space-y-2 text-sm">
                  <div class="flex items-center gap-2">
                    <span class="w-3 h-3 rounded-full bg-gray-400"></span>
                    <span>待提交 - 新创建的补货计划单</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="w-3 h-3 rounded-full bg-blue-500"></span>
                    <span>待审核 - 已提交，等待审核主管办理</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="w-3 h-3 rounded-full bg-red-500"></span>
                    <span>已退回 - 审核不通过，需要补正</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="w-3 h-3 rounded-full bg-yellow-500"></span>
                    <span>已补正 - 已完成补正，等待重新审核</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="w-3 h-3 rounded-full bg-green-500"></span>
                    <span>审核通过 - 审核主管已通过，等待复核</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="w-3 h-3 rounded-full bg-purple-500"></span>
                    <span>已复核 - 复核负责人已通过，等待归档</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="w-3 h-3 rounded-full bg-gray-600"></span>
                    <span>已归档 - 流程完成，已归档</span>
                  </div>
                </div>
              </div>

              <div class="bg-white rounded-lg shadow-sm p-6">
                <h3 class="text-lg font-semibold text-gray-900 mb-4">💡 操作指引</h3>
                <div class="space-y-3 text-sm text-gray-600">
                  {user.role === "clerk" && (
                    <>
                      <p>1. 在「发起/补正」页面批量导入或新增补货计划单</p>
                      <p>2. 核对信息无误后，点击「提交审核」</p>
                      <p>3. 如被退回，在「发起/补正」页面找到状态为「已退回」的单据进行补正</p>
                      <p>4. 补正完成后重新提交审核</p>
                    </>
                  )}
                  {user.role === "supervisor" && (
                    <>
                      <p>1. 在「办理」页面查看待审核的补货计划单</p>
                      <p>2. 核对信息，确认无误后点击「审核通过」</p>
                      <p>3. 如信息有误，点击「退回补正」并填写异常原因</p>
                      <p>4. 补正后的单据会重新出现在待审核列表中</p>
                    </>
                  )}
                  {user.role === "reviewer" && (
                    <>
                      <p>1. 在「复核归档」页面查看待复核的补货计划单</p>
                      <p>2. 复核信息，确认无误后点击「复核通过」</p>
                      <p>3. 复核通过后，可点击「归档」完成整个流程</p>
                      <p>4. 已归档的单据可在「全部补货计划单」中查看</p>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
