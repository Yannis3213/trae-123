import { Component, createSignal, onMount } from "solid-js";
import { useNavigate, A } from "@solidjs/router";
import { useAuth } from "../lib/auth";
import { Layout } from "../components/Layout";
import { api } from "../lib/api";
import type { Batch } from "../types";

const BatchesPage: Component = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [batches, setBatches] = createSignal<Batch[]>([]);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [loading, setLoading] = createSignal(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await api.listBatches({ page: page(), page_size: 20 });
      setBatches(data.items);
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
      return;
    }
    loadData();
  });

  const formatDate = (s: string) => new Date(s).toLocaleString();

  return (
    <Layout>
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-xl font-bold text-gray-800">批量导入批次</h2>
          <A
            href="/batch/import"
            class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
          >
            + 新建批量导入
          </A>
        </div>

        <div class="bg-white rounded-lg shadow overflow-hidden">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  批次号
                </th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  批次名称
                </th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  来源
                </th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  总数
                </th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  成功
                </th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  失败
                </th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  重复
                </th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  创建时间
                </th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  操作
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              {loading() ? (
                <tr>
                  <td colspan="9" class="px-4 py-8 text-center text-gray-400">
                    加载中...
                  </td>
                </tr>
              ) : batches().length === 0 ? (
                <tr>
                  <td colspan="9" class="px-4 py-8 text-center text-gray-400">
                    暂无批次数据
                  </td>
                </tr>
              ) : (
                batches().map((b) => (
                  <tr class="hover:bg-gray-50">
                    <td class="px-4 py-3 text-sm font-medium text-blue-600">
                      <A href={`/batch/${b.id}`}>{b.batch_no}</A>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-800">{b.batch_name}</td>
                    <td class="px-4 py-3 text-sm text-gray-500">
                      {b.source === "import"
                        ? "手动导入"
                        : b.source === "file_import"
                        ? "文件导入"
                        : b.source}
                    </td>
                    <td class="px-4 py-3 text-sm text-center text-gray-800">
                      {b.total_count}
                    </td>
                    <td class="px-4 py-3 text-sm text-center text-green-600 font-medium">
                      {b.success_count}
                    </td>
                    <td class="px-4 py-3 text-sm text-center text-red-600">
                      {b.failed_count}
                    </td>
                    <td class="px-4 py-3 text-sm text-center text-orange-600">
                      {b.duplicate_count}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-500">
                      {formatDate(b.created_at)}
                    </td>
                    <td class="px-4 py-3 text-sm">
                      <A href={`/batch/${b.id}`} class="text-blue-600 hover:underline">
                        详情
                      </A>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
};

export default BatchesPage;
