import { Component, createSignal } from "solid-js";
import { A, useNavigate } from "@solidjs/router";
import { useAuth } from "../lib/auth";
import { QUEUE_LABELS, ROLE_LABELS } from "../types";

export const Layout: Component<{ children: any }> = (props) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const queueType = user()?.queue_role || "";

  return (
    <div class="min-h-screen bg-gray-50">
      <header class="bg-white shadow-sm border-b">
        <div class="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div class="flex items-center space-x-6">
            <h1 class="text-xl font-bold text-gray-800">
              📋 职业技能学校实习派遣单管理系统
            </h1>
            <nav class="flex space-x-4">
              <A href="/" class="text-gray-600 hover:text-blue-600 px-3 py-1 rounded">
                工作台
              </A>
              <A href="/queues" class="text-gray-600 hover:text-blue-600 px-3 py-1 rounded">
                我的队列
              </A>
              <A href="/dispatches" class="text-gray-600 hover:text-blue-600 px-3 py-1 rounded">
                派遣单列表
              </A>
              <A href="/batches" class="text-gray-600 hover:text-blue-600 px-3 py-1 rounded">
                批量导入
              </A>
              <A href="/audit" class="text-gray-600 hover:text-blue-600 px-3 py-1 rounded">
                审计轨迹
              </A>
            </nav>
          </div>
          <div class="flex items-center space-x-4">
            <div class="text-sm text-gray-600">
              <span class="font-medium">{user()?.full_name}</span>
              <span class="mx-2 text-gray-300">|</span>
              <span class="text-blue-600">{ROLE_LABELS[user()?.role || ""] || user()?.role}</span>
            </div>
            <button
              onClick={handleLogout}
              class="text-sm text-gray-500 hover:text-red-500 px-3 py-1 border rounded"
            >
              退出登录
            </button>
          </div>
        </div>
      </header>

      <main class="max-w-7xl mx-auto px-4 py-6">{props.children}</main>
    </div>
  );
};
