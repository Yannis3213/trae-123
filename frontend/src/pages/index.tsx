import { Component, createSignal, onMount, Show } from "solid-js";
import { A, useNavigate } from "@solidjs/router";
import { useAuth } from "../lib/auth";
import { Layout } from "../components/Layout";
import { StatusBadge } from "../components/StatusBadge";
import { api } from "../lib/api";
import { STATUS_LABELS, QUEUE_LABELS, ROLE_LABELS } from "../types";
import type { DispatchOrder } from "../types";

const DashboardPage: Component = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [myQueue, setMyQueue] = createSignal<any>(null);
  const [stats, setStats] = createSignal<any>(null);
  const [loading, setLoading] = createSignal(true);

  onMount(async () => {
    if (authLoading()) return;
    if (!user()) {
      navigate("/login");
      return;
    }
    try {
      const [queueData, dispatchData] = await Promise.all([
        api.getMyQueue(),
        api.listDispatches({ page_size: 5 }),
      ]);
      setMyQueue(queueData);
      setStats({
        total: dispatchData.total,
        ...queueData.stats,
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  });

  const queueType = () => user()?.queue_role || "";

  return (
    <Layout>
      <div class="space-y-6">
        <div class="bg-white rounded-lg shadow p-6">
          <h2 class="text-lg font-bold text-gray-800 mb-2">👋 欢迎回来</h2>
          <p class="text-gray-500 text-sm">
            当前角色：<span class="text-blue-600 font-medium">{ROLE_LABELS[user()?.role || ""] || user()?.role}</span>
            <span class="mx-2 text-gray-300">|</span>
            所属队列：<span class="text-purple-600 font-medium">{QUEUE_LABELS[queueType()] || queueType()}</span>
          </p>
        </div>

        <div class="grid grid-cols-4 gap-4">
          <div class="bg-white rounded-lg shadow p-5">
            <div class="text-3xl font-bold text-blue-600">
              {loading() ? "..." : stats()?.total || 0}
            </div>
            <div class="text-sm text-gray-500 mt-1">全部派遣单</div>
          </div>
          <div class="bg-white rounded-lg shadow p-5">
            <div class="text-3xl font-bold text-yellow-600">
              {loading() ? "..." : stats()?.pending_sign || 0}
            </div>
            <div class="text-sm text-gray-500 mt-1">待签收</div>
          </div>
          <div class="bg-white rounded-lg shadow p-5">
            <div class="text-3xl font-bold text-red-600">
              {loading() ? "..." : stats()?.abnormal_return || 0}
            </div>
            <div class="text-sm text-gray-500 mt-1">异常回传</div>
          </div>
          <div class="bg-white rounded-lg shadow p-5">
            <div class="text-3xl font-bold text-green-600">
              {loading() ? "..." : stats()?.sign_completed || 0}
            </div>
            <div class="text-sm text-gray-500 mt-1">签收完成</div>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-6">
          <div class="col-span-2 bg-white rounded-lg shadow p-6">
            <div class="flex items-center justify-between mb-4">
              <h3 class="font-bold text-gray-800">我队列中的派遣单</h3>
              <A href="/queues" class="text-sm text-blue-600 hover:underline">
                查看全部 →
              </A>
            </div>
            {loading() ? (
              <div class="text-gray-400 py-8 text-center">加载中...</div>
            ) : (
              <div class="space-y-2">
                {myQueue()?.items?.length === 0 ? (
                  <div class="text-gray-400 py-8 text-center">暂无数据</div>
                ) : (
                  (myQueue()?.items || []).map((item: DispatchOrder) => (
                    <div class="flex items-center justify-between p-3 bg-gray-50 rounded hover:bg-gray-100">
                      <div>
                        <span class="font-medium text-blue-600">{item.order_no}</span>
                        <span class="mx-2 text-gray-300">|</span>
                        <span class="text-sm text-gray-700">{item.student_name}</span>
                        <span class="mx-2 text-gray-300">·</span>
                        <span class="text-sm text-gray-500">{item.enterprise_name}</span>
                      </div>
                      <StatusBadge status={item.status} type="status" />
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div class="bg-white rounded-lg shadow p-6">
            <h3 class="font-bold text-gray-800 mb-4">快捷操作</h3>
            <div class="space-y-3">
              <A
                href="/queues"
                class="block p-3 bg-blue-50 hover:bg-blue-100 rounded text-blue-700 text-sm"
              >
                → 进入我的队列办理
              </A>
              <A
                href="/batch/import"
                class="block p-3 bg-green-50 hover:bg-green-100 rounded text-green-700 text-sm"
              >
                → 批量导入派遣单
              </A>
              <A
                href="/dispatches"
                class="block p-3 bg-purple-50 hover:bg-purple-100 rounded text-purple-700 text-sm"
              >
                → 查看全部派遣单
              </A>
              <A
                href="/audit"
                class="block p-3 bg-gray-50 hover:bg-gray-100 rounded text-gray-700 text-sm"
              >
                → 查看审计轨迹
              </A>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default DashboardPage;
