import { createSignal, createEffect, For } from "solid-js";
import type { AuditLogEntry, BillStatus } from "~/lib/types";
import { api } from "~/lib/api";
import { StatusBadge } from "./StatusBadge";

interface AuditTrailProps {
  billId: string;
}

export function AuditTrail(props: AuditTrailProps) {
  const [logs, setLogs] = createSignal<AuditLogEntry[]>([]);
  const [loading, setLoading] = createSignal(true);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const data = await api.audit.list(props.billId);
      setLogs(data.audits);
    } catch (error) {
      console.error("Failed to fetch audit trail:", error);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    fetchLogs();
  });

  const getStatusName = (status?: BillStatus, statusName?: string) => {
    if (statusName) return statusName;
    if (!status) return undefined;
    switch (status) {
      case "pending":
        return "待接单";
      case "accepted":
        return "已接单";
      case "verified":
        return "验收通过";
      default:
        return status;
    }
  };

  return (
    <div class="detail-section">
      <h3 class="detail-section-title">操作日志</h3>
      {loading() ? (
        <div class="loading">加载中...</div>
      ) : logs().length === 0 ? (
        <div class="empty-state">
          <div class="empty-icon">📝</div>
          <div>暂无操作记录</div>
        </div>
      ) : (
        <div class="audit-trail">
          <For each={logs()}>
            {(log) => (
              <div class="audit-item">
                <div class="audit-action">{log.action}</div>
                <div class="audit-meta">
                  {log.performed_by} · {new Date(log.performed_at).toLocaleString("zh-CN")}
                </div>
                {(log.from_status || log.to_status) && (
                  <div style="margin-top: 8px; display: flex; gap: 8px; align-items: center;">
                    {log.from_status && <StatusBadge status={log.from_status} statusName={getStatusName(log.from_status, log.from_status_name)} />}
                    {log.to_status && (
                      <>
                        <span style="color: #909399;">→</span>
                        <StatusBadge status={log.to_status} statusName={getStatusName(log.to_status, log.to_status_name)} />
                      </>
                    )}
                  </div>
                )}
                {log.note && <div class="audit-note">{log.note}</div>}
              </div>
            )}
          </For>
        </div>
      )}
    </div>
  );
}
