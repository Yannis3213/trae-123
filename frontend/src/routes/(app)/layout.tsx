import { A, Outlet, useNavigate } from "@solidjs/router";
import { Component, createEffect, Show } from "solid-js";
import { authStore } from "~/store/auth";
import { ROLE_NAMES } from "~/lib/types";

const AppLayout: Component = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = authStore();

  createEffect(() => {
    if (!isAuthenticated()) {
      navigate("/login");
    }
  });

  const menuItems = [
    { path: "/bills", label: "能耗账单列表", icon: "📋" },
    { path: "/queue", label: "我的队列", icon: "📥" },
    { path: "/batch", label: "批量处理", icon: "📦" },
    { path: "/import", label: "导入校验", icon: "📥" },
    { path: "/modules/meter-reading", label: "能耗抄表", icon: "🔌" },
    { path: "/modules/bill-generation", label: "账单生成", icon: "📄" },
    { path: "/modules/payment-verification", label: "缴费核销", icon: "💰" },
    { path: "/audit", label: "审计轨迹", icon: "🔍" },
  ];

  return (
    <Show when={isAuthenticated() && user()}>
      <div class="min-h-screen bg-gray-100">
        <header class="bg-white shadow-md">
          <div class="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
            <div class="flex items-center space-x-8">
              <h1 class="text-xl font-bold text-gray-800">产业园物业-能耗账单系统</h1>
              <div class="flex items-center space-x-1 text-sm">
                <span class="text-gray-500">当前角色：</span>
                <span class="font-medium text-blue-600">
                  {user()?.role ? ROLE_NAMES[user()!.role] : "未知"}
                </span>
              </div>
              <div class="flex items-center space-x-1 text-sm">
                <span class="text-gray-500">经办人：</span>
                <span class="font-medium text-gray-700">{user()?.name}</span>
              </div>
            </div>
            <div class="flex items-center space-x-4">
              <A
                href="/"
                class="text-sm text-gray-600 hover:text-blue-600"
              >
                首页
              </A>
              <button
                onClick={logout}
                class="text-sm text-red-600 hover:text-red-800"
              >
                退出登录
              </button>
            </div>
          </div>
        </header>

        <div class="flex">
          <aside class="w-56 bg-white shadow-sm min-h-screen">
            <nav class="p-4 space-y-1">
              {menuItems.map((item) => (
                <A
                  href={item.path}
                  class="flex items-center space-x-3 px-3 py-2 text-sm text-gray-700 rounded-lg hover:bg-blue-50 hover:text-blue-600 transition-colors"
                  activeClass="bg-blue-50 text-blue-600"
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </A>
              ))}
            </nav>
          </aside>

          <main class="flex-1 p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </Show>
  );
};

export default AppLayout;
