import { A } from "@solidjs/router";
import { Component, createEffect, createSignal, Show } from "solid-js";
import { billApi } from "~/lib/api";
import type { EnergyBill } from "~/lib/types";
import { STATUS_NAMES, STATUS_COLORS, ENERGY_TYPE_NAMES } from "~/lib/types";
import { authStore } from "~/store/auth";
import dayjs from "dayjs";

const IndexPage: Component = () => {
  const { user, isParkManager, isEngineeringSupervisor, isEnterpriseCustomerService } = authStore();
  const [recentBills, setRecentBills] = createSignal<EnergyBill[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [stats, setStats] = createSignal({
    total: 0,
    pending: 0,
    processing: 0,
    completed: 0,
    overdue: 0,
    returned: 0,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const response = await billApi.getList({ page_size: 5 });
      setRecentBills(response.data.items);
      setStats(response.data.statistics || {
        total: 0, pending: 0, processing: 0, completed: 0, overdue: 0, returned: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadData();
  }, []);

  const quickLinks = () => {
    const links: { label: string; path: string; icon: string; color: string }[] = [];

    links.push({ label: "能耗账单列表", path: "/bills", icon: "📋", color: "bg-blue-500" });
    links.push({ label: "我的队列", path: "/queue", icon: "📥", color: "bg-green-500" });
    links.push({ label: "批量处理", path: "/batch", icon: "📦", color: "bg-purple-500" });
    links.push({ label: "导入校验", path: "/import", icon: "📥", color: "bg-yellow-500" });
    links.push({ label: "审计轨迹", path: "/audit", icon: "🔍", color: "bg-gray-500" });

    return links;
  };

  const moduleLinks = [
    { label: "能耗抄表", path: "/modules/meter-reading", icon: "🔌", color: "bg-blue-100 text-blue-700" },
    { label: "账单生成", path: "/modules/bill-generation", icon: "📄", color: "bg-green-100 text-green-700" },
    { label: "缴费核销", path: "/modules/payment-verification", icon: "💰", color: "bg-purple-100 text-purple-700" },
  ];

  return (
    <div class="space-y-6">
      <div class="bg-white rounded-lg shadow-sm p-6">
        <div class="flex items-center justify-between">
          <div>
            <h1 class="text-2xl font-bold text-gray-800">
              欢迎回来，{user()?.name}！
            </h1>
            <p class="text-gray-500 mt-1">
              当前角色：{user()?.role ? ROLE_NAMES[user()!.role] : "未知"}
              <span class="mx-2">|</span>
              今天是 {dayjs().format("YYYY年MM月DD日 dddd")}
            </p>
          </div>
          <div class="text-right">
            <p class="text-sm text-gray-500">系统当前时间</p>
            <p class="text-lg font-medium text-gray-800">{dayjs().format("HH:mm:ss")}</p>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-6 gap-4">
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">账单总数</div>
          <div class="text-2xl font-bold text-gray-800">{stats().total}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">待分派</div>
          <div class="text-2xl font-bold text-yellow-600">{stats().pending}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">处理中</div>
          <div class="text-2xl font-bold text-blue-600">{stats().processing}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已完成</div>
          <div class="text-2xl font-bold text-green-600">{stats().completed}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已逾期</div>
          <div class="text-2xl font-bold text-red-600">{stats().overdue}</div>
        </div>
        <div class="bg-white rounded-lg p-4 shadow-sm">
          <div class="text-sm text-gray-500">已退回</div>
          <div class="text-2xl font-bold text-orange-600">{stats().returned}</div>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-6">
        <div class="col-span-2 space-y-6">
          <div class="bg-white rounded-lg shadow-sm p-6">
            <h3 class="text-lg font-medium text-gray-800 mb-4">快捷操作</h3>
            <div class="grid grid-cols-5 gap-4">
              {quickLinks().map((link) => (
                <A
                  href={link.path}
                  class="flex flex-col items-center p-4 rounded-lg border border-gray-200 hover:border-blue-300 hover:bg-blue-50 transition-colors"
                >
                  <div class={`w-12 h-12 ${link.color} rounded-full flex items-center justify-center text-white text-xl mb-2`}>
                    {link.icon}
                  </div>
                  <span class="text-sm font-medium text-gray-700">{link.label}</span>
                </A>
              ))}
            </div>
          </div>

          <div class="bg-white rounded-lg shadow-sm p-6">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-medium text-gray-800">最近账单</h3>
              <A href="/bills" class="text-sm text-blue-600 hover:text-blue-800">
                查看全部 →
              </A>
            </div>

            <Show when={loading()}>
              <div class="p-4 text-center text-gray-500">加载中...</div>
            </Show>

            <Show when={!loading()}>
              <table class="w-full">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">账单编号</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">企业名称</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">类型</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">金额</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">状态</th>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">操作</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200">
                  {recentBills().map((bill) => (
                    <tr key={bill.id} class="hover:bg-gray-50">
                      <td class="px-4 py-3 text-sm font-medium text-blue-600">{bill.bill_no}</td>
                      <td class="px-4 py-3 text-sm text-gray-900">{bill.enterprise_name}</td>
                      <td class="px-4 py-3 text-sm text-gray-500">{ENERGY_TYPE_NAMES[bill.energy_type]}</td>
                      <td class="px-4 py-3 text-sm font-medium">¥{bill.total_amount?.toFixed(2)}</td>
                      <td class="px-4 py-3">
                        <span class={`px-2 py-1 text-xs font-medium rounded-full ${STATUS_COLORS[bill.status]}`}>
                          {STATUS_NAMES[bill.status]}
                        </span>
                      </td>
                      <td class="px-4 py-3 text-sm">
                        <A href={`/bills/${bill.id}`} class="text-blue-600 hover:text-blue-800">
                          详情
                        </A>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Show when={recentBills().length === 0}>
                <div class="p-8 text-center text-gray-500">暂无数据</div>
              </Show>
            </Show>
          </div>
        </div>

        <div class="space-y-6">
          <div class="bg-white rounded-lg shadow-sm p-6">
            <h3 class="text-lg font-medium text-gray-800 mb-4">主流程模块</h3>
            <div class="space-y-3">
              {moduleLinks.map((module) => (
                <A
                  href={module.path}
                  class="flex items-center p-4 rounded-lg border border-gray-200 hover:border-blue-300 hover:bg-blue-50 transition-colors"
                >
                  <div class={`w-10 h-10 ${module.color} rounded-lg flex items-center justify-center text-lg mr-4`}>
                    {module.icon}
                  </div>
                  <span class="font-medium text-gray-700">{module.label}</span>
                </A>
              ))}
            </div>
          </div>

          <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h4 class="text-sm font-medium text-blue-800 mb-2">📋 队列职责说明</h4>
            <ul class="text-sm text-blue-700 space-y-1">
              <li>• <strong>企业客服</strong>：负责初始队列，待分派、处理中、已退回</li>
              <li>• <strong>工程主管</strong>：负责中段处理，已转办、缺材料、处理中</li>
              <li>• <strong>园区经理</strong>：负责最终复核，已复核、已缴费、已回访</li>
            </ul>
          </div>

          <div class="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <h4 class="text-sm font-medium text-yellow-800 mb-2">⚠️ 异常入口</h4>
            <ul class="text-sm text-yellow-700 space-y-1">
              <li>• 缺材料账单：标记后进入补正流程</li>
              <li>• 已逾期账单：自动进入催收流程</li>
              <li>• 已退回账单：需补正后重新提交</li>
              <li>• 状态冲突：线上线下数据不一致</li>
            </ul>
          </div>

          <div class="bg-green-50 border border-green-200 rounded-lg p-4">
            <h4 class="text-sm font-medium text-green-800 mb-2">🎯 四类演示单据</h4>
            <ul class="text-sm text-green-700 space-y-1">
              <li>• <strong>EB202406001</strong>：正常流转 - 新导入待分派</li>
              <li>• <strong>EB202406002</strong>：缺材料 + 已逾期</li>
              <li>• <strong>EB202406003</strong>：状态冲突（线上线下）</li>
              <li>• <strong>EB202406004</strong>：退回补正 + 超时逾期</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

const ROLE_NAMES: Record<string, string> = {
  ENTERPRISE_CUSTOMER_SERVICE: "企业客服",
  ENGINEERING_SUPERVISOR: "工程主管",
  PARK_MANAGER: "园区经理",
};

export default IndexPage;
