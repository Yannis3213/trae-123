import { createLazyFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import apiClient from "../api/client";
import { SeedRecord, StatsSummary, STATUS_LABELS, STATUS_COLORS, ROLE_LABELS } from "../api/types";
import { useAuthStore } from "../store/authStore";
import dayjs from "dayjs";

export const Route = createLazyFileRoute("/")({
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: "/login" });
    }
  }, [isAuthenticated, navigate]);

  const { data: stats } = useQuery({
    queryKey: ["stats"],
    queryFn: async () => {
      const res = await apiClient.get<StatsSummary>("/api/stats/summary");
      return res.data;
    },
    enabled: isAuthenticated,
  });

  const { data: records } = useQuery({
    queryKey: ["seed-records"],
    queryFn: async () => {
      const res = await apiClient.get<{ items: SeedRecord[]; total: number }>(
        "/api/seed-records?page_size=10"
      );
      return res.data;
    },
    enabled: isAuthenticated,
  });

  if (!isAuthenticated || !user) {
    return null;
  }

  const statGroups = [
    { key: "draft", label: "草稿", count: stats?.draft_count || 0, color: "bg-gray-500" },
    { key: "pending_audit", label: "待审核", count: stats?.pending_audit_count || 0, color: "bg-yellow-500" },
    { key: "pending_review", label: "待复核", count: stats?.pending_review_count || 0, color: "bg-blue-500" },
    { key: "archived", label: "已归档", count: stats?.archived_count || 0, color: "bg-green-500" },
    { key: "exception", label: "异常", count: stats?.exception_count || 0, color: "bg-purple-500" },
    { key: "rejected", label: "已退回", count: (stats?.rejected_audit_count || 0) + (stats?.rejected_review_count || 0), color: "bg-red-500" },
  ];

  const hasEvidence = (record: SeedRecord, type: string) => {
    return record.attachments?.some(a => a.evidence_type === type);
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">苗种记录管理系统</h1>
        <p className="text-gray-600">
          欢迎，<span className="font-medium text-primary-600">{user.name}</span>
          <span className="ml-2 px-2 py-1 bg-primary-100 text-primary-700 rounded text-sm">
            {ROLE_LABELS[user.role]}
          </span>
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        {statGroups.map((stat) => (
          <div
            key={stat.key}
            className="bg-white rounded-lg shadow p-4 border-l-4"
            style={{ borderLeftColor: stat.color.includes("bg-") ? undefined : stat.color }}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">{stat.label}</p>
                <p className="text-2xl font-bold text-gray-900">{stat.count}</p>
              </div>
              <div className={`w-3 h-3 rounded-full ${stat.color}`}></div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-lg shadow">
          <div className="p-4 border-b border-gray-200 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900">苗种记录队列</h2>
            <button
              onClick={() => navigate({ to: "/seed-records" })}
              className="text-primary-600 hover:text-primary-700 text-sm font-medium"
            >
              查看全部 →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">记录编号</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">塘口</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">品种</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">数量</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">证据</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {records?.items?.map((record) => (
                  <tr
                    key={record.id}
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => navigate({ to: "/seed-records/$id", params: { id: String(record.id) } })}
                  >
                    <td className="px-4 py-3 text-sm text-gray-900 font-mono">{record.record_no}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{record.pond_no}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{record.species}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{record.quantity}{record.unit}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[record.status]}`}>
                        {STATUS_LABELS[record.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <span className={`text-xs px-1.5 py-0.5 rounded ${hasEvidence(record, "SEED_INPUT") ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-400"}`}>
                          入塘
                        </span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${hasEvidence(record, "SURVIVAL_OBSERVATION") ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-400"}`}>
                          成活
                        </span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${hasEvidence(record, "BATCH_ARCHIVE") ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-400"}`}>
                          归档
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">证据摘要</h3>
            <div className="space-y-3">
              {["SEED_INPUT", "SURVIVAL_OBSERVATION", "BATCH_ARCHIVE"].map((type) => (
                <div key={type} className="p-3 bg-gray-50 rounded-lg">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium text-gray-700">
                      {type === "SEED_INPUT" ? "苗种入塘" : type === "SURVIVAL_OBSERVATION" ? "成活观察" : "批次归档"}
                    </span>
                    <span className="text-xs text-gray-500">
                      {records?.items?.filter(r => hasEvidence(r, type)).length || 0} / {records?.items?.length || 0}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-primary-500 h-2 rounded-full transition-all"
                      style={{
                        width: `${records?.items ? ((records.items.filter(r => hasEvidence(r, type)).length / records.items.length) * 100) : 0}%`
                      }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">待办提醒</h3>
            <div className="space-y-2">
              {user.role === "REGISTER" && (
                <>
                  <div className="flex items-center gap-2 p-2 bg-yellow-50 rounded text-sm text-yellow-800">
                    <span className="w-2 h-2 bg-yellow-500 rounded-full"></span>
                    {stats?.draft_count || 0} 条草稿待提交
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-red-50 rounded text-sm text-red-800">
                    <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                    {stats?.rejected_audit_count || 0} 条被退回需补正
                  </div>
                </>
              )}
              {user.role === "AUDIT" && (
                <div className="flex items-center gap-2 p-2 bg-yellow-50 rounded text-sm text-yellow-800">
                  <span className="w-2 h-2 bg-yellow-500 rounded-full"></span>
                  {stats?.pending_audit_count || 0} 条待审核
                </div>
              )}
              {user.role === "REVIEW" && (
                <>
                  <div className="flex items-center gap-2 p-2 bg-blue-50 rounded text-sm text-blue-800">
                    <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                    {stats?.pending_review_count || 0} 条待复核
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-purple-50 rounded text-sm text-purple-800">
                    <span className="w-2 h-2 bg-purple-500 rounded-full"></span>
                    {stats?.exception_count || 0} 条异常需处理
                  </div>
                </>
              )}
            </div>
          </div>

          {records?.items?.some(r => r.exception_reasons && r.exception_reasons.length > 0) && (
            <div className="bg-white rounded-lg shadow p-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">异常提醒</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {records.items
                  .filter(r => r.exception_reasons && r.exception_reasons.length > 0)
                  .slice(0, 5)
                  .map((record) =>
                    record.exception_reasons?.filter(e => !e.resolved).map((exc) => (
                      <div key={`${record.id}-${exc.id}`} className="p-3 bg-red-50 rounded-lg border border-red-100">
                        <div className="flex justify-between items-start mb-1">
                          <span className="text-sm font-medium text-red-800">{record.record_no}</span>
                          <span className="text-xs text-red-600">{exc.reason_type}</span>
                        </div>
                        <p className="text-sm text-red-700">{exc.description}</p>
                        {exc.responsible_role && (
                          <p className="text-xs text-red-600 mt-1">
                            需 <span className="font-medium">{ROLE_LABELS[exc.responsible_role as keyof typeof ROLE_LABELS] || exc.responsible_role}</span> 处理
                          </p>
                        )}
                      </div>
                    ))
                  )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
