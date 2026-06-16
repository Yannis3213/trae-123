import type { AuditLog } from "~/utils/api";

interface AuditTimelineProps {
  logs: AuditLog[];
}

export default function AuditTimeline({ logs }: AuditTimelineProps) {
  if (logs.length === 0) {
    return (
      <div className="text-center text-gray-400 py-8">暂无审计记录</div>
    );
  }

  return (
    <div className="flow-root">
      <ul className="-mb-8">
        {logs.map((log, idx) => (
          <li key={log.id}>
            <div className="relative pb-8">
              {idx < logs.length - 1 && (
                <span
                  className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200"
                  aria-hidden="true"
                />
              )}
              <div className="relative flex space-x-3">
                <div>
                  <span className="h-8 w-8 rounded-full bg-blue-500 flex items-center justify-center ring-8 ring-white">
                    <svg className="h-4 w-4 text-white" viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fillRule="evenodd"
                        d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </span>
                </div>
                <div className="flex min-w-0 flex-1 justify-between space-x-4 pt-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-gray-700">
                      <span className="font-medium">{log.operator}</span>
                      <span className="text-gray-500">（{log.operator_role}）</span>
                      {" "}执行了{" "}
                      <span className="font-medium text-blue-600">{log.action}</span>
                    </p>
                    {log.from_status && log.to_status && (
                      <p className="text-sm text-gray-500 mt-0.5">
                        {log.from_status} → {log.to_status}
                      </p>
                    )}
                    {log.reason && (
                      <p className="text-sm text-gray-500 mt-0.5">
                        原因：{log.reason}
                      </p>
                    )}
                    {log.fail_reason && (
                      <p className="text-sm text-red-600 mt-0.5">
                        失败原因：{log.fail_reason}
                      </p>
                    )}
                  </div>
                  <div className="whitespace-nowrap text-right text-sm text-gray-400">
                    {log.created_at}
                  </div>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
