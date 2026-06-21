import { useState, useEffect } from "preact/hooks";
import { api, getRoleName, getStatusColor } from "../utils/api.ts";
import Layout from "./Layout.tsx";

interface Transfer {
  id: number;
  transfer_no: string;
  prescription_id: number;
  consultation_id: number;
  status: string;
  current_handler_role: string;
  current_handler_name: string | null;
  version: number;
  abnormal_type: string | null;
  abnormal_reason: string | null;
  evidence: string | null;
  supplement_content: string | null;
  original_value: string | null;
  is_overdue: number;
  is_returned: number;
  returned_reason: string | null;
  created_by: number;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  patient_name: string;
  diagnosis: string;
  prescription_no: string;
}

export default function TransferList() {
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);
  const [filters, setFilters] = useState({
    keyword: "",
    status: "",
    is_overdue: "",
    is_returned: "",
    abnormal_type: "",
  });
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchOperation, setBatchOperation] = useState("accept");
  const [batchRemark, setBatchRemark] = useState("");

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
    loadTransfers();
  }, [filters, showAll]);

  const loadTransfers = async () => {
    setLoading(true);
    try {
      const params = {
        keyword: filters.keyword || undefined,
        status: filters.status || undefined,
        is_overdue: filters.is_overdue ? filters.is_overdue === "true" : undefined,
        is_returned: filters.is_returned ? filters.is_returned === "true" : undefined,
        abnormal_type: filters.abnormal_type || undefined,
      };

      const resp = showAll
        ? await api.getAllTransfers(params)
        : await api.getTransfers(params);

      if (resp.success && resp.data) {
        setTransfers(resp.data as Transfer[]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAll = (e: Event) => {
    const checked = (e.target as HTMLInputElement).checked;
    if (checked) {
      setSelectedIds(transfers.map((t) => t.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    }
  };

  const handleBatchOperation = async () => {
    if (selectedIds.length === 0) return;

    try {
      const resp = await api.batchOperation({
        ids: selectedIds,
        operation: batchOperation,
        remark: batchRemark || undefined,
      });

      if (resp.success && resp.data) {
        setMessage({
          type: "success",
          text: `批量操作完成：成功 ${resp.data.success_count} 条，失败 ${resp.data.failed_count} 条`,
        });
        setShowBatchModal(false);
        setSelectedIds([]);
        loadTransfers();
      } else {
        setMessage({ type: "error", text: resp.error || "操作失败" });
      }
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "操作失败",
      });
    }

    setTimeout(() => setMessage(null), 3000);
  };

  const getAvailableOperations = () => {
    if (!user) return [];
    const ops: { value: string; label: string }[] = [];

    if (["registrar", "auditor", "reviewer"].includes(user.role)) {
      ops.push({ value: "accept", label: "批量接单" });
    }
    if (user.role === "reviewer") {
      ops.push({ value: "archive", label: "批量归档" });
    }

    return ops;
  };

  if (loading) {
    return (
      <Layout activeTab="transfers">
        <div class="flex items-center justify-center h-64">
          <div class="text-gray-500">加载中...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout activeTab="transfers">
      <div class="mb-6">
        <div class="flex items-center justify-between mb-2">
          <h1 class="text-2xl font-bold text-gray-800">处方流转单</h1>
          <div class="flex items-center gap-3">
            <label class="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showAll}
                onChange={(e) => setShowAll((e.target as HTMLInputElement).checked)}
                class="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span class="text-sm text-gray-600">显示全部</span>
            </label>
            {selectedIds.length > 0 && getAvailableOperations().length > 0 && (
              <button
                onClick={() => setShowBatchModal(true)}
                class="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition"
              >
                批量操作 ({selectedIds.length})
              </button>
            )}
          </div>
        </div>
        <p class="text-gray-500">
          {showAll ? "全部处方流转单" : `我的待办 - ${getRoleName(user?.role || "")}`}
        </p>
      </div>

      {message && (
        <div
          class={`mb-4 p-4 rounded-lg ${
            message.type === "success"
              ? "bg-green-50 border border-green-200 text-green-700"
              : "bg-red-50 border border-red-200 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      <div class="bg-white rounded-xl shadow-sm border border-gray-100 mb-6">
        <div class="p-4 border-b border-gray-100">
          <div class="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">关键词</label>
              <input
                type="text"
                value={filters.keyword}
                onChange={(e) =>
                  setFilters({ ...filters, keyword: (e.target as HTMLInputElement).value })
                }
                placeholder="流转单号"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">状态</label>
              <select
                value={filters.status}
                onChange={(e) =>
                  setFilters({ ...filters, status: (e.target as HTMLSelectElement).value })
                }
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="">全部</option>
                <option value="待接单">待接单</option>
                <option value="已接单">已接单</option>
                <option value="验收通过">验收通过</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">是否逾期</label>
              <select
                value={filters.is_overdue}
                onChange={(e) =>
                  setFilters({ ...filters, is_overdue: (e.target as HTMLSelectElement).value })
                }
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="">全部</option>
                <option value="true">是</option>
                <option value="false">否</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">是否退回</label>
              <select
                value={filters.is_returned}
                onChange={(e) =>
                  setFilters({ ...filters, is_returned: (e.target as HTMLSelectElement).value })
                }
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="">全部</option>
                <option value="true">是</option>
                <option value="false">否</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">异常类型</label>
              <select
                value={filters.abnormal_type}
                onChange={(e) =>
                  setFilters({ ...filters, abnormal_type: (e.target as HTMLSelectElement).value })
                }
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="">全部</option>
                <option value="材料缺失">材料缺失</option>
                <option value="剂量异常">剂量异常</option>
                <option value="记录不完整">记录不完整</option>
                <option value="历史补录">历史补录</option>
              </select>
            </div>
          </div>
          <div class="mt-4 flex justify-end">
            <button
              onClick={loadTransfers}
              class="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition"
            >
              查询
            </button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === transfers.length && transfers.length > 0}
                    onChange={handleSelectAll}
                    class="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">流转单号</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">患者</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">诊断</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">当前处理人</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">版本</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">标记</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              {transfers.length === 0 ? (
                <tr>
                  <td colspan="9" class="px-6 py-12 text-center text-gray-500">
                    暂无流转单
                  </td>
                </tr>
              ) : (
                transfers.map((transfer) => (
                  <tr key={transfer.id} class="hover:bg-gray-50">
                    <td class="px-4 py-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(transfer.id)}
                        onChange={(e) =>
                          handleSelect(transfer.id, (e.target as HTMLInputElement).checked)
                        }
                        class="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                    </td>
                    <td class="px-4 py-4">
                      <a href={`/transfers/${transfer.id}`} class="text-blue-600 hover:text-blue-800 font-medium">
                        {transfer.transfer_no}
                      </a>
                    </td>
                    <td class="px-4 py-4 text-gray-700">{transfer.patient_name}</td>
                    <td class="px-4 py-4 text-gray-700 max-w-[150px] truncate">{transfer.diagnosis}</td>
                    <td class="px-4 py-4">
                      <span class={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(transfer.status)}`}>
                        {transfer.status}
                      </span>
                    </td>
                    <td class="px-4 py-4 text-gray-700 text-sm">
                      {transfer.current_handler_name || getRoleName(transfer.current_handler_role)}
                    </td>
                    <td class="px-4 py-4 text-gray-500 text-sm">v{transfer.version}</td>
                    <td class="px-4 py-4">
                      <div class="flex flex-wrap gap-1">
                        {transfer.is_overdue ? (
                          <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                            逾期
                          </span>
                        ) : null}
                        {transfer.is_returned ? (
                          <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-100 text-orange-800">
                            退回
                          </span>
                        ) : null}
                        {transfer.abnormal_type ? (
                          <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                            {transfer.abnormal_type}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td class="px-4 py-4">
                      <a
                        href={`/transfers/${transfer.id}`}
                        class="text-blue-600 hover:text-blue-800 text-sm"
                      >
                        查看详情
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showBatchModal && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-xl p-6 w-full max-w-md mx-4">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">批量操作</h3>
            <p class="text-sm text-gray-500 mb-4">
              已选择 {selectedIds.length} 条记录
            </p>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">操作类型</label>
                <select
                  value={batchOperation}
                  onChange={(e) => setBatchOperation((e.target as HTMLSelectElement).value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {getAvailableOperations().map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">备注</label>
                <textarea
                  value={batchRemark}
                  onChange={(e) => setBatchRemark((e.target as HTMLTextAreaElement).value)}
                  placeholder="可选"
                  rows={3}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                />
              </div>
            </div>
            <div class="flex gap-3 mt-6">
              <button
                onClick={() => setShowBatchModal(false)}
                class="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
              >
                取消
              </button>
              <button
                onClick={handleBatchOperation}
                class="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
