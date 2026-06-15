import { A } from "@solidjs/router";
import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { billApi } from "~/lib/api";
import type { EnergyBill } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS, ENERGY_TYPE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const MeterReadingPage: Component = () => {
  const { isEnterpriseCustomerService, isEngineeringSupervisor } = authStore();
  const [bills, setBills] = createSignal<EnergyBill[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [stats, setStats] = createSignal({ total: 0, pending: 0, completed: 0, abnormal: 0 });

  const loadData = async () => {
    setLoading(true);
    try {
      const response = await billApi.getList({
        current_module: "meter_reading",
        page_size: 100,
      });
      setBills(response.data.items);
      const items = response.data.items;
      setStats({
        total: items.length,
        pending: items.filter((b: EnergyBill) => ["pending_assign", "assigned"].includes(b.status)).length,
        completed: items.filter((b: EnergyBill) => ["transferred", "reviewed"].includes(b.status)).length,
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
          <h2 class="text-xl font-bold text-gray-800">能耗抄表</h2>
          <p class="text-sm text-gray-500 mt-1">主流程模块一：负责能耗数据抄录、核实、异常处理</p>
        </div>
      </div>

      <div class="grid grid-cols-4 gap-4">
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">抄表任务总数</div>
          <div class="text-2xl font-bold text-gray-800">{stats().total}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">待抄表</div>
          <div class="text-2xl font-bold text-yellow-600">{stats().pending}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已完成</div>
          <div class="text-2xl font-bold text-green-600">{stats().completed}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">异常</div>
          <div class="text-2xl font-bold text-red-600">{stats().abnormal}</div>
        </div>
      </div>

      <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div class="flex items-start space-x-3">
          <div class="text-2xl">🔌</div>
          <div>
            <h4 class="text-sm font-medium text-blue-800">能耗抄表模块职责</h4>
            <ul class="text-sm text-blue-700 space-y-1 mt-1">
              <li>• 企业客服：负责抄表数据录入、系统比对、异常标记</li>
              <li>• 工程主管：负责现场核实、读数确认、问题排查</li>
              <li>• 抄表完成后自动流转到「账单生成」模块</li>
              <li>• 异常账单（读数异常、用量异常）标记后进入异常处理流程</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm overflow-hidden">
        <div class="px-4 py-3 border-b flex items-center justify-between">
          <h3 class="text-lg font-medium text-gray-800">能耗抄表任务列表</h3>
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
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">上期读数</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">本期读数</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">用量</th>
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
                    <td class="px-4 py-3 text-sm text-gray-500">{bill.last_reading?.toFixed(2)}</td>
                    <td class="px-4 py-3 text-sm text-gray-900 font-medium">{bill.current_reading?.toFixed(2)}</td>
                    <td class="px-4 py-3 text-sm text-gray-900">{bill.consumption?.toFixed(2)}</td>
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
                        抄表处理
                      </A>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          <Show when={bills().length === 0}>
            <div class="p-8 text-center text-gray-500">暂无抄表任务</div>
          </Show>
        </Show>
      </div>
    </div>
  );
};

export default MeterReadingPage;
