import { A } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { auditApi, exportApi } from "~/lib/api";
import type { AuditLog } from "~/lib/types";
import { STATUS_NAMES, OPERATION_NAMES, ROLE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const AuditPage: Component = () => {
  const { isParkManager } = authStore();
  const [logs, setLogs] = createSignal<AuditLog[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [filters, setFilters] = createSignal({
    bill_no: "",
    operator_id: "",
    operation_type: "",
    start_date: "",
    end_date: "",
  });
  const [pagination, setPagination] = createSignal({
    page: 1,
    pageSize: 50,
    total: 0,
  });

  const loadLogs = async () => {
    setLoading(true);
    try {
      const params: any = {
        page: pagination().page,
        page_size: pagination().pageSize,
      };
      if (filters().bill_no) params.bill_no = filters().bill_no;
      if (filters().operator_id) params.operator = filters().operator_id;
      if (filters().operation_type) params.operation_type = filters().operation_type;
      if (filters().start_date) params.start_date = filters().start_date;
      if (filters().end_date) params.end_date = filters().end_date;

      const response = await auditApi.getLogs(params);
      setLogs(response.data.items);
      setPagination((prev) => ({ ...prev, total: response.data.total }));
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadLogs();
  }, [filters, pagination().page, pagination().pageSize]);

  const operationOptions = [
    { value: "", label: "全部操作" },
    { value: "import", label: "导入" },
    { value: "create", label: "创建" },
    { value: "update", label: "更新" },
    { value: "assign", label: "分派" },
    { value: "transfer", label: "转办" },
    { value: "process", label: "处理" },
    { value: "review", label: "复核" },
    { value: "pay", label: "缴费" },
    { value: "visit", label: "回访" },
    { value: "return", label: "退回" },
    { value: "batch_process", label: "批量处理" },
    { value: "export", label: "导出" },
  ];

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold text-gray-800">审计轨迹</h2>
        <div class="flex items-center space-x-3">
          <Show when={isParkManager()}>
            <button
              onClick={async () => {
                try {
                  const params: any = {};
                  if (filters().bill_no) params.bill_no = filters().bill_no;
                  if (filters().operator_id) params.operator = filters().operator_id;
                  if (filters().operation_type) params.operation_type = filters().operation_type;
                  if (filters().start_date) params.start_date = filters().start_date;
                  if (filters().end_date) params.end_date = filters().end_date;
                  const response = await exportApi.exportAuditLogs(params);
                  const a = document.createElement("a");
                  a.href = `http://localhost:8008${response.data.download_url}`;
                  a.download = response.data.filename;
                  a.click();
                  alert(`导出成功：共 ${response.data.total_count} 条审计日志\n筛选条件：${response.data.filters}\n数据时间：${response.data.data_time}\n导出人：${response.data.exporter}`);
                } catch (err: any) {
                  alert(err.message || "导出失败");
                }
              }}
              class="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm"
            >
              导出审计日志
            </button>
          </Show>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm p-4">
        <div class="grid grid-cols-6 gap-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">账单编号</label>
            <input
              type="text"
              value={filters().bill_no}
              onInput={(e) => setFilters((prev) => ({ ...prev, bill_no: e.target.value }))}
              placeholder="如：EB202406001"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">操作人</label>
            <input
              type="text"
              value={filters().operator_id}
              onInput={(e) => setFilters((prev) => ({ ...prev, operator_id: e.target.value }))}
              placeholder="如：yuanqu"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">操作类型</label>
            <select
              value={filters().operation_type}
              onChange={(e) => setFilters((prev) => ({ ...prev, operation_type: e.target.value }))}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {operationOptions.map((opt) => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">开始日期</label>
            <input
              type="date"
              value={filters().start_date}
              onInput={(e) => setFilters((prev) => ({ ...prev, start_date: e.target.value }))}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">结束日期</label>
            <input
              type="date"
              value={filters().end_date}
              onInput={(e) => setFilters((prev) => ({ ...prev, end_date: e.target.value }))}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <div class="flex items-end space-x-2">
            <button
              onClick={() => {
                setFilters({ bill_no: "", operator_id: "", operation_type: "", start_date: "", end_date: "" });
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
              class="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors text-sm"
            >
              重置
            </button>
            <button
              onClick={loadLogs}
              class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
            >
              查询
            </button>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm overflow-hidden">
        <Show when={loading()}>
          <div class="p-8 text-center text-gray-500">加载中...</div>
        </Show>
        <Show when={!loading()}>
          <table class="w-full">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作时间</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">账单ID</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作人</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">角色</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作类型</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">前后状态</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作内容</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">失败原因</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              <For each={logs()}>
                {(log) => (
                  <tr class="hover:bg-gray-50">
                    <td class="px-4 py-3 text-sm text-gray-500">
                      {dayjs(log.created_at).format("YYYY-MM-DD HH:mm:ss")}
                    </td>
                    <td class="px-4 py-3 text-sm font-medium text-blue-600">
                      {log.bill_id ? `#${log.bill_id}` : "-"}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-900">
                      {log.operator || "-"}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-500">
                      {log.operator_role ? ROLE_NAMES[log.operator_role as keyof typeof ROLE_NAMES] : "-"}
                    </td>
                    <td class="px-4 py-3">
                      <span class="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-700 rounded-full">
                        {log.operation_type ? OPERATION_NAMES[log.operation_type as keyof typeof OPERATION_NAMES] : "-"}
                      </span>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-600">
                      <span class={log.previous_status ? "text-gray-500" : ""}>
                        {log.previous_status ? STATUS_NAMES[log.previous_status as keyof typeof STATUS_NAMES] : "新建"}
                      </span>
                      <span class="mx-1">→</span>
                      <span class="text-blue-600 font-medium">
                        {log.current_status ? STATUS_NAMES[log.current_status as keyof typeof STATUS_NAMES] : "-"}
                      </span>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-800 max-w-xs truncate">
                      {log.change_content || "-"}
                    </td>
                    <td class="px-4 py-3 text-sm text-red-600">
                      {log.failure_reason || "-"}
                    </td>
                    <td class="px-4 py-3 text-sm">
                      <Show when={log.bill_id}>
                        <A
                          href={`/bills/${log.bill_id}/audit`}
                          class="text-blue-600 hover:text-blue-800"
                        >
                          查看
                        </A>
                      </Show>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          <Show when={logs().length === 0}>
            <div class="p-8 text-center text-gray-500">暂无审计记录</div>
          </Show>
        </Show>

        <div class="px-4 py-3 bg-gray-50 border-t flex items-center justify-between">
          <div class="text-sm text-gray-500">
            共 {pagination().total} 条记录
          </div>
          <div class="flex items-center space-x-2">
            <button
              onClick={() => setPagination((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
              disabled={pagination().page <= 1}
              class="px-3 py-1 border rounded text-sm disabled:opacity-50"
            >
              上一页
            </button>
            <span class="text-sm">
              第 {pagination().page} / {Math.ceil(pagination().total / pagination().pageSize)} 页
            </span>
            <button
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
              disabled={pagination().page >= Math.ceil(pagination().total / pagination().pageSize)}
              class="px-3 py-1 border rounded text-sm disabled:opacity-50"
            >
              下一页
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuditPage;
