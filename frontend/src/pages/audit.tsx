import { Component, createSignal, onMount } from "solid-js";
import { useNavigate, A } from "@solidjs/router";
import { useAuth } from "../lib/auth";
import { Layout } from "../components/Layout";
import { StatusBadge } from "../components/StatusBadge";
import { api } from "../lib/api";
import { STATUS_LABELS, MAIN_STATUS_LABELS, ROLE_LABELS } from "../types";
import type { AuditLog } from "../types";

const AuditPage: Component = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [logs, setLogs] = createSignal<AuditLog[]>([]);
  const [loading, setLoading] = createSignal(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await api.listAuditLogs({ limit: 200 });
      setLogs(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    if (!user()) {
      navigate("/login");
      return;
    }
    loadData();
  });

  const formatDate = (s: string) => new Date(s).toLocaleString();

  return (
    <Layout>
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-xl font-bold text-gray-800">审计轨迹</h2>
          <p class="text-sm text-gray-500">显示最近 200 条操作记录</p>
        </div>

        <div class="bg-white rounded-lg shadow overflow-hidden">
          {loading() ? (
            <div class="text-center py-12 text-gray-400">加载中...</div>
          ) : logs().length === 0 ? (
            <div class="text-center py-12 text-gray-400">暂无审计记录</div>
          ) : (
            <table class="min-w-full divide-y divide-gray-200">
              <thead class="bg-gray-50">
                <tr>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    时间
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    派遣单
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    操作
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    操作人
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    状态变更
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    版本
                  </th>
                  <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    备注
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200">
                {logs().map((log) => (
                  <tr class="hover:bg-gray-50">
                    <td class="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
                      {formatDate(log.created_at)}
                    </td>
                    <td class="px-4 py-3 text-sm">
                      <A
                        href={`/dispatch/${log.dispatch_id}`}
                        class="text-blue-600 hover:underline"
                      >
                        #{log.dispatch_id}
                      </A>
                    </td>
                    <td class="px-4 py-3 text-sm font-medium text-gray-800">
                      {log.action_label || log.action}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-600">
                      {log.user?.full_name || "系统"}
                      {log.user && (
                        <span class="text-xs text-gray-400 ml-1">
                          ({ROLE_LABELS[log.user.role] || log.user.role})
                        </span>
                      )}
                    </td>
                    <td class="px-4 py-3 text-xs">
                      <div class="space-y-1">
                        <div>
                          <span class="text-gray-400">状态：</span>
                          {log.previous_status && (
                            <StatusBadge status={log.previous_status} type="status" />
                          )}
                          <span class="mx-1 text-gray-300">→</span>
                          {log.new_status && (
                            <StatusBadge status={log.new_status} type="status" />
                          )}
                        </div>
                        <div>
                          <span class="text-gray-400">流程：</span>
                          {log.previous_main_status && (
                            <span class="text-xs text-gray-500">
                              {MAIN_STATUS_LABELS[log.previous_main_status] || log.previous_main_status}
                            </span>
                          )}
                          <span class="mx-1 text-gray-300">→</span>
                          {log.new_main_status && (
                            <span class="text-xs text-gray-700 font-medium">
                              {MAIN_STATUS_LABELS[log.new_main_status] || log.new_main_status}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-500">v{log.version}</td>
                    <td class="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">
                      {log.remark || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default AuditPage;
