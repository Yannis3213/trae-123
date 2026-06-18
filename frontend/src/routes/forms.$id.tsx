import React, { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ClueForm, AuditRecord } from "../lib/api";
import { useAuth } from "../lib/auth";
import { STATUS_MAP, ROLE_ACTION_MAP } from "../lib/constants";

export const Route = createFileRoute("/forms/$id")({
  component: FormDetailPage,
});

function FormDetailPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [remark, setRemark] = useState("");

  const role = user?.role || "registrar";
  const userId = user?.id || "";

  const {
    data: form,
    isLoading: formLoading,
    error: formError,
  } = useQuery<ClueForm>({
    queryKey: ["forms", id],
    queryFn: () => api.getForm(id),
    enabled: !!id,
  });

  const { data: trails = [] } = useQuery<AuditRecord[]>({
    queryKey: ["forms", id, "audit-trail"],
    queryFn: () => api.getFormAuditTrail(id),
    enabled: !!id,
  });

  const transitionMutation = useMutation({
    mutationFn: (vars: { action: string; remark: string }) =>
      api.transition(id, vars.action, userId, vars.remark),
    onSuccess: () => {
      setRemark("");
      queryClient.invalidateQueries({ queryKey: ["forms"] });
      queryClient.invalidateQueries({ queryKey: ["forms", id] });
      queryClient.invalidateQueries({ queryKey: ["forms", id, "audit-trail"] });
      queryClient.invalidateQueries({ queryKey: ["batch-results"] });
      queryClient.invalidateQueries({ queryKey: ["audit-trail"] });
    },
  });

  const handleAction = (action: string, remarkRequired?: boolean) => {
    if (remarkRequired && !remark.trim()) {
      alert("请填写备注信息");
      return;
    }
    transitionMutation.mutate({ action, remark });
  };

  if (formLoading) {
    return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  }

  if (formError && !form) {
    return (
      <div style={{ padding: 40, textAlign: "center", color: "#c62828" }}>
        {(formError as Error).message}
        <br />
        <button
          onClick={() => navigate({ to: "/" })}
          style={{ marginTop: 12, padding: "6px 16px", cursor: "pointer" }}
        >
          返回列表
        </button>
      </div>
    );
  }

  if (!form) {
    return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  }

  const actions = ROLE_ACTION_MAP[role] || [];
  const actionLoading = transitionMutation.isPending;

  const statusBadgeStyle = (status: string): React.CSSProperties => {
    const colors: Record<string, { bg: string; color: string }> = {
      pending: { bg: "#fff3e0", color: "#e65100" },
      approved: { bg: "#e8f5e9", color: "#2e7d32" },
      synced: { bg: "#e3f2fd", color: "#1565c0" },
      rejected: { bg: "#ffebee", color: "#c62828" },
      correcting: { bg: "#fff8e1", color: "#f57f17" },
    };
    const c = colors[status] || { bg: "#eee", color: "#333" };
    return {
      display: "inline-block",
      padding: "4px 14px",
      borderRadius: 12,
      fontSize: 13,
      fontWeight: 500,
      background: c.bg,
      color: c.color,
    };
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <button
          onClick={() => navigate({ to: "/" })}
          style={{
            padding: "6px 16px",
            border: "1px solid #d9d9d9",
            borderRadius: 4,
            background: "#fff",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          ← 返回列表
        </button>
        <h2 style={{ margin: 0, fontSize: 18 }}>{form.form_number}</h2>
        <span style={statusBadgeStyle(form.status)}>
          {STATUS_MAP[form.status] || form.status}
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          marginBottom: 20,
        }}
      >
        <div style={{ background: "#fff", borderRadius: 8, padding: 20, border: "1px solid #eee" }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>基本信息</h3>
          <table style={{ width: "100%", fontSize: 13 }}>
            <tbody>
              {[
                ["编号", form.form_number],
                ["线索来源", form.clue_source],
                ["线索类型", form.clue_type],
                ["涉及人员", form.involved_person],
                ["涉及地点", form.involved_location],
                ["当前处理人", form.current_handler_name || "-"],
                ["版本", String(form.version)],
                ["批次", form.batch_id || "-"],
              ].map(([label, value]) => (
                <tr key={label}>
                  <td style={{ padding: "6px 12px 6px 0", color: "#888", width: 100 }}>
                    {label}
                  </td>
                  <td style={{ padding: 6 }}>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ background: "#fff", borderRadius: 8, padding: 20, border: "1px solid #eee" }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>线索内容</h3>
          <p style={{ fontSize: 13, lineHeight: 1.8, margin: 0 }}>{form.clue_content}</p>
          {form.correction_note && (
            <>
              <h4 style={{ margin: "16px 0 8px", fontSize: 14, color: "#f57f17" }}>补正说明</h4>
              <p style={{ fontSize: 13, lineHeight: 1.8, margin: 0, color: "#f57f17" }}>
                {form.correction_note}
              </p>
            </>
          )}
        </div>
      </div>

      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          padding: 20,
          border: "1px solid #eee",
          marginBottom: 20,
        }}
      >
        <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>操作</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {actions.map((a) => (
            <button
              key={a.action}
              onClick={() => handleAction(a.action, a.remarkRequired)}
              disabled={actionLoading}
              style={{
                padding: "8px 20px",
                border: "none",
                borderRadius: 4,
                background: "#1a1a2e",
                color: "#fff",
                cursor: actionLoading ? "not-allowed" : "pointer",
                fontSize: 13,
                opacity: actionLoading ? 0.6 : 1,
              }}
            >
              {a.label}
            </button>
          ))}
          <input
            type="text"
            placeholder="备注（补正/驳回时必填）"
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            style={{
              padding: "8px 12px",
              border: "1px solid #d9d9d9",
              borderRadius: 4,
              fontSize: 13,
              flex: 1,
              minWidth: 200,
            }}
          />
        </div>
        {transitionMutation.isError && (
          <div style={{ marginTop: 8, color: "#c62828", fontSize: 13 }}>
            {(transitionMutation.error as Error).message}
          </div>
        )}
      </div>

      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          padding: 20,
          border: "1px solid #eee",
        }}
      >
        <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>审计轨迹</h3>
        {trails.length === 0 ? (
          <div style={{ color: "#999", fontSize: 13 }}>暂无记录</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #eee", background: "#fafafa" }}>
                <th style={{ padding: 8, textAlign: "left" }}>时间</th>
                <th style={{ padding: 8, textAlign: "left" }}>操作人</th>
                <th style={{ padding: 8, textAlign: "left" }}>动作</th>
                <th style={{ padding: 8, textAlign: "left" }}>状态变更</th>
                <th style={{ padding: 8, textAlign: "left" }}>备注</th>
              </tr>
            </thead>
            <tbody>
              {trails.map((t) => (
                <tr key={t.id} style={{ borderBottom: "1px solid #f0f0f0" }}>
                  <td style={{ padding: 8, fontSize: 11, color: "#888" }}>
                    {new Date(t.created_at).toLocaleString("zh-CN")}
                  </td>
                  <td style={{ padding: 8 }}>{t.operator_name || "-"}</td>
                  <td style={{ padding: 8 }}>{t.action}</td>
                  <td style={{ padding: 8 }}>
                    {STATUS_MAP[t.from_status] || t.from_status || "-"} →{" "}
                    {STATUS_MAP[t.to_status] || t.to_status}
                  </td>
                  <td style={{ padding: 8 }}>{t.remark}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
