import { Component, createSignal, onMount } from "solid-js";
import { useParams, A } from "@solidjs/router";
import { useAuth } from "../../lib/auth";
import { Layout } from "../../components/Layout";
import { api } from "../../lib/api";
import type { Batch } from "../../types";

const BatchDetailPage: Component = () => {
  const params = useParams();
  const { user } = useAuth();
  const [batch, setBatch] = createSignal<Batch | null>(null);
  const [records, setRecords] = createSignal<any[]>([]);
  const [filter, setFilter] = createSignal("");
  const [loading, setLoading] = createSignal(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const id = parseInt(params.id);
      const [batchData, recordsData] = await Promise.all([
        api.getBatch(id),
        api.getBatchRecords(id, filter() || undefined),
      ]);
      setBatch(batchData);
      setRecords(recordsData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    if (!user()) return;
    loadData();
  });

  const formatDate = (s: string) => new Date(s).toLocaleString();

  const failureCategory = (msg: string) => {
    if (!msg) return { label: "", cls: "" };
    if (msg.includes("缺材料")) return { label: "缺材料", cls: "bg-red-100 text-red-700 border-red-200" };
    if (msg.includes("逾期")) return { label: "逾期", cls: "bg-yellow-100 text-yellow-700 border-yellow-200" };
    if (msg.includes("退回")) return { label: "退回", cls: "bg-purple-100 text-purple-700 border-purple-200" };
    if (msg.includes("并发冲突")) return { label: "并发冲突", cls: "bg-orange-100 text-orange-700 border-orange-200" };
    return { label: "", cls: "" };
  };

  const statusLabel = (s: string) => {
    const map: Record<string, string> = {
      success: "成功",
      failed: "失败",
      duplicate: "重复",
    };
    return map[s] || s;
  };

  const statusColor = (s: string) => {
    const map: Record<string, string> = {
      success: "text-green-600 bg-green-50",
      failed: "text-red-600 bg-red-50",
      duplicate: "text-orange-600 bg-orange-50",
    };
    return map[s] || "text-gray-600 bg-gray-50";
  };

  if (loading()) {
    return (
      <Layout>
        <div class="text-center py-12 text-gray-400">加载中...</div>
      </Layout>
    );
  }

  if (!batch()) {
    return (
      <Layout>
        <div class="text-center py-12 text-gray-400">批次不存在</div>
      </Layout>
    );
  }

  const b = batch()!;

  return (
    <Layout>
      <div class="space-y-4">
        <div>
          <A href="/batches" class="text-sm text-gray-500 hover:text-blue-600">
            ← 返回批次列表
          </A>
          <h2 class="text-xl font-bold text-gray-800 mt-1">
            批次详情 - {b.batch_no}
          </h2>
        </div>

        <div class="bg-white rounded-lg shadow p-6">
          <div class="grid grid-cols-6 gap-4">
            <div>
              <div class="text-gray-500 text-sm">批次名称</div>
              <div class="font-medium mt-1">{b.batch_name}</div>
            </div>
            <div>
              <div class="text-gray-500 text-sm">来源</div>
              <div class="font-medium mt-1">
                {b.source === "import"
                  ? "手动导入"
                  : b.source === "file_import"
                  ? "文件导入"
                  : b.source}
              </div>
            </div>
            <div>
              <div class="text-gray-500 text-sm">总数</div>
              <div class="font-medium mt-1 text-lg">{b.total_count}</div>
            </div>
            <div>
              <div class="text-green-600 text-sm">成功</div>
              <div class="font-medium mt-1 text-lg text-green-600">
                {b.success_count}
              </div>
            </div>
            <div>
              <div class="text-red-600 text-sm">失败</div>
              <div class="font-medium mt-1 text-lg text-red-600">
                {b.failed_count}
              </div>
            </div>
            <div>
              <div class="text-orange-600 text-sm">重复</div>
              <div class="font-medium mt-1 text-lg text-orange-600">
                {b.duplicate_count}
              </div>
            </div>
          </div>
          <div class="mt-4 pt-4 border-t text-sm text-gray-500">
            创建时间：{formatDate(b.created_at)}
            {b.remark && <span className="ml-4">备注：{b.remark}</span>}
          </div>
        </div>

        <div class="bg-white rounded-lg shadow">
          <div class="p-4 border-b bg-gray-50 flex items-center justify-between">
            <h3 class="font-bold text-gray-800">导入明细</h3>
            <div class="flex space-x-2">
              <button
                onClick={() => {
                  setFilter("");
                  loadData();
                }}
                class={`px-3 py-1 text-sm rounded ${
                  !filter()
                    ? "bg-blue-600 text-white"
                    : "bg-white border text-gray-600"
                }`}
              >
                全部
              </button>
              <button
                onClick={() => {
                  setFilter("success");
                  loadData();
                }}
                class={`px-3 py-1 text-sm rounded ${
                  filter() === "success"
                    ? "bg-green-600 text-white"
                    : "bg-white border text-gray-600"
                }`}
              >
                成功
              </button>
              <button
                onClick={() => {
                  setFilter("failed");
                  loadData();
                }}
                class={`px-3 py-1 text-sm rounded ${
                  filter() === "failed"
                    ? "bg-red-600 text-white"
                    : "bg-white border text-gray-600"
                }`}
              >
                失败
              </button>
              <button
                onClick={() => {
                  setFilter("duplicate");
                  loadData();
                }}
                class={`px-3 py-1 text-sm rounded ${
                  filter() === "duplicate"
                    ? "bg-orange-600 text-white"
                    : "bg-white border text-gray-600"
                }`}
              >
                重复
              </button>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-gray-200">
              <thead class="bg-gray-50">
                <tr>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">
                    行号
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">
                    派遣单号
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">
                    状态
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">
                    原始数据
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500">
                    错误/备注
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200">
                {records().length === 0 ? (
                  <tr>
                    <td colspan="5" class="px-4 py-8 text-center text-gray-400">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  records().map((r) => (
                    <tr class="hover:bg-gray-50">
                      <td class="px-4 py-3 text-sm text-gray-500">
                        {r.row_index}
                      </td>
                      <td class="px-4 py-3 text-sm text-blue-600 font-medium">
                        {r.order_no || "-"}
                      </td>
                      <td class="px-4 py-3">
                        <span
                          class={`px-2 py-1 text-xs font-medium rounded ${statusColor(
                            r.status
                          )}`}
                        >
                          {statusLabel(r.status)}
                        </span>
                      </td>
                      <td class="px-4 py-3 text-xs text-gray-600 max-w-xs">
                        <div class="truncate">
                          {r.raw_data?.student_name || "-"} ·{" "}
                          {r.raw_data?.enterprise_name || "-"}
                        </div>
                      </td>
                      <td class="px-4 py-3 text-xs text-red-600 max-w-xs">
                        {r.error_message && failureCategory(r.error_message).label && (
                          <span class={`inline-block px-1.5 py-0.5 text-xs rounded border mr-1 ${failureCategory(r.error_message).cls}`}>
                            {failureCategory(r.error_message).label}
                          </span>
                        )}
                        {r.error_message || "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default BatchDetailPage;
