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

interface Statistics {
  total: number;
  pending: number;
  accepted: number;
  passed: number;
  overdue: number;
  returned: number;
}

export default function Dashboard() {
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [recentTransfers, setRecentTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [statsResp, transfersResp] = await Promise.all([
        api.getTransferStatistics(),
        api.getTransfers({ page_size: 5 }),
      ]);

      if (statsResp.success && statsResp.data) {
        setStatistics(statsResp.data as Statistics);
      }
      if (transfersResp.success && transfersResp.data) {
        setRecentTransfers(transfersResp.data as Transfer[]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const statCards = statistics
    ? [
        {
          label: "待处理",
          value: statistics.pending,
          color: "bg-yellow-50 border-yellow-200 text-yellow-800",
          icon: "⏳",
        },
        {
          label: "处理中",
          value: statistics.accepted,
          color: "bg-blue-50 border-blue-200 text-blue-800",
          icon: "🔄",
        },
        {
          label: "已完成",
          value: statistics.passed,
          color: "bg-green-50 border-green-200 text-green-800",
          icon: "✅",
        },
        {
          label: "逾期",
          value: statistics.overdue,
          color: "bg-red-50 border-red-200 text-red-800",
          icon: "⚠️",
        },
      ]
    : [];

  const quickActions = [
    { label: "问诊档案", href: "/consultations", color: "bg-indigo-600 hover:bg-indigo-700" },
    { label: "处方管理", href: "/prescriptions", color: "bg-purple-600 hover:bg-purple-700" },
    { label: "处方流转单", href: "/transfers", color: "bg-blue-600 hover:bg-blue-700" },
    { label: "异常台账", href: "/audit", color: "bg-orange-600 hover:bg-orange-700" },
  ];

  if (loading) {
    return (
      <Layout activeTab="dashboard">
        <div class="flex items-center justify-center h-64">
          <div class="text-gray-500">加载中...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout activeTab="dashboard">
      <div class="mb-6">
        <h1 class="text-2xl font-bold text-gray-800">工作台</h1>
        <p class="text-gray-500">
          欢迎回来，{user?.name}（{getRoleName(user?.role || "")}）
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statCards.map((stat, idx) => (
          <div
            key={idx}
            class={`p-4 rounded-xl border ${stat.color} transition-transform hover:scale-105`}
          >
            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm opacity-80">{stat.label}</p>
                <p class="text-3xl font-bold mt-1">{stat.value}</p>
              </div>
              <span class="text-4xl opacity-60">{stat.icon}</span>
            </div>
          </div>
        ))}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2">
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 class="text-lg font-semibold text-gray-800 mb-4">快捷操作</h2>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
              {quickActions.map((action, idx) => (
                <a
                  key={idx}
                  href={action.href}
                  class={`${action.color} text-white p-4 rounded-lg text-center font-medium transition shadow-sm hover:shadow-md`}
                >
                  {action.label}
                </a>
              ))}
            </div>
          </div>

          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mt-6">
            <div class="flex items-center justify-between mb-4">
              <h2 class="text-lg font-semibold text-gray-800">最近流转单</h2>
              <a
                href="/transfers"
                class="text-blue-600 hover:text-blue-800 text-sm font-medium"
              >
                查看全部 →
              </a>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full">
                <thead>
                  <tr class="border-b border-gray-100">
                    <th class="text-left py-3 px-2 text-xs font-medium text-gray-500 uppercase">
                      流转单号
                    </th>
                    <th class="text-left py-3 px-2 text-xs font-medium text-gray-500 uppercase">
                      患者
                    </th>
                    <th class="text-left py-3 px-2 text-xs font-medium text-gray-500 uppercase">
                      诊断
                    </th>
                    <th class="text-left py-3 px-2 text-xs font-medium text-gray-500 uppercase">
                      状态
                    </th>
                    <th class="text-left py-3 px-2 text-xs font-medium text-gray-500 uppercase">
                      标记
                    </th>
                    <th class="text-left py-3 px-2 text-xs font-medium text-gray-500 uppercase">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {recentTransfers.length === 0 ? (
                    <tr>
                      <td colspan="6" class="py-8 text-center text-gray-500">
                        暂无流转单
                      </td>
                    </tr>
                  ) : (
                    recentTransfers.map((transfer) => (
                      <tr key={transfer.id} class="border-b border-gray-50 hover:bg-gray-50">
                        <td class="py-3 px-2">
                          <a
                            href={`/transfers/${transfer.id}`}
                            class="text-blue-600 hover:text-blue-800 font-medium text-sm"
                          >
                            {transfer.transfer_no}
                          </a>
                        </td>
                        <td class="py-3 px-2 text-gray-700 text-sm">{transfer.patient_name}</td>
                        <td class="py-3 px-2 text-gray-700 text-sm max-w-[150px] truncate">
                          {transfer.diagnosis}
                        </td>
                        <td class="py-3 px-2">
                          <span
                            class={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                              transfer.status
                            )}`}
                          >
                            {transfer.status}
                          </span>
                        </td>
                        <td class="py-3 px-2">
                          <div class="flex flex-wrap gap-1">
                            {transfer.is_overdue ? (
                              <span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                                逾期
                              </span>
                            ) : null}
                            {transfer.is_returned ? (
                              <span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-orange-100 text-orange-800">
                                退回
                              </span>
                            ) : null}
                            {transfer.abnormal_type ? (
                              <span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                                {transfer.abnormal_type}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td class="py-3 px-2">
                          <a
                            href={`/transfers/${transfer.id}`}
                            class="text-blue-600 hover:text-blue-800 text-sm"
                          >
                            详情
                          </a>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="lg:col-span-1">
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 class="text-lg font-semibold text-gray-800 mb-4">处理流程说明</h2>
            <div class="space-y-4">
              <div class="flex items-start gap-3">
                <div class="w-8 h-8 rounded-full bg-yellow-100 text-yellow-800 flex items-center justify-center font-bold text-sm flex-shrink-0">
                  1
                </div>
                <div>
                  <p class="font-medium text-gray-800 text-sm">处方流转登记员</p>
                  <p class="text-gray-500 text-xs mt-0.5">
                    负责创建流转单、补正材料、接单处理
                  </p>
                </div>
              </div>
              <div class="w-px h-6 bg-gray-200 ml-3.5"></div>
              <div class="flex items-start gap-3">
                <div class="w-8 h-8 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center font-bold text-sm flex-shrink-0">
                  2
                </div>
                <div>
                  <p class="font-medium text-gray-800 text-sm">处方流转审核主管</p>
                  <p class="text-gray-500 text-xs mt-0.5">
                    负责审核办理、退回补正、提交复核
                  </p>
                </div>
              </div>
              <div class="w-px h-6 bg-gray-200 ml-3.5"></div>
              <div class="flex items-start gap-3">
                <div class="w-8 h-8 rounded-full bg-green-100 text-green-800 flex items-center justify-center font-bold text-sm flex-shrink-0">
                  3
                </div>
                <div>
                  <p class="font-medium text-gray-800 text-sm">中医馆复核负责人</p>
                  <p class="text-gray-500 text-xs mt-0.5">
                    负责最终复核、验收通过、归档完成
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div class="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl shadow-sm border border-blue-100 p-6 mt-6">
            <h2 class="text-lg font-semibold text-gray-800 mb-3">状态说明</h2>
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="w-3 h-3 rounded-full bg-yellow-400"></span>
                <span class="text-sm text-gray-700">待接单 - 等待处理</span>
              </div>
              <div class="flex items-center gap-2">
                <span class="w-3 h-3 rounded-full bg-blue-400"></span>
                <span class="text-sm text-gray-700">已接单 - 正在处理</span>
              </div>
              <div class="flex items-center gap-2">
                <span class="w-3 h-3 rounded-full bg-green-400"></span>
                <span class="text-sm text-gray-700">验收通过 - 已归档</span>
              </div>
              <div class="flex items-center gap-2 mt-3 pt-3 border-t border-blue-200">
                <span class="w-3 h-3 rounded-full bg-red-400"></span>
                <span class="text-sm text-gray-700">逾期 - 处理超时</span>
              </div>
              <div class="flex items-center gap-2">
                <span class="w-3 h-3 rounded-full bg-orange-400"></span>
                <span class="text-sm text-gray-700">退回 - 需要补正</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
