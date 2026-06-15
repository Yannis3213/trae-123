import { A } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { billApi, exportApi } from "~/lib/api";
import type { EnergyBill, BillStatus, Role } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS, ENERGY_TYPE_NAMES, ROLE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const BillsListPage: Component = () => {
  const { user, isParkManager, isEngineeringSupervisor, isEnterpriseCustomerService } = authStore();
  const [bills, setBills] = createSignal<EnergyBill[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [selectedIds, setSelectedIds] = createSignal<number[]>([]);
  const [filters, setFilters] = createSignal({
    status: "" as BillStatus | "",
    energyType: "",
    parkBuilding: "",
    enterpriseName: "",
    billNo: "",
    importBatchNo: "",
    isOverdue: "",
  });
  const [pagination, setPagination] = createSignal({
    page: 1,
    pageSize: 20,
    total: 0,
  });
  const [statistics, setStatistics] = createSignal<any>({});

  const loadBills = async () => {
    setLoading(true);
    try {
      const params: any = {
        page: pagination().page,
        page_size: pagination().pageSize,
      };
      if (filters().status) params.status = filters().status;
      if (filters().energyType) params.energy_type = filters().energyType;
      if (filters().parkBuilding) params.building_no = filters().parkBuilding;
      if (filters().enterpriseName) params.enterprise_name = filters().enterpriseName;
      if (filters().billNo) params.bill_no = filters().billNo;
      if (filters().importBatchNo) params.batch_no = filters().importBatchNo;
      if (filters().isOverdue) params.is_overdue = filters().isOverdue === "true";

      const response = await billApi.getList(params);
      setBills(response.data.items);
      setPagination((prev) => ({ ...prev, total: response.data.total }));
      setStatistics(response.data.statistics || {});
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadBills();
  }, [filters, pagination().page, pagination().pageSize]);

  const handleExport = async () => {
    try {
      const params: any = {};
      if (filters().status) params.status = filters().status;
      if (filters().energyType) params.energy_type = filters().energyType;
      if (filters().parkBuilding) params.building_no = filters().parkBuilding;
      if (filters().enterpriseName) params.enterprise_name = filters().enterpriseName;
      if (filters().billNo) params.bill_no = filters().billNo;
      if (filters().importBatchNo) params.batch_no = filters().importBatchNo;
      if (filters().isOverdue) params.is_overdue = filters().isOverdue === "true";

      const response = await exportApi.exportBills(params);
      const a = document.createElement("a");
      a.href = `http://localhost:8008${response.data.download_url}`;
      a.download = response.data.filename;
      a.click();
      alert(
        `导出成功：${response.data.total_count} 条账单\n` +
        `筛选条件：${response.data.filters || "无"}\n` +
        `数据时间：${response.data.data_time}\n` +
        `导出人：${response.data.exporter || "-"}`
      );
    } catch (err: any) {
      alert(err.message || "导出失败");
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds().length === bills().length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(bills().map((b) => b.id));
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const statusOptions: { value: BillStatus | ""; label: string }[] = [
    { value: "", label: "全部状态" },
    { value: "pending_assign", label: "待分派" },
    { value: "assigned", label: "已分派" },
    { value: "in_process", label: "处理中" },
    { value: "transferred", label: "已转办" },
    { value: "materials_missing", label: "缺材料" },
    { value: "reviewed", label: "已复核" },
    { value: "paid", label: "已缴费" },
    { value: "visited", label: "已回访" },
    { value: "returned", label: "已退回" },
    { value: "overdue", label: "已逾期" },
  ];

  const energyTypeOptions: { value: string; label: string }[] = [
    { value: "", label: "全部类型" },
    { value: "electricity", label: "电费" },
    { value: "water", label: "水费" },
    { value: "gas", label: "燃气费" },
    { value: "heat", label: "供暖费" },
  ];

  const overdueOptions = [
    { value: "", label: "全部" },
    { value: "true", label: "已逾期" },
    { value: "false", label: "未逾期" },
  ];

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold text-gray-800">能耗账单列表</h2>
        <div class="flex items-center space-x-3">
          <button
            onClick={handleExport}
            class="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm"
          >
            导出当前筛选结果
          </button>
          <Show when={selectedIds().length > 0}>
            <A
              href={`/batch?ids=${selectedIds().join(",")}`}
              class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
            >
              批量处理 ({selectedIds().length})
            </A>
          </Show>
        </div>
      </div>

      <div class="grid grid-cols-6 gap-4">
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">账单总数</div>
          <div class="text-2xl font-bold text-gray-800">{statistics().total_count || 0}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">待分派</div>
          <div class="text-2xl font-bold text-yellow-600">{statistics().status_distribution?.pending_assign?.count || 0}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">处理中</div>
          <div class="text-2xl font-bold text-blue-600">{statistics().status_distribution?.in_process?.count || 0}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已完成</div>
          <div class="text-2xl font-bold text-green-600">{statistics().status_distribution?.paid?.count || 0}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已逾期</div>
          <div class="text-2xl font-bold text-red-600">{statistics().overdue_count || 0}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已退回</div>
          <div class="text-2xl font-bold text-orange-600">{statistics().status_distribution?.returned?.count || 0}</div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm p-4">
        <div class="grid grid-cols-4 gap-4 mb-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">状态</label>
            <select
              value={filters().status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value as BillStatus | "" }))}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {statusOptions.map((opt) => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">能耗类型</label>
            <select
              value={filters().energyType}
              onChange={(e) => setFilters((prev) => ({ ...prev, energyType: e.target.value }))}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {energyTypeOptions.map((opt) => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">账单编号</label>
            <input
              type="text"
              value={filters().billNo}
              onInput={(e) => setFilters((prev) => ({ ...prev, billNo: e.target.value }))}
              placeholder="如：EB202406001"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">企业名称</label>
            <input
              type="text"
              value={filters().enterpriseName}
              onInput={(e) => setFilters((prev) => ({ ...prev, enterpriseName: e.target.value }))}
              placeholder="如：科技公司"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">园区楼栋</label>
            <input
              type="text"
              value={filters().parkBuilding}
              onInput={(e) => setFilters((prev) => ({ ...prev, parkBuilding: e.target.value }))}
              placeholder="如：A栋"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">导入批次</label>
            <input
              type="text"
              value={filters().importBatchNo}
              onInput={(e) => setFilters((prev) => ({ ...prev, importBatchNo: e.target.value }))}
              placeholder="如：BATCH202406001"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">逾期状态</label>
            <select
              value={filters().isOverdue}
              onChange={(e) => setFilters((prev) => ({ ...prev, isOverdue: e.target.value }))}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {overdueOptions.map((opt) => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div class="flex items-end space-x-2">
            <button
              onClick={() => {
                setFilters({
                  status: "", energyType: "", parkBuilding: "", enterpriseName: "",
                  billNo: "", importBatchNo: "", isOverdue: "",
                });
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
              class="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors text-sm"
            >
              重置
            </button>
            <button
              onClick={loadBills}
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
                <th class="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={selectedIds().length > 0 && selectedIds().length === bills().length}
                    onChange={toggleSelectAll}
                    class="rounded"
                  />
                </th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">账单编号</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">企业名称</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">园区楼栋</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">能耗类型</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">账单金额</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">当前处理人</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">截止时间</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              <For each={bills()}>
                {(bill) => (
                  <tr class="hover:bg-gray-50">
                    <td class="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds().includes(bill.id)}
                        onChange={() => toggleSelect(bill.id)}
                        class="rounded"
                      />
                    </td>
                    <td class="px-4 py-3 text-sm font-medium text-blue-600">
                      {bill.bill_no}
                      <Show when={bill.is_overdue}>
                        <span class="ml-1 text-red-500 text-xs">(逾期)</span>
                      </Show>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-900">{bill.enterprise_name}</td>
                    <td class="px-4 py-3 text-sm text-gray-500">{[bill.building_no, bill.floor_no, bill.room_no].filter(Boolean).join(' ') || '-'}</td>
                    <td class="px-4 py-3 text-sm text-gray-500">{ENERGY_TYPE_NAMES[bill.energy_type]}</td>
                    <td class="px-4 py-3 text-sm font-medium text-gray-900">¥{bill.total_amount?.toFixed(2)}</td>
                    <td class="px-4 py-3">
                      <span class={`px-2 py-1 text-xs font-medium rounded-full ${STATUS_COLORS[bill.status]}`}>
                        {STATUS_NAMES[bill.status]}
                      </span>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-500">
                      {bill.current_handler || "-"}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-500">
                      {bill.due_date ? dayjs(bill.due_date).format("YYYY-MM-DD") : "-"}
                    </td>
                    <td class="px-4 py-3 text-sm space-x-2">
                      <A
                        href={`/bills/${bill.id}`}
                        class="text-blue-600 hover:text-blue-800"
                      >
                        详情
                      </A>
                      <A
                        href={`/bills/${bill.id}/audit`}
                        class="text-gray-600 hover:text-gray-800"
                      >
                        轨迹
                      </A>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          <Show when={bills().length === 0}>
            <div class="p-8 text-center text-gray-500">暂无数据</div>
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

      <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div class="text-sm font-medium text-blue-800 mb-2">快速筛选</div>
        <div class="flex flex-wrap gap-2">
          <button
            onClick={() => setFilters((prev) => ({ ...prev, status: "pending_assign" }))}
            class="px-3 py-1 bg-yellow-100 text-yellow-700 rounded-full text-sm hover:bg-yellow-200"
          >
            待分派
          </button>
          <button
            onClick={() => setFilters((prev) => ({ ...prev, status: "transferred" }))}
            class="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm hover:bg-blue-200"
          >
            已转办
          </button>
          <button
            onClick={() => setFilters((prev) => ({ ...prev, status: "visited" }))}
            class="px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm hover:bg-green-200"
          >
            已回访
          </button>
          <button
            onClick={() => setFilters((prev) => ({ ...prev, status: "materials_missing" }))}
            class="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-sm hover:bg-orange-200"
          >
            缺材料
          </button>
          <button
            onClick={() => setFilters((prev) => ({ ...prev, status: "overdue" }))}
            class="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm hover:bg-red-200"
          >
            已逾期
          </button>
          <button
            onClick={() => setFilters((prev) => ({ ...prev, status: "returned" }))}
            class="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm hover:bg-gray-200"
          >
            已退回
          </button>
        </div>
      </div>
    </div>
  );
};

export default BillsListPage;
