import React, { useState } from "react";
import { api, BatchResult } from "../lib/api";

interface Props {
  userId: string;
}

const TEMPLATE_ROWS = [
  { form_number: "XS-2026-NEW01", clue_source: "群众举报", clue_content: "示例线索内容1", clue_type: "经济犯罪", involved_person: "示例人员", involved_location: "示例地点" },
  { form_number: "XS-2026-NEW02", clue_source: "110接警", clue_content: "示例线索内容2", clue_type: "盗窃", involved_person: "", involved_location: "" },
];

export default function BatchImport({ userId }: Props) {
  const [jsonInput, setJsonInput] = useState(JSON.stringify(TEMPLATE_ROWS, null, 2));
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BatchResult | null>(null);
  const [error, setError] = useState("");

  const handleImport = async () => {
    let items;
    try {
      items = JSON.parse(jsonInput);
      if (!Array.isArray(items)) throw new Error("输入必须是数组");
    } catch (e: any) {
      setError(`JSON 解析失败: ${e.message}`);
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await api.batchImport(items, userId);
      setResult(res);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 style={{ fontSize: 18, marginBottom: 16 }}>批量导入线索核查单</h2>

      <div
        style={{
          background: "#fff",
          borderRadius: 8,
          padding: 20,
          border: "1px solid #eee",
          marginBottom: 16,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>导入数据（JSON 数组格式）</span>
          <button
            onClick={handleImport}
            disabled={loading}
            style={{
              padding: "8px 24px",
              border: "none",
              borderRadius: 4,
              background: "#1a1a2e",
              color: "#fff",
              cursor: loading ? "not-allowed" : "pointer",
              fontSize: 13,
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? "导入中..." : "开始导入"}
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

      {error && (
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
          {error}
        </div>
      )}

      {result && (
        <div
          style={{
            background: result.fail_count > 0 ? "#fff3e0" : "#e8f5e9",
            border: `1px solid ${result.fail_count > 0 ? "#ffcc80" : "#a5d6a7"}`,
            borderRadius: 8,
            padding: 20,
          }}
        >
          <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>导入结果</h3>
          <div style={{ fontSize: 14, marginBottom: 8 }}>
            <span>批次号: <strong>{result.batch_id}</strong></span>
          </div>
          <div style={{ fontSize: 14, marginBottom: 8 }}>
            总计 {result.total_count} 条，成功{" "}
            <span style={{ color: "#2e7d32", fontWeight: 600 }}>
              {result.success_count}
            </span>{" "}
            条
            {result.fail_count > 0 && (
              <>
                ，失败{" "}
                <span style={{ color: "#c62828", fontWeight: 600 }}>
                  {result.fail_count}
                </span>{" "}
                条
              </>
            )}
          </div>
          {result.items?.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <h4 style={{ margin: "0 0 8px", fontSize: 14 }}>处理明细</h4>
              {result.items.map((item) => (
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
  );
}
