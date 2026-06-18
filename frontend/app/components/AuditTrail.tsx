import { StatusBadge } from "~/components/StatusBadge";
import type { AuditLog } from "~/types";
import { RoleDisplay, CorrectionTypeDisplay } from "~/types";

interface AuditTrailProps {
  logs: AuditLog[];
  title?: string;
}

export function AuditTrail({ logs, title = "审计轨迹" }: AuditTrailProps) {
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="px-4 py-3 border-b border-gray-200">
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
      </div>

      <div className="p-4">
        {logs.length === 0 ? (
          <div className="text-center py-8 text-gray-500">暂无审计记录</div>
        ) : (
          <div className="relative">
            <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" />

            <div className="space-y-6">
              {logs.map((log, index) => (
                <div key={log.id} className="relative pl-10">
                  <div
                    className={`absolute left-2 w-4 h-4 rounded-full border-2 border-white ${
                      index === 0 ? "bg-blue-600" : "bg-gray-400"
                    }`}
                  />

                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900">
                          {log.operator}
                        </span>
                        <span className="text-xs text-gray-500">
                          ({RoleDisplay[log.operator_role] || log.operator_role})
                        </span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {formatDate(log.created_at)}
                      </span>
                    </div>

                    <div className="text-sm text-gray-700 mb-2">{log.action}</div>

                    <div className="flex items-center gap-2 text-sm flex-wrap">
                      <span className="text-gray-500">状态：</span>
                      <StatusBadge status={log.from_status} type="status" />
                      <span className="text-gray-400">→</span>
                      <StatusBadge status={log.to_status} type="status" />
                      {log.version_from != null && log.version_to != null && (
                        <span className="text-xs text-gray-400 ml-1">
                          (V{log.version_from} → V{log.version_to})
                        </span>
                      )}
                    </div>

                    {log.correction_type && (
                      <div className="mt-2 text-sm">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                          {CorrectionTypeDisplay[log.correction_type] || log.correction_type}
                        </span>
                      </div>
                    )}

                    {log.remark && (
                      <div className="mt-2 text-sm text-gray-600">
                        <span className="text-gray-500">备注：</span>
                        {log.remark}
                      </div>
                    )}

                    {log.failure_reason && (
                      <div className="mt-2 text-sm text-red-600">
                        <span className="font-medium">失败原因：</span>
                        {log.failure_reason}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AuditTrail;
