import { createLazyFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { GET, getCurrentUser } from "~/lib/api";

type Stats = {
  total: number;
  pending_dispatch: number;
  in_progress: number;
  closed: number;
  by_priority: Record<string, number>;
  by_queue: Record<string, number>;
  incomplete_acceptance: number;
  incomplete_revisit: number;
  incomplete_report: number;
  has_diff: number;
  by_status_label: Record<string, number>;
  by_priority_label: Record<string, number>;
  by_queue_label: Record<string, number>;
};

export const Route = createLazyFileRoute("/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const user = getCurrentUser();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      const s = await GET<Stats>("/api/work-orders/stats");
      setStats(s);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !stats) {
    return <div className="text-gray-500 py-8">加载中...</div>;
  }

  const statusCards = [
    { label: "工单总数", value: stats.total, color: "bg-gray-600", key: "total" },
    { label: "待派发", value: stats.pending_dispatch, color: "bg-yellow-500", key: "pending_dispatch" },
    { label: "处理中", value: stats.in_progress, color: "bg-blue-600", key: "in_progress" },
    { label: "已关闭", value: stats.closed, color: "bg-green-600", key: "closed" },
  ];

  const alertCards = [
    { label: "设施报修信息不齐", value: stats.incomplete_report, color: "bg-yellow-600" },
    { label: "师傅接单信息不齐", value: stats.incomplete_acceptance, color: "bg-orange-500" },
    { label: "验收回访信息不齐", value: stats.incomplete_revisit, color: "bg-red-500" },
    { label: "线上与导入差异", value: stats.has_diff, color: "bg-purple-600" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">工作台</h1>
        <p className="text-gray-500 mt-1">
          {user?.role_label || ""} · 维修工单统计概览
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statusCards.map((c) => (
          <div key={c.key} className="bg-white rounded-lg shadow border border-gray-200 p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm text-gray-500">{c.label}</div>
                <div className="text-3xl font-bold text-gray-900 mt-1">{c.value}</div>
              </div>
              <div className={`w-12 h-12 rounded-lg ${c.color} flex items-center justify-center text-white text-xl font-bold`}>
                {c.value}
              </div>
            </div>
            <Link to={"/work-orders" as any} search={c.key === "total" ? undefined : ({ status: c.key } as any)}
              className="text-blue-600 text-sm hover:underline mt-3 inline-block">
              查看详情 →
            </Link>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {alertCards.map((c) => (
          <div key={c.label} className={`rounded-lg shadow p-5 text-white ${c.color}`}>
            <div className="text-sm opacity-90">{c.label}</div>
            <div className="text-3xl font-bold mt-1">{c.value}</div>
            <div className="text-xs opacity-75 mt-2">此类工单需停留在原队列，信息补齐后再流转</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow border border-gray-200 p-5">
          <div className="font-semibold text-gray-900 mb-4">按状态分布</div>
          <div className="space-y-3">
            {Object.entries(stats.by_status_label).map(([k, v]) => (
              <div key={k} className="flex items-center">
                <div className="w-20 text-sm text-gray-600">{k}</div>
                <div className="flex-1 h-6 bg-gray-100 rounded overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded"
                    style={{ width: `${stats.total ? (v / stats.total) * 100 : 0}%` }}
                  />
                </div>
                <div className="w-12 text-right text-sm text-gray-700 font-medium">{v}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-5">
          <div className="font-semibold text-gray-900 mb-4">按优先级分布</div>
          <div className="space-y-3">
            {Object.entries(stats.by_priority_label).map(([k, v]) => (
              <div key={k} className="flex items-center">
                <div className="w-16 text-sm text-gray-600">{k}</div>
                <div className="flex-1 h-6 bg-gray-100 rounded overflow-hidden">
                  <div
                    className="h-full bg-orange-500 rounded"
                    style={{ width: `${stats.total ? (v / stats.total) * 100 : 0}%` }}
                  />
                </div>
                <div className="w-12 text-right text-sm text-gray-700 font-medium">{v}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-5">
          <div className="font-semibold text-gray-900 mb-4">按队列分布</div>
          <div className="space-y-3">
            {Object.entries(stats.by_queue_label).map(([k, v]) => (
              <div key={k} className="flex items-center">
                <div className="w-24 text-sm text-gray-600">{k}</div>
                <div className="flex-1 h-6 bg-gray-100 rounded overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 rounded"
                    style={{ width: `${stats.total ? (v / stats.total) * 100 : 0}%` }}
                  />
                </div>
                <div className="w-12 text-right text-sm text-gray-700 font-medium">{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
