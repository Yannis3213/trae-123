import { Component, createSignal, onMount, createEffect } from "solid-js";
import { useNavigate, A } from "@solidjs/router";
import { useAuth } from "../lib/auth";
import { Layout } from "../components/Layout";
import { DispatchTable } from "../components/DispatchTable";
import { api } from "../lib/api";
import type { DispatchOrder } from "../types";

const DispatchesPage: Component = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = createSignal("");
  const [mainStatusFilter, setMainStatusFilter] = createSignal("");
  const [stepFilter, setStepFilter] = createSignal("");
  const [keyword, setKeyword] = createSignal("");
  const [items, setItems] = createSignal<DispatchOrder[]>([]);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(20);
  const [loading, setLoading] = createSignal(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page: page(),
        page_size: pageSize(),
      };
      if (statusFilter()) params.status = statusFilter();
      if (mainStatusFilter()) params.main_status = mainStatusFilter();
      if (stepFilter()) params.current_step = stepFilter();
      if (keyword()) params.keyword = keyword();

      const data = await api.listDispatches(params);
      setItems(data.items);
      setTotal(data.total);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    if (!user()) {
      navigate("/login");
    } else {
      loadData();
    }
  });

  const handleSearch = (e: Event) => {
    e.preventDefault();
    setPage(1);
    loadData();
  };

  return (
    <Layout>
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-xl font-bold text-gray-800">实习派遣单列表</h2>
        </div>

        <div class="bg-white rounded-lg shadow p-4">
          <form onSubmit={handleSearch} class="flex flex-wrap items-center gap-4">
            <div class="flex items-center space-x-2">
              <label class="text-sm text-gray-600">状态：</label>
              <select
                value={statusFilter()}
                onChange={(e) => setStatusFilter(e.target.value)}
                class="px-3 py-1.5 text-sm border rounded"
              >
                <option value="">全部</option>
                <option value="pending_sign">待签收</option>
                <option value="abnormal_return">异常回传</option>
                <option value="sign_completed">签收完成</option>
              </select>
            </div>

            <div class="flex items-center space-x-2">
              <label class="text-sm text-gray-600">主流程：</label>
              <select
                value={mainStatusFilter()}
                onChange={(e) => setMainStatusFilter(e.target.value)}
                class="px-3 py-1.5 text-sm border rounded"
              >
                <option value="">全部</option>
                <option value="enterprise_internship">企业实习</option>
                <option value="position_match">岗位匹配</option>
                <option value="return_visit">回访评价</option>
                <option value="completed">已完成</option>
              </select>
            </div>

            <div class="flex items-center space-x-2">
              <label class="text-sm text-gray-600">环节：</label>
              <select
                value={stepFilter()}
                onChange={(e) => setStepFilter(e.target.value)}
                class="px-3 py-1.5 text-sm border rounded"
              >
                <option value="">全部</option>
                <option value="correct">补正</option>
                <option value="process">办理</option>
                <option value="archive">归档</option>
              </select>
            </div>

            <div class="flex space-x-2 ml-auto">
              <input
                type="text"
                value={keyword()}
                onInput={(e) => setKeyword(e.target.value)}
                placeholder="搜索派遣单号/学生/企业/学号"
                class="px-3 py-1.5 text-sm border rounded w-64"
              />
              <button
                type="submit"
                class="px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                搜索
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("");
                  setMainStatusFilter("");
                  setStepFilter("");
                  setKeyword("");
                  setPage(1);
                  loadData();
                }}
                class="px-4 py-1.5 text-sm bg-gray-100 text-gray-600 rounded hover:bg-gray-200"
              >
                重置
              </button>
            </div>
          </form>
        </div>

        <div class="bg-white rounded-lg shadow">
          {loading() ? (
            <div class="text-center py-12 text-gray-400">加载中...</div>
          ) : (
            <DispatchTable items={items()} />
          )}

          <div class="flex items-center justify-between p-4 text-sm text-gray-500 border-t">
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
    </Layout>
  );
};

export default DispatchesPage;
