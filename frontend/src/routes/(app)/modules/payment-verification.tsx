import { A } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { billApi } from "~/lib/api";
import type { EnergyBill } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS, ENERGY_TYPE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const PaymentVerificationPage: Component = () => {
  const { isParkManager } = authStore();
  const [bills, setBills] = createSignal<EnergyBill[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [stats, setStats] = createSignal({ total: 0, pending: 0, completed: 0, overdue: 0 });

  const loadData = async () => {
    setLoading(true);
    try {
      const response = await billApi.getList({
        current_module: "payment_verification",
        page_size: 100,
      });
      setBills(response.data.items);
      const items = response.data.items;
      setStats({
        total: items.length,
        pending: items.filter((b: EnergyBill) => ["reviewed", "paid"].includes(b.status)).length,
        completed: items.filter((b: EnergyBill) => ["visited"].includes(b.status)).length,
        overdue: items.filter((b: EnergyBill) => b.is_overdue).length,
      });
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadData();
  }, []);

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-xl font-bold text-gray-800">缴费核销</h2>
          <p class="text-sm text-gray-500 mt-1">主流程模块三：负责缴费确认、核销、回访归档</p>
        </div>
      </div>

      <div class="grid grid-cols-4 gap-4">
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">核销任务总数</div>
          <div class="text-2xl font-bold text-gray-800">{stats().total}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">待核销</div>
          <div class="text-2xl font-bold text-yellow-600">{stats().pending}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已完成</div>
          <div class="text-2xl font-bold text-green-600">{stats().completed}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已逾期</div>
          <div class="text-2xl font-bold text-red-600">{stats().overdue}</div>
        </div>
      </div>

      <div class="bg-purple-50 border border-purple-200 rounded-lg p-4">
        <div class="flex items-start space-x-3">
          <div class="text-2xl">💰</div>
          <div>
            <h4 class="text-sm font-medium text-purple-800">缴费核销模块职责</h4>
            <ul class="text-sm text-purple-700 space-y-1 mt-1">
              <li>• 园区经理：负责缴费确认、凭证核验、最终核销</li>
              <li>• 需上传缴费凭证作为核销证据</li>
              <li>• 核销完成后进行客户回访，确认无异议后归档</li>
              <li>• 逾期账单需标记异常并进入催收流程</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm overflow-hidden">
        <div class="px-4 py-3 border-b flex items-center justify-between">
          <h3 class="text-lg font-medium text-gray-800">缴费核销任务列表</h3>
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
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">截止时间</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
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
                    <td class="px-4 py-3 text-sm font-bold text-red-600">¥{bill.total_amount?.toFixed(2)}</td>
                    <td class="px-4 py-3 text-sm text-gray-500">
                      {bill.due_date ? dayjs(bill.due_date).format("YYYY-MM-DD") : "-"}
                    </td>
                    <td class="px-4 py-3">
                      <span class={`px-2 py-1 text-xs font-medium rounded-full ${STATUS_COLORS[bill.status]}`}>
                        {STATUS_NAMES[bill.status]}
                      </span>
                    </td>
                    <td class="px-4 py-3 text-sm space-x-2">
                      <A
                        href={`/bills/${bill.id}`}
                        class="text-blue-600 hover:text-blue-800"
                      >
                        缴费核销
                      </A>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          <Show when={bills().length === 0}>
            <div class="p-8 text-center text-gray-500">暂无缴费核销任务</div>
          </Show>
        </Show>
      </div>
    </div>
  );
};

export default PaymentVerificationPage;
