import { component$, useSignal, useTask$, $ } from "@builder.io/qwik";
import { type DocumentHead } from "@builder.io/qwik-city";
import { getAuditLogs, getProcessingRecords } from "~/lib/api";
import { formatDate } from "~/lib/auth";

export default component$(() => {
  const activeTab = useSignal("audit");
  const auditLogs = useSignal<any[]>([]);
  const processingRecords = useSignal<any[]>([]);
  const loading = useSignal(false);
  const filterOrderNo = useSignal("");

  const loadAuditLogs = $(async () => {
    loading.value = true;
    try {
      const data = await getAuditLogs({ limit: 100 });
      auditLogs.value = data.items;
    } finally {
      loading.value = false;
    }
  });

  const loadProcessingRecords = $(async () => {
    loading.value = true;
    try {
      const data = await getProcessingRecords();
      processingRecords.value = data;
    } finally {
      loading.value = false;
    }
  });

  useTask$(() => {
    loadAuditLogs();
    loadProcessingRecords();
  });

  return (
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
        <h2 style="font-size: 18px; font-weight: 600;">审计日志</h2>
      </div>

      <div class="tabs">
        <button
          class={`tab ${activeTab.value === "audit" ? "active" : ""}`}
          onClick$={() => {
            activeTab.value = "audit";
            loadAuditLogs();
          }}
        >
          📜 系统审计
        </button>
        <button
          class={`tab ${activeTab.value === "processing" ? "active" : ""}`}
          onClick$={() => {
            activeTab.value = "processing";
            loadProcessingRecords();
          }}
        >
          🔄 流转记录
        </button>
      </div>

      {loading.value && (
        <div class="card">
          <p style="text-align: center; padding: 40px;">加载中...</p>
        </div>
      )}

      {activeTab.value === "audit" && !loading.value && (
        <div class="card">
          <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">
            系统审计日志
          </h3>
          {auditLogs.value.length === 0 ? (
            <div class="empty-state">暂无审计记录</div>
          ) : (
            <table class="table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>操作人</th>
                  <th>角色</th>
                  <th>操作</th>
                  <th>关联单据</th>
                  <th>详情</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.value.map((log) => (
                  <tr key={log.id}>
                    <td style="font-size: 13px;">{formatDate(log.created_at)}</td>
                    <td>
                      <div style="font-weight: 500;">{log.operator_name}</div>
                    </td>
                    <td>
                      <span class="status-badge status-review">
                        {log.operator_role}
                      </span>
                    </td>
                    <td>{log.action}</td>
                    <td>
                      {log.order_id ? (
                        <span style="font-family: monospace; font-size: 12px;">
                          #{log.order_id}
                        </span>
                      ) : (
                        <span style="color: #94a3b8;">-</span>
                      )}
                    </td>
                    <td style="max-width: 400px; font-size: 13px; color: #64748b;">
                      {log.detail}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab.value === "processing" && !loading.value && (
        <div class="card">
          <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">
            单据流转记录
          </h3>
          {processingRecords.value.length === 0 ? (
            <div class="empty-state">暂无流转记录</div>
          ) : (
            <div class="timeline">
              {processingRecords.value.map((r) => (
                <div key={r.id} class="timeline-item">
                  <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div>
                      <div class="timeline-time">{formatDate(r.created_at)}</div>
                      <div class="timeline-action">
                        <span style="font-family: monospace; font-size: 12px; color: #64748b; margin-right: 8px;">
                          #{r.order_id}
                        </span>
                        <span
                          class="status-badge"
                          style="background: #f1f5f9; color: #1e293b; margin-right: 8px;"
                        >
                          {r.from_status} → {r.to_status}
                        </span>
                        {r.action}
                        <span style="color: #64748b; font-weight: normal; margin-left: 8px;">
                          - {r.handler}
                        </span>
                      </div>
                    </div>
                  </div>
                  {r.remark && (
                    <div class="timeline-detail">💬 {r.remark}</div>
                  )}
                  {r.anomaly_reason && (
                    <div class="timeline-detail" style="color: #dc2626;">
                      ⚠️ 异常原因: {r.anomaly_reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: "审计日志 - 社区健身房器械巡检系统",
};
