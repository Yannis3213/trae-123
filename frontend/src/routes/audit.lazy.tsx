import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import apiClient from "../api/client";
import { AuditLog, ROLE_LABELS } from "../api/types";
import { useAuthStore } from "../store/authStore";
import Layout from "../components/Layout";
import { createLazyFileRoute } from "@tanstack/react-router";

export const Route = createLazyFileRoute("/audit")({
  component: AuditLogsPage,
});

function AuditLogsPage() {
  const { user } = useAuthStore();
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [actionFilter, setActionFilter] = useState<string>("");
  const [resourceTypeFilter, setResourceTypeFilter] = useState<string>("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["auditLogs", page, pageSize, actionFilter, resourceTypeFilter],
    queryFn: async () => {
      const params: Record<string, any> = {
        page,
        page_size: pageSize,
      };
      if (actionFilter) params.action = actionFilter;
      if (resourceTypeFilter) params.resource_type = resourceTypeFilter;

      const response = await apiClient.get("/audit/logs", { params });
      return response.data;
    },
  });

  const canViewAudit = user?.role === "AUDIT" || user?.role === "REVIEW";

  if (!canViewAudit) {
    return (
      <Layout>
        <div className="text-center py-20">
          <div className="text-red-500 text-xl font-semibold mb-4">无权限访问</div>
          <div className="text-gray-500">仅苗种审核主管和基地复核负责人可查看审计日志</div>
        </div>
      </Layout>
    );
  }

  const actionOptions = [
    { value: "", label: "全部操作" },
    { value: "LOGIN", label: "登录" },
    { value: "CREATE", label: "创建" },
    { value: "UPDATE", label: "更新" },
    { value: "SUBMIT", label: "提交" },
    { value: "AUDIT", label: "审核" },
    { value: "REJECT_AUDIT", label: "审核退回" },
    { value: "REVIEW", label: "复核" },
    { value: "REJECT_REVIEW", label: "复核退回" },
    { value: "ARCHIVE", label: "归档" },
    { value: "UPLOAD_ATTACHMENT", label: "上传附件" },
    { value: "BATCH_IMPORT", label: "批量导入" },
    { value: "BATCH_PROCESS", label: "批量处理" },
    { value: "BATCH_RETRY", label: "批量重试" },
  ];

  const resourceTypeOptions = [
    { value: "", label: "全部资源" },
    { value: "SEED_RECORD", label: "苗种记录" },
    { value: "ATTACHMENT", label: "附件" },
    { value: "IMPORT_BATCH", label: "导入批次" },
    { value: "USER", label: "用户" },
  ];

  const formatAction = (action: string) => {
    const option = actionOptions.find(o => o.value === action);
    return option?.label || action;
  };

  const formatResourceType = (type?: string) => {
    if (!type) return "-";
    const option = resourceTypeOptions.find(o => o.value === type);
    return option?.label || type;
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">审计日志</h1>
            <p className="text-gray-500 mt-1">系统操作审计追踪记录</p>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex flex-wrap gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">操作类型</label>
              <select
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
                className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {actionOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">资源类型</label>
              <select
                value={resourceTypeFilter}
                onChange={(e) => {
                  setResourceTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {resourceTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-10">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-4"></div>
            <div className="text-gray-500">加载中...</div>
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-600">
            加载失败：{(error as any).response?.data?.message || (error as any).message}
          </div>
        ) : (
          <>
            <div className="bg-white rounded-lg shadow overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">时间</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">操作人</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">角色</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">操作</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">资源类型</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">资源ID</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">IP地址</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {data?.items?.map((log: AuditLog) => (
                      <tr key={log.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString("zh-CN")}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {log.user_name || `用户#${log.user_id}`}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                            {ROLE_LABELS[log.user_role as keyof typeof ROLE_LABELS] || log.user_role}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900 font-medium">
                          {formatAction(log.action)}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {formatResourceType(log.resource_type)}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {log.resource_id || "-"}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500 font-mono">
                          {log.ip_address || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data?.items?.length === 0 && (
                <div className="text-center py-10 text-gray-500">
                  暂无审计日志记录
                </div>
              )}
            </div>

            <div className="flex justify-between items-center">
              <div className="text-sm text-gray-500">
                共 {data?.total || 0} 条记录
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                >
                  上一页
                </button>
                <span className="px-4 py-2 text-sm text-gray-600">
                  第 {page} 页
                </span>
                <button
                  onClick={() => setPage(page + 1)}
                  disabled={data?.items?.length < pageSize}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                >
                  下一页
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}

export default AuditLogsPage;
