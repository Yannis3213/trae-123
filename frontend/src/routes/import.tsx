import { createEffect, createSignal, For, onMount } from "solid-js";
import AppLayout from "../components/AppLayout";
import { api } from "../api";
import type { ImportRecord, ImportResult, ImportDetail } from "../types";

export default function ImportPage() {
  const [source, setSource] = createSignal("演示数据批量导入");
  const [rawText, setRawText] = createSignal("");
  const [parsing, setParsing] = createSignal(false);
  const [parsedRecords, setParsedRecords] = createSignal<ImportRecord[]>([]);
  const [importing, setImporting] = createSignal(false);
  const [result, setResult] = createSignal<ImportResult | null>(null);
  const [toast, setToast] = createSignal<{ type: "success" | "error" | "info"; title: string; msg: string } | null>(null);

  onMount(() => {
    generateSample();
  });

  function showToast(type: "success" | "error" | "info", title: string, msg: string) {
    setToast({ type, title, msg });
    setTimeout(() => setToast(null), 3500);
  }

  function generateSample() {
    const records: ImportRecord[] = [
      {
        line_no: 1,
        complaint_no: `ZW-DEMO-${Date.now().toString().slice(-5)}-01`,
        title: "不动产权证领取预约系统无法预约",
        content: "本人在政务APP上预约不动产权证领取，连续三天均提示'号源已满'，但现场窗口取号可正常办理，系统号源与实际不一致。",
        business_line: "群众投诉",
        complainant_name: "黄先生",
        complainant_phone: "159****6623",
        complainant_address: "市中区经十路123号",
        source: source() || "政务服务网投诉渠道",
        department: "自然资源和规划局",
        days_limit: 7,
      },
      {
        line_no: 2,
        complaint_no: `ZW-DEMO-${Date.now().toString().slice(-5)}-02`,
        title: "个体工商户注册经营范围填写模板缺失",
        content: "网上办事大厅个体工商户注册页面，经营范围'自主选择'模块无法点击，手动输入又提示格式错误，反复提交失败。",
        business_line: "群众投诉",
        complainant_name: "何女士",
        complainant_phone: "135****2210",
        complainant_address: "槐荫区张庄路88号",
        source: source() || "政务服务网投诉渠道",
        department: "市场监督管理局",
        days_limit: 5,
      },
      {
        line_no: 3,
        complaint_no: "ZW-2026-0615-001",
        title: "不动产登记窗口问题（完全重复测试）",
        content: "用于测试系统的重复回填拦截能力，本单编号与系统已有ZW-2026-0615-001一致且内容相同，应当被拦截为重复。",
        business_line: "群众投诉",
        complainant_name: "陈女士",
        complainant_phone: "138****8821",
        complainant_address: "城东区阳光花园",
        source: source() || "12345市民热线转办",
        department: "自然资源和规划局",
        days_limit: 3,
      },
      {
        line_no: 4,
        complaint_no: "ZW-2026-0615-003",
        title: "社保转移接续（差异测试：标题已修改）",
        content: "与系统已有ZW-2026-0615-003相同编号，但标题改为'社保转移接续（差异测试）'，正文也略有差异。系统应检测为'差异'类型，提示人工判定。",
        business_line: "科室转办",
        complainant_name: "周女士",
        complainant_phone: "136****5578",
        complainant_address: "朝阳区幸福小区",
        source: source() || "来访现场登记",
        department: "人力资源和社会保障局",
        days_limit: 10,
      },
      {
        line_no: 5,
        complaint_no: "",
        title: "缺少投诉编号的错误行",
        content: "此行用于测试字段校验，投诉编号留空，系统应标记为失败。",
        business_line: "群众投诉",
        complainant_name: "测试数据",
        complainant_phone: "10086",
        complainant_address: "测试地址",
        source: source() || "演示数据",
        department: "测试部门",
        days_limit: 5,
      },
    ];

    setParsedRecords(records);
    setRawText(JSON.stringify(records, null, 2));
  }

  function parseText() {
    setParsing(true);
    try {
      const data = JSON.parse(rawText());
      if (!Array.isArray(data)) throw new Error("必须为数组格式");
      const records: ImportRecord[] = data.map((r: any, i: number) => ({
        line_no: r.line_no || i + 1,
        complaint_no: r.complaint_no || "",
        title: r.title || "",
        content: r.content || "",
        business_line: r.business_line || "群众投诉",
        complainant_name: r.complainant_name || "",
        complainant_phone: r.complainant_phone || "",
        complainant_address: r.complainant_address || "",
        source: r.source || source() || "API批量导入",
        department: r.department || "",
        days_limit: r.days_limit || 7,
      }));
      setParsedRecords(records);
      showToast("success", "解析成功", `共解析 ${records.length} 行数据`);
    } catch (e: any) {
      showToast("error", "解析失败", e.message);
    } finally {
      setParsing(false);
    }
  }

  async function handleImport() {
    if (parsedRecords().length === 0) {
      showToast("error", "无数据", "请先解析或生成演示数据");
      return;
    }
    setImporting(true);
    try {
      const r = await api.batchImport(parsedRecords());
      setResult(r);
      showToast("success", "导入完成", `成功${r.success_count} · 重复${r.duplicate_count} · 差异${r.diff_count} · 失败${r.failed_count}`);
    } catch (e: any) {
      showToast("error", "导入失败", e.message);
    } finally {
      setImporting(false);
    }
  }

  function detailClass(d: ImportDetail) {
    if (d.status === "成功") return { bg: "#dcfce7", fg: "#166534" };
    if (d.status === "重复") return { bg: "#ede9fe", fg: "#6d28d9" };
    if (d.status === "差异") return { bg: "#fef3c7", fg: "#92400e" };
    return { bg: "#fee2e2", fg: "#991b1b" };
  }

  return (
    <AppLayout>
      <div class="page">
        <div class="page-header">
          <div class="page-title-row">
            <h2 class="page-title">📥 批量导入 · 线下台账</h2>
            <div style="display: flex; gap: 8px;">
              <button class="btn-secondary" onClick={generateSample}>🎲 生成演示数据</button>
              <button class="btn-primary" onClick={handleImport} disabled={importing() || parsedRecords().length === 0}>
                {importing() ? "导入中..." : `🚀 确认导入（${parsedRecords().length}条）`}
              </button>
            </div>
          </div>
          <div class="page-breadcrumb">
            支持批量JSON数据导入，自动校验重复回填、差异比对、字段完整性，批次与来源全程留痕
          </div>
        </div>

        <div class="page-body">
          <div class="card mb-md">
            <div class="card-header">
              <h3 class="card-title">① 导入参数</h3>
            </div>
            <div class="card-body" style="padding: 18px 20px;">
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
                <div>
                  <label>数据来源</label>
                  <input
                    value={source()}
                    onInput={(e) => setSource(e.currentTarget.value)}
                    placeholder="如：12345市民热线 / 政务服务网 / 来访登记"
                  />
                </div>
                <div style="display: flex; align-items: flex-end; gap: 8px;">
                  <button class="btn-secondary" onClick={parseText} disabled={parsing()} style="flex: 1;">
                    {parsing() ? "解析中..." : "🔍 解析JSON文本"}
                  </button>
                  <button class="btn-secondary" onClick={generateSample}>🎲 示例</button>
                </div>
              </div>

              <div style="margin-top: 14px;">
                <label>导入数据（JSON数组格式）</label>
                <textarea
                  rows={8}
                  value={rawText()}
                  onInput={(e) => setRawText(e.currentTarget.value)}
                  style="font-family: monospace; font-size: 12px;"
                  placeholder="[{ complaint_no, title, content, business_line, complainant_name, complainant_phone, complainant_address, source, department, days_limit }]"
                />
              </div>
            </div>
          </div>

          {parsedRecords().length > 0 && (
            <div class="card mb-md">
              <div class="card-header">
                <h3 class="card-title">② 解析预览（{parsedRecords().length} 行）</h3>
              </div>
              <div class="card-body">
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th style="width: 60px;">行号</th>
                        <th style="width: 160px;">投诉编号</th>
                        <th>标题</th>
                        <th style="width: 90px;">业务线</th>
                        <th style="width: 100px;">投诉人</th>
                        <th style="width: 130px;">部门</th>
                        <th style="width: 70px;">时限</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={parsedRecords()}>
                        {(r, i) => (
                          <tr>
                            <td style="color: #64748b;">{r.line_no || i() + 1}</td>
                            <td style={{ color: r.complaint_no ? "#1e40af" : "#dc2626", fontWeight: 600, fontSize: 12 }}>
                              {r.complaint_no || "⚠️ 缺失"}
                            </td>
                            <td>
                              <div style={{ color: r.title ? "#1e293b" : "#dc2626" }}>
                                {r.title || "⚠️ 标题缺失"}
                              </div>
                              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {r.content || ""}
                              </div>
                            </td>
                            <td><span class={`line-tag ${r.business_line}`}>{r.business_line}</span></td>
                            <td>{r.complainant_name || "-"}</td>
                            <td>{r.department || "-"}</td>
                            <td>{r.days_limit}天</td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {result() && (
            <div class="import-result-card">
              <div class="import-summary">
                <div class="import-summary-item">
                  <div class="import-summary-num">{result()!.total_count}</div>
                  <div class="import-summary-label">总条数</div>
                </div>
                <div class="import-summary-item success">
                  <div class="import-summary-num">{result()!.success_count}</div>
                  <div class="import-summary-label">✅ 成功入库</div>
                </div>
                <div class="import-summary-item duplicate">
                  <div class="import-summary-num">{result()!.duplicate_count}</div>
                  <div class="import-summary-label">🔁 重复拦截</div>
                </div>
                <div class="import-summary-item diff">
                  <div class="import-summary-num">{result()!.diff_count}</div>
                  <div class="import-summary-label">🔀 差异待判定</div>
                </div>
                <div class="import-summary-item failed">
                  <div class="import-summary-num">{result()!.failed_count}</div>
                  <div class="import-summary-label">❌ 校验失败</div>
                </div>
              </div>

              <div class="import-detail-title">
                📦 批次号：<strong>{result()!.batch_no}</strong>
                <span style="margin-left: 14px; color: #64748b; font-weight: normal;">来源：{result()!.source}</span>
                <span style="margin-left: 14px; color: #64748b; font-weight: normal;">导入时间：{new Date().toLocaleString("zh-CN")}</span>
              </div>

              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th style="width: 60px;">行号</th>
                      <th style="width: 170px;">投诉编号</th>
                      <th style="width: 100px;">结果</th>
                      <th>原因/说明</th>
                      <th style="width: 100px;">重复/差异</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={result()!.details}>
                      {(d) => {
                        const c = detailClass(d);
                        return (
                          <tr>
                            <td>{d.line_no}</td>
                            <td style={{ fontWeight: 600, fontSize: 12, color: "#1e40af" }}>{d.complaint_no || "⚠️ 缺失"}</td>
                            <td>
                              <span style={{
                                display: "inline-block",
                                padding: "4px 10px",
                                borderRadius: 10,
                                fontSize: 12,
                                fontWeight: 600,
                                background: c.bg,
                                color: c.fg,
                              }}>
                                {d.status}
                              </span>
                            </td>
                            <td style={{ fontSize: 12, lineHeight: 1.6 }}>
                              {d.reason}
                              {d.has_diff && d.diff_description && (
                                <div style={{ marginTop: 4, padding: "6px 8px", background: "#fffbeb", borderRadius: 4, color: "#92400e" }}>
                                  🔀 {d.diff_description}
                                </div>
                              )}
                            </td>
                            <td>
                              {d.is_duplicate && <span class="dup-tag" style={{ margin: 0 }}>重复</span>}
                              {d.has_diff && <span class="overdue-tag" style={{ background: "#fef3c7", color: "#92400e", margin: "0 0 0 4px" }}>有差异</span>}
                              {!d.is_duplicate && !d.has_diff && <span style={{ color: "#94a3b8", fontSize: 12 }}>-</span>}
                            </td>
                          </tr>
                        );
                      }}
                    </For>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {toast() && (
          <div class="toast">
            <div class={`toast-icon ${toast()!.type}`}>{toast()!.type === "success" ? "✓" : toast()!.type === "error" ? "!" : "i"}</div>
            <div class="toast-content">
              <p class="toast-title">{toast()!.title}</p>
              <p class="toast-msg">{toast()!.msg}</p>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
