import { Component, createSignal, onMount, createEffect } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { useAuth } from "../lib/auth";
import { Layout } from "../components/Layout";
import { DispatchTable } from "../components/DispatchTable";
import { StatusBadge } from "../components/StatusBadge";
import { api } from "../lib/api";
import { STATUS_LABELS, QUEUE_LABELS } from "../types";
import type { DispatchOrder } from "../types";

const QueuesPage: Component = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = createSignal("my");
  const [statusFilter, setStatusFilter] = createSignal("");
  const [keyword, setKeyword] = createSignal("");
  const [items, setItems] = createSignal<DispatchOrder[]>([]);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(20);
  const [loading, setLoading] = createSignal(false);
  const [stats, setStats] = createSignal<any>({});

  const queueType = () => {
    if (activeTab() === "my") return user()?.queue_role || "";
    return activeTab();
  };

  const loadData = async () => {
    if (!queueType()) return;
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page: page(),
        page_size: pageSize(),
      };
      if (statusFilter()) params.status = statusFilter();
      if (keyword()) params.keyword = keyword();

      const data = await api.getQueue(queueType(), params);
      setItems(data.items);
      setTotal(data.total);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    if (!queueType()) return;
    try {
      const s = await api.getQueueStats(queueType());
      setStats(s);
    } catch (e) {
      console.error(e);
    }
  };

  createEffect(() => {
    if (user()) {
      loadData();
      loadStats();
    }
  });

  onMount(() => {
    if (!user()) {
      navigate("/login");
    }
  });

  const handleSearch = (e: Event) => {
    e.preventDefault();
    setPage(1);
    loadData();
  };

  const tabs = [
    { key: "my", label: "我的队列" },
    { key: "admission_consultant", label: "招生顾问队列" },
    { key: "academic_director", label: "教务主管队列" },
    { key: "school_admin", label: "校务负责人队列" },
  ];

  return (
    <Layout>
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-xl font-bold text-gray-800">队列管理</h2>
        </div>

        <div class="bg-white rounded-lg shadow">
          <div class="border-b">
            <div class="flex">
              {tabs.map((tab) => (
                <button
                  onClick={() => {
                    setActiveTab(tab.key);
                    setPage(1);
                  }}
                  class={`px-6 py-3 text-sm font-medium border-b-2 transition ${
                    activeTab() === tab.key
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div class="p-4 border-b bg-gray-50">
            <div class="flex items-center space-x-6">
              <div class="flex space-x-2">
                <button
                  onClick={() => {
                    setStatusFilter("");
                    setPage(1);
                    loadData();
                  }}
                  class={`px-3 py-1 text-sm rounded ${
                    !statusFilter()
                      ? "bg-blue-600 text-white"
                      : "bg-white text-gray-600 border hover:bg-gray-50"
                  }`}
                >
                  全部 {stats()?.total || 0}
                </button>
                <button
                  onClick={() => {
                    setStatusFilter("pending_sign");
                    setPage(1);
                    loadData();
                  }}
                  class={`px-3 py-1 text-sm rounded ${
                    statusFilter() === "pending_sign"
                      ? "bg-yellow-500 text-white"
                      : "bg-white text-gray-600 border hover:bg-gray-50"
                  }`}
                >
                  待签收 {stats()?.pending_sign || 0}
                </button>
                <button
                  onClick={() => {
                    setStatusFilter("abnormal_return");
                    setPage(1);
                    loadData();
                  }}
                  class={`px-3 py-1 text-sm rounded ${
                    statusFilter() === "abnormal_return"
                      ? "bg-red-500 text-white"
                      : "bg-white text-gray-600 border hover:bg-gray-50"
                  }`}
                >
                  异常回传 {stats()?.abnormal_return || 0}
                </button>
                <button
                  onClick={() => {
                    setStatusFilter("sign_completed");
                    setPage(1);
                    loadData();
                  }}
                  class={`px-3 py-1 text-sm rounded ${
                    statusFilter() === "sign_completed"
                      ? "bg-green-500 text-white"
                      : "bg-white text-gray-600 border hover:bg-gray-50"
                  }`}
                >
                  签收完成 {stats()?.sign_completed || 0}
                </button>
              </div>

              <form onSubmit={handleSearch} class="flex space-x-2 ml-auto">
                <input
                  type="text"
                  value={keyword()}
                  onInput={(e) => setKeyword(e.target.value)}
                  placeholder="搜索派遣单号/学生/企业"
                  class="px-3 py-1.5 text-sm border rounded focus:ring-2 focus:ring-blue-500 w-64"
                />
                <button
                  type="submit"
                  class="px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  搜索
                </button>
              </form>
            </div>
          </div>

          <div class="p-4">
            {loading() ? (
              <div class="text-center py-12 text-gray-400">加载中...</div>
            ) : (
              <DispatchTable items={items()} />
            )}

            <div class="flex items-center justify-between mt-4 text-sm text-gray-500">
              <span>共 {total()} 条记录</span>
              <div class="flex space-x-1">
                <button
                  disabled={page() <= 1}
                  onClick={() => {
                    setPage(page() - 1);
                    loadData();
                  }}
                  class="px-3 py-1 border rounded disabled:opacity-30 hover:bg-gray-50"
                >
                  上一页
                </button>
                <span class="px-3 py-1">第 {page()} 页</span>
                <button
                  disabled={page() * pageSize() >= total()}
                  onClick={() => {
                    setPage(page() + 1);
                    loadData();
                  }}
                  class="px-3 py-1 border rounded disabled:opacity-30 hover:bg-gray-50"
                >
                  下一页
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default QueuesPage;
