import React, { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { STATUS_MAP, ROLE_ACTION_MAP, ROLE_STATUS_FILTER } from "../lib/constants";

export const Route = createFileRoute("/")({
  component: QueuePage,
});

function QueuePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchResult, setBatchResult] = useState<any>(null);
  const [remark, setRemark] = useState("");

  const role = user?.role || "registrar";
  const userId = user?.id || "";

  const { data: forms = [], isLoading, refetch } = useQuery({
    queryKey: ["forms", { role, status: statusFilter || undefined }],
    queryFn: () => api.getForms({ role, status: statusFilter || undefined }),
    enabled: !!user,
  });

  const batchTransitionMutation = useMutation({
    mutationFn: (vars: { formIds: string[]; action: string; remark: string }) =>
      api.batchTransition(vars.formIds, vars.action, userId, vars.remark),
    onSuccess: (result) => {
      setBatchResult(result);
      setSelectedIds(new Set());
      setRemark("");
      queryClient.invalidateQueries({ queryKey: ["forms"] });
      queryClient.invalidateQueries({ queryKey: ["batch-results"] });
      queryClient.invalidateQueries({ queryKey: ["batch-results", result.batch_id] });
      queryClient.invalidateQueries({ queryKey: ["audit-trail"] });
      result.items?.forEach((item: any) => {
        if (item.form_id) {
          queryClient.invalidateQueries({ queryKey: ["forms", item.form_id] });
          queryClient.invalidateQueries({ queryKey: ["forms", item.form_id, "audit-trail"] });
        }
      });
    },
  });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === forms.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(forms.map((f) => f.id)));
    }
  };

  const handleBatchAction = (action: string, remarkRequired?: boolean) => {
    if (selectedIds.size === 0) return;
    if (remarkRequired && !remark.trim()) {
      alert("请填写备注信息");
      return;
    }
    batchTransitionMutation.mutate({
      formIds: Array.from(selectedIds),
      action,
      remark,
    });
  };

  const filters = ROLE_STATUS_FILTER[role] || ROLE_STATUS_FILTER.registrar;
  const actions = ROLE_ACTION_MAP[role] || [];
  const actionLoading = batchTransitionMutation.isPending;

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
      padding: "2px 10px",
      borderRadius: 12,
      fontSize: 12,
      fontWeight: 500,
      background: c.bg,
      color: c.color,
    };
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>线索核查单队列</h2>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", gap: 4 }}>
          {filters.map((f) => (
            <button
              key={f.value}
              onClick={() => setStatusFilter(f.value)}
              style={{
                padding: "6px 14px",
                border: "1px solid #d9d9d9",
                borderRadius: 4,
                background: statusFilter === f.value ? "#1a1a2e" : "#fff",
                color: statusFilter === f.value ? "#fff" : "#333",
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span style={{ fontSize: 13, color: "#666" }}>共 {forms.length} 条</span>
        <button
          onClick={() => refetch()}
          style={{
            padding: "6px 14px",
            border: "1px solid #d9d9d9",
            borderRadius: 4,
            background: "#fff",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          刷新
        </button>
      </div>

      {selectedIds.size > 0 && (
        <div
          style={{
            background: "#fff",
            border: "1px solid #d9d9d9",
            borderRadius: 8,
            padding: 12,
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 14, fontWeight: 500 }}>已选 {selectedIds.size} 条</span>
          {actions.map((a) => (
            <button
              key={a.action}
              onClick={() => handleBatchAction(a.action, a.remarkRequired)}
              disabled={actionLoading}
              style={{
                padding: "6px 16px",
                border: "none",
                borderRadius: 4,
                background: "#1a1a2e",
                color: "#fff",
                cursor: actionLoading ? "not-allowed" : "pointer",
                fontSize: 13,
                opacity: actionLoading ? 0.6 : 1,
              }}
            >
              批量{a.label}
            </button>
          ))}
          <input
            type="text"
            placeholder="备注（补正/驳回时必填）"
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            style={{
              padding: "6px 12px",
              border: "1px solid #d9d9d9",
              borderRadius: 4,
              fontSize: 13,
              flex: 1,
              minWidth: 200,
            }}
          />
          {batchTransitionMutation.isError && (
            <span style={{ color: "#c62828", fontSize: 13 }}>
              {(batchTransitionMutation.error as Error).message}
            </span>
          )}
        </div>
      )}

      {batchResult && (
        <div
          style={{
            background: batchResult.fail_count > 0 ? "#fff3e0" : "#e8f5e9",
            border: `1px solid ${batchResult.fail_count > 0 ? "#ffcc80" : "#a5d6a7"}`,
            borderRadius: 8,
            padding: 12,
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            批次 {batchResult.batch_id}：总计 {batchResult.total_count} 条，成功 {batchResult.success_count} 条
            {batchResult.fail_count > 0 && `，失败 ${batchResult.fail_count} 条`}
          </div>
          {batchResult.items?.length > 0 && (
            <div style={{ marginTop: 8 }}>
              {batchResult.items.map((item: any) => (
                <div
                  key={item.id}
                  style={{
                    padding: "4px 8px",
                    marginBottom: 2,
                    background: item.success ? "transparent" : "#ffebee",
                    borderRadius: 4,
                    color: item.success ? "#2e7d32" : "#c62828",
                    fontSize: 12,
                  }}
                >
                  <span style={{ fontWeight: 500 }}>{item.form_number}</span>
                  {item.success ? (
                    <span> 成功 (v{item.version})</span>
                  ) : (
                    <span> 失败：{item.error_reason}</span>
                  )}
                </div>
              ))}
            </div>
          )}
          <button
            onClick={() => setBatchResult(null)}
            style={{
              marginTop: 8,
              padding: "4px 10px",
              border: "1px solid #d9d9d9",
              borderRadius: 4,
              background: "#fff",
              cursor: "pointer",
              fontSize: 12,
            }}
          >
            关闭
          </button>
        </div>
      )}

      {isLoading ? (
        <div style={{ textAlign: "center", padding: 40 }}>加载中...</div>
      ) : forms.length === 0 ? (
        <div style={{ textAlign: "center", padding: 40, color: "#999" }}>暂无数据</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              background: "#fff",
              borderRadius: 8,
              overflow: "hidden",
              fontSize: 13,
            }}
          >
            <thead>
              <tr style={{ background: "#fafafa", borderBottom: "2px solid #eee" }}>
                <th style={{ padding: 10, textAlign: "left", width: 40 }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.size === forms.length && forms.length > 0}
                    onChange={toggleAll}
                  />
                </th>
                <th style={{ padding: 10, textAlign: "left" }}>编号</th>
                <th style={{ padding: 10, textAlign: "left" }}>线索来源</th>
                <th style={{ padding: 10, textAlign: "left" }}>线索类型</th>
                <th style={{ padding: 10, textAlign: "left" }}>涉及人员</th>
                <th style={{ padding: 10, textAlign: "left" }}>状态</th>
                <th style={{ padding: 10, textAlign: "left" }}>当前处理人</th>
                <th style={{ padding: 10, textAlign: "left" }}>版本</th>
                <th style={{ padding: 10, textAlign: "left" }}>批次</th>
                <th style={{ padding: 10, textAlign: "left" }}>更新时间</th>
                <th style={{ padding: 10, textAlign: "left" }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {forms.map((f) => (
                <tr
                  key={f.id}
                  style={{ borderBottom: "1px solid #f0f0f0" }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#fafafa")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "")}
                >
                  <td style={{ padding: 10 }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(f.id)}
                      onChange={() => toggleSelect(f.id)}
                    />
                  </td>
                  <td style={{ padding: 10, fontWeight: 500 }}>{f.form_number}</td>
                  <td style={{ padding: 10 }}>{f.clue_source}</td>
                  <td style={{ padding: 10 }}>{f.clue_type}</td>
                  <td style={{ padding: 10 }}>{f.involved_person}</td>
                  <td style={{ padding: 10 }}>
                    <span style={statusBadgeStyle(f.status)}>
                      {STATUS_MAP[f.status] || f.status}
                    </span>
                  </td>
                  <td style={{ padding: 10 }}>{f.current_handler_name || "-"}</td>
                  <td style={{ padding: 10 }}>{f.version}</td>
                  <td style={{ padding: 10, fontSize: 11, color: "#888" }}>
                    {f.batch_id || "-"}
                  </td>
                  <td style={{ padding: 10, fontSize: 11, color: "#888" }}>
                    {new Date(f.updated_at).toLocaleString("zh-CN")}
                  </td>
                  <td style={{ padding: 10 }}>
                    <button
                      onClick={() =>
                        navigate({
                          to: "/forms/$id",
                          params: { id: f.id },
                        })
                      }
                      style={{
                        padding: "4px 12px",
                        border: "1px solid #1a1a2e",
                        borderRadius: 4,
                        background: "transparent",
                        color: "#1a1a2e",
                        cursor: "pointer",
                        fontSize: 12,
                      }}
                    >
                      详情
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
