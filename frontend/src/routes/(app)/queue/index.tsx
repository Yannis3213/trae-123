import { A } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { queueApi } from "~/lib/api";
import type { EnergyBill } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS, ENERGY_TYPE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const QueuePage: Component = () => {
  const { user, isEnterpriseCustomerService, isEngineeringSupervisor, isParkManager } = authStore();
  const [bills, setBills] = createSignal<EnergyBill[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [stats, setStats] = createSignal({ total: 0, my_todo: 0, my_processing: 0, overdue: 0 });
  const [activeTab, setActiveTab] = createSignal("todo");

  const loadQueue = async () => {
    setLoading(true);
    try {
      const response = await queueApi.getMyQueue({ tab: activeTab() });
      const data = response.data;
      if (data.queues && Array.isArray(data.queues)) {
        setBills(data.queues);
      } else if (data.items && Array.isArray(data.items)) {
        setBills(data.items);
      }
      if (data.statistics) {
        setStats(data.statistics);
      }
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadQueue();
  }, [activeTab]);

  const tabs = () => {
    if (isEnterpriseCustomerService()) {
      return [
        { key: "todo", label: "待分派", count: stats().total },
        { key: "my_todo", label: "我的待办", count: stats().my_todo },
        { key: "processing", label: "处理中", count: stats().my_processing },
      ];
    }
    if (isEngineeringSupervisor()) {
      return [
        { key: "transferred", label: "已转办", count: stats().total },
        { key: "my_todo", label: "我的待办", count: stats().my_todo },
        { key: "materials_missing", label: "缺材料", count: stats().my_processing },
      ];
    }
    if (isParkManager()) {
      return [
        { key: "reviewed", label: "待复核", count: stats().total },
        { key: "paid", label: "待回访", count: stats().my_todo },
        { key: "overdue", label: "已逾期", count: stats().overdue },
        { key: "visited", label: "已回访", count: stats().my_processing },
      ];
    }
    return [];
  };

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-bold text-gray-800">我的队列</h2>
        <div class="text-sm text-gray-500">
          队列按职责拆分：{isEnterpriseCustomerService() && "企业客服 - 初始队列"}
          {isEngineeringSupervisor() && "工程主管 - 中段处理"}
          {isParkManager() && "园区经理 - 最终复核"}
        </div>
      </div>

      <div class="grid grid-cols-4 gap-4">
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">队列总数</div>
          <div class="text-2xl font-bold text-gray-800">{stats().total}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">我的待办</div>
          <div class="text-2xl font-bold text-yellow-600">{stats().my_todo}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">处理中</div>
          <div class="text-2xl font-bold text-blue-600">{stats().my_processing}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已逾期</div>
          <div class="text-2xl font-bold text-red-600">{stats().overdue}</div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm">
        <div class="border-b">
          <nav class="flex space-x-8 px-6" aria-label="Tabs">
            {tabs().map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                class={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab() === tab.key
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                {tab.label}
                <span class="ml-2 px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded-full">
                  {tab.count}
                </span>
              </button>
            ))}
          </nav>
        </div>

        <Show when={loading()}>
          <div class="p-8 text-center text-gray-500">加载中...</div>
        </Show>

        <Show when={!loading()}>
          <table class="w-full">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">账单编号</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">企业名称</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">园区楼栋</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">能耗类型</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">账单金额</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">截止时间</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              <For each={bills()}>
                {(bill) => (
                  <tr class="hover:bg-gray-50">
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
                      {bill.due_date ? dayjs(bill.due_date).format("YYYY-MM-DD HH:mm") : "-"}
                    </td>
                    <td class="px-4 py-3 text-sm space-x-2">
                      <A
                        href={`/bills/${bill.id}`}
                        class="text-blue-600 hover:text-blue-800"
                      >
                        办理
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
      </div>
    </div>
  );
};

export default QueuePage;
