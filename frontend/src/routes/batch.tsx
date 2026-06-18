import React, { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, AuditRecord, BatchResult } from "../lib/api";
import { useAuth } from "../lib/auth";
import { STATUS_MAP } from "../lib/constants";

const TEMPLATE_ROWS = [
  {
    form_number: "XS-2026-NEW01",
    clue_source: "群众举报",
    clue_content: "示例线索内容1",
    clue_type: "经济犯罪",
    involved_person: "示例人员",
    involved_location: "示例地点",
  },
  {
    form_number: "XS-2026-NEW02",
    clue_source: "110接警",
    clue_content: "示例线索内容2",
    clue_type: "盗窃",
    involved_person: "",
    involved_location: "",
  },
];

export const Route = createFileRoute("/batch")({
  component: BatchPage,
});

function BatchPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [batchIdFilter, setBatchIdFilter] = useState("");
  const [formNumberFilter, setFormNumberFilter] = useState("");
  const [tab, setTab] = useState<"trails" | "batch" | "import">("batch");
  const [jsonInput, setJsonInput] = useState(JSON.stringify(TEMPLATE_ROWS, null, 2));
  const [importError, setImportError] = useState("");

  const userId = user?.id || "";

  const {
    data: trails = [],
    isLoading: trailsLoading,
    refetch: refetchTrails,
  } = useQuery<AuditRecord[]>({
    queryKey: [
      "audit-trail",
      { batch_id: batchIdFilter || undefined, form_number: formNumberFilter || undefined },
    ],
    queryFn: () =>
      api.getAuditTrail({
        batch_id: batchIdFilter || undefined,
        form_number: formNumberFilter || undefined,
      }),
    enabled: !!user,
  });

  const {
    data: batchResults = [],
    refetch: refetchBatchResults,
  } = useQuery<BatchResult[]>({
    queryKey: ["batch-results", batchIdFilter || undefined],
    queryFn: () => api.getBatchResults(batchIdFilter || undefined),
    enabled: !!user,
  });

  const importMutation = useMutation({
    mutationFn: (items: any[]) => api.batchImport(items, userId),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["forms"] });
      queryClient.invalidateQueries({ queryKey: ["batch-results"] });
      queryClient.invalidateQueries({ queryKey: ["batch-results", result.batch_id] });
      queryClient.invalidateQueries({ queryKey: ["audit-trail"] });
      result.items?.forEach((item) => {
        if (item.form_id) {
          queryClient.invalidateQueries({ queryKey: ["forms", item.form_id] });
          queryClient.invalidateQueries({ queryKey: ["forms", item.form_id, "audit-trail"] });
        }
      });
      setImportError("");
      setTab("batch");
    },
    onError: (err) => {
      setImportError((err as Error).message);
    },
  });

  const handleSearch = () => {
    refetchTrails();
    refetchBatchResults();
  };

  const handleImport = () => {
    let items;
    try {
      items = JSON.parse(jsonInput);
      if (!Array.isArray(items)) throw new Error("输入必须是数组");
    } catch (e: any) {
      setImportError(`JSON 解析失败: ${e.message}`);
      return;
    }
    importMutation.mutate(items);
  };

  const importLoading = importMutation.isPending;
  const importResult = importMutation.data;

  return (
    <div>
      <h2 style={{ fontSize: 18, marginBottom: 16 }}>批量导入 & 批量结果 & 审计轨迹</h2>

      <div
        style={{
          display: "flex",
          gap: 8,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <input
          type="text"
          placeholder="批次号"
          value={batchIdFilter}
          onChange={(e) => setBatchIdFilter(e.target.value)}
          style={{
            padding: "8px 12px",
            border: "1px solid #d9d9d9",
            borderRadius: 4,
            fontSize: 13,
            width: 200,
          }}
        />
        <input
          type="text"
          placeholder="核查单编号"
          value={formNumberFilter}
          onChange={(e) => setFormNumberFilter(e.target.value)}
          style={{
            padding: "8px 12px",
            border: "1px solid #d9d9d9",
            borderRadius: 4,
            fontSize: 13,
            width: 200,
          }}
        />
        <button
          onClick={handleSearch}
          style={{
            padding: "8px 20px",
            border: "none",
            borderRadius: 4,
            background: "#1a1a2e",
            color: "#fff",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          查询
        </button>
      </div>

      <div style={{ display: "flex", gap: 4, marginBottom: 12 }}>
        {[
          { key: "batch" as const, label: "批量结果" },
          { key: "trails" as const, label: "审计轨迹" },
          { key: "import" as const, label: "批量导入" },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            style={{
              padding: "8px 16px",
              border: "1px solid #d9d9d9",
              borderRadius: 4,
              background: tab === item.key ? "#1a1a2e" : "#fff",
              color: tab === item.key ? "#fff" : "#333",
              cursor: "pointer",
              fontSize: 13,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "trails" && (
        <div style={{ background: "#fff", borderRadius: 8, border: "1px solid #eee" }}>
          {trailsLoading ? (
            <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>
          ) : trails.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "#999" }}>暂无记录</div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#fafafa", borderBottom: "2px solid #eee" }}>
                    <th style={{ padding: 10, textAlign: "left" }}>时间</th>
                    <th style={{ padding: 10, textAlign: "left" }}>核查单</th>
                    <th style={{ padding: 10, textAlign: "left" }}>操作人</th>
                    <th style={{ padding: 10, textAlign: "left" }}>动作</th>
                    <th style={{ padding: 10, textAlign: "left" }}>状态变更</th>
                    <th style={{ padding: 10, textAlign: "left" }}>批次</th>
                    <th style={{ padding: 10, textAlign: "left" }}>备注</th>
                  </tr>
                </thead>
                <tbody>
                  {trails.map((t) => (
                    <tr key={t.id} style={{ borderBottom: "1px solid #f0f0f0" }}>
                      <td style={{ padding: 10, fontSize: 11, color: "#888" }}>
                        {new Date(t.created_at).toLocaleString("zh-CN")}
                      </td>
                      <td style={{ padding: 10, fontWeight: 500 }}>{t.form_number}</td>
                      <td style={{ padding: 10 }}>{t.operator_name || "-"}</td>
                      <td style={{ padding: 10 }}>{t.action}</td>
                      <td style={{ padding: 10 }}>
                        {STATUS_MAP[t.from_status] || t.from_status || "-"} →{" "}
                        {STATUS_MAP[t.to_status] || t.to_status}
                      </td>
                      <td style={{ padding: 10, fontSize: 11, color: "#888" }}>
                        {t.batch_id || "-"}
                      </td>
                      <td style={{ padding: 10 }}>{t.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "batch" && (
        <div style={{ background: "#fff", borderRadius: 8, border: "1px solid #eee" }}>
          {batchResults.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "#999" }}>暂无批量记录</div>
          ) : (
            batchResults.map((br) => (
              <div
                key={br.batch_id}
                style={{
                  padding: 16,
                  borderBottom: "1px solid #f0f0f0",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span style={{ fontWeight: 600 }}>批次 {br.batch_id}</span>
                    <span style={{ marginLeft: 8, fontSize: 12, color: "#888" }}>
                      {br.operation_display}
                    </span>
                    <span style={{ marginLeft: 12, fontSize: 13, color: "#666" }}>
                      总计 {br.total_count} 条
                    </span>
                    <span style={{ marginLeft: 8, fontSize: 13, color: "#2e7d32" }}>
                      成功 {br.success_count}
                    </span>
                    {br.fail_count > 0 && (
                      <span style={{ marginLeft: 8, fontSize: 13, color: "#c62828" }}>
                        失败 {br.fail_count}
                      </span>
                    )}
                    {br.operator_name && (
                      <span style={{ marginLeft: 8, fontSize: 12, color: "#888" }}>
                        操作人: {br.operator_name}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: "#888" }}>
                    {new Date(br.created_at).toLocaleString("zh-CN")}
                  </div>
                </div>
                {br.items?.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    {br.items.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          padding: "6px 10px",
                          marginBottom: 4,
                          background: item.success ? "#f9fff9" : "#ffebee",
                          borderRadius: 4,
                          fontSize: 12,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 8,
                        }}
                      >
                        <div>
                          <span
                            style={{
                              fontWeight: 500,
                              color: item.success ? "#2e7d32" : "#c62828",
                            }}
                          >
                            {item.form_number}
                          </span>
                          {item.success ? (
                            <span style={{ color: "#2e7d32", marginLeft: 8 }}>
                              成功 v{item.version}
                              {item.from_status && item.to_status && (
                                <span style={{ color: "#888", marginLeft: 8 }}>
                                  ({STATUS_MAP[item.from_status] || item.from_status} →{" "}
                                  {STATUS_MAP[item.to_status] || item.to_status})
                                </span>
                              )}
                            </span>
                          ) : (
                            <span style={{ color: "#c62828", marginLeft: 8 }}>
                              失败: {item.error_reason}
                            </span>
                          )}
                        </div>
                        {item.audit_remark && (
                          <div style={{ color: "#888", fontSize: 11 }}>
                            备注: {item.audit_remark}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {br.remark && (
                  <div style={{ marginTop: 8, fontSize: 12, color: "#888" }}>
                    批次备注: {br.remark}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "import" && (
        <div>
          <div
            style={{
              background: "#fff",
              borderRadius: 8,
              padding: 20,
              border: "1px solid #eee",
              marginBottom: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 500 }}>导入数据（JSON 数组格式）</span>
              <button
                onClick={handleImport}
                disabled={importLoading}
                style={{
                  padding: "8px 24px",
                  border: "none",
                  borderRadius: 4,
                  background: "#1a1a2e",
                  color: "#fff",
                  cursor: importLoading ? "not-allowed" : "pointer",
                  fontSize: 13,
                  opacity: importLoading ? 0.6 : 1,
                }}
              >
                {importLoading ? "导入中..." : "开始导入"}
              </button>
            </div>
            <textarea
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              style={{
                width: "100%",
                minHeight: 240,
                padding: 12,
                border: "1px solid #d9d9d9",
                borderRadius: 4,
                fontFamily: "monospace",
                fontSize: 12,
                lineHeight: 1.6,
                resize: "vertical",
              }}
            />
            <div style={{ marginTop: 8, fontSize: 12, color: "#888" }}>
              每条记录需包含: form_number（编号）, clue_source（来源）, clue_content（内容）,
              可选: clue_type, involved_person, involved_location
            </div>
          </div>

          {importError && (
            <div
              style={{
                background: "#ffebee",
                border: "1px solid #ef9a9a",
                borderRadius: 8,
                padding: 12,
                marginBottom: 16,
                color: "#c62828",
                fontSize: 13,
              }}
            >
              {importError}
            </div>
          )}

          {importResult && (
            <div
              style={{
                background: importResult.fail_count > 0 ? "#fff3e0" : "#e8f5e9",
                border: `1px solid ${importResult.fail_count > 0 ? "#ffcc80" : "#a5d6a7"}`,
                borderRadius: 8,
                padding: 20,
              }}
            >
              <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>导入结果</h3>
              <div style={{ fontSize: 14, marginBottom: 8 }}>
                <span>
                  批次号: <strong>{importResult.batch_id}</strong>
                </span>
              </div>
              <div style={{ fontSize: 14, marginBottom: 8 }}>
                总计 {importResult.total_count} 条，成功{" "}
                <span style={{ color: "#2e7d32", fontWeight: 600 }}>
                  {importResult.success_count}
                </span>{" "}
                条
                {importResult.fail_count > 0 && (
                  <>
                    ，失败{" "}
                    <span style={{ color: "#c62828", fontWeight: 600 }}>
                      {importResult.fail_count}
                    </span>{" "}
                    条
                  </>
                )}
              </div>
              {importResult.items?.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <h4 style={{ margin: "0 0 8px", fontSize: 14 }}>处理明细</h4>
                  {importResult.items.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        background: item.success ? "#f9fff9" : "#ffebee",
                        padding: "8px 12px",
                        borderRadius: 4,
                        marginBottom: 4,
                        fontSize: 13,
                        color: item.success ? "#2e7d32" : "#c62828",
                      }}
                    >
                      <strong>{item.form_number}</strong>:{" "}
                      {item.success ? `成功 v${item.version}` : `失败 - ${item.error_reason}`}
                      {item.audit_remark && (
                        <span style={{ color: "#888", marginLeft: 8 }}>
                          ({item.audit_remark})
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
