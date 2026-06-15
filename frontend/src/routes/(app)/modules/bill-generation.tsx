import { A } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { billApi } from "~/lib/api";
import type { EnergyBill } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS, ENERGY_TYPE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const BillGenerationPage: Component = () => {
  const { isEngineeringSupervisor, isParkManager } = authStore();
  const [bills, setBills] = createSignal<EnergyBill[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [stats, setStats] = createSignal({ total: 0, pending: 0, completed: 0, abnormal: 0 });

  const loadData = async () => {
    setLoading(true);
    try {
      const response = await billApi.getList({
        current_module: "bill_generation",
        page_size: 100,
      });
      setBills(response.data.items);
      const items = response.data.items;
      setStats({
        total: items.length,
        pending: items.filter((b: EnergyBill) => ["transferred", "in_process"].includes(b.status)).length,
        completed: items.filter((b: EnergyBill) => ["reviewed", "paid"].includes(b.status)).length,
        abnormal: items.filter((b: EnergyBill) => ["materials_missing", "returned", "overdue"].includes(b.status)).length,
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
          <h2 class="text-xl font-bold text-gray-800">账单生成</h2>
          <p class="text-sm text-gray-500 mt-1">主流程模块二：负责账单计算、审核、生成正式账单</p>
        </div>
      </div>

      <div class="grid grid-cols-4 gap-4">
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">生成任务总数</div>
          <div class="text-2xl font-bold text-gray-800">{stats().total}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">待审核</div>
          <div class="text-2xl font-bold text-yellow-600">{stats().pending}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已生成</div>
          <div class="text-2xl font-bold text-green-600">{stats().completed}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">异常</div>
          <div class="text-2xl font-bold text-red-600">{stats().abnormal}</div>
        </div>
      </div>

      <div class="bg-green-50 border border-green-200 rounded-lg p-4">
        <div class="flex items-start space-x-3">
          <div class="text-2xl">📄</div>
          <div>
            <h4 class="text-sm font-medium text-green-800">账单生成模块职责</h4>
            <ul class="text-sm text-green-700 space-y-1 mt-1">
              <li>• 工程主管：负责用量核算、费用计算、账单审核</li>
              <li>• 园区经理：负责账单复核、异常处理、最终确认</li>
              <li>• 账单审核完成后自动流转到「缴费核销」模块</li>
              <li>• 需上传抄表照片、现场核实记录作为证据材料</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm overflow-hidden">
        <div class="px-4 py-3 border-b flex items-center justify-between">
          <h3 class="text-lg font-medium text-gray-800">账单生成任务列表</h3>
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
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">用量金额</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">附加费用</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">总金额</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              <For each={bills()}>
                {(bill) => (
                  <tr class="hover:bg-gray-50">
                    <td class="px-4 py-3 text-sm font-medium text-blue-600">{bill.bill_no}</td>
                    <td class="px-4 py-3 text-sm text-gray-900">{bill.enterprise_name}</td>
                    <td class="px-4 py-3 text-sm text-gray-500">{[bill.building_no, bill.floor_no, bill.room_no].filter(Boolean).join(' ') || '-'}</td>
                    <td class="px-4 py-3 text-sm text-gray-500">{ENERGY_TYPE_NAMES[bill.energy_type]}</td>
                    <td class="px-4 py-3 text-sm text-gray-900">¥{bill.total_amount?.toFixed(2)}</td>
                    <td class="px-4 py-3 text-sm text-gray-900">¥{bill.penalty_amount?.toFixed(2) || "0.00"}</td>
                    <td class="px-4 py-3 text-sm font-bold text-red-600">¥{bill.total_amount?.toFixed(2)}</td>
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
                        账单审核
                      </A>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          <Show when={bills().length === 0}>
            <div class="p-8 text-center text-gray-500">暂无账单生成任务</div>
          </Show>
        </Show>
      </div>
    </div>
  );
};

export default BillGenerationPage;
