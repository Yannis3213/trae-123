import { createEffect, createSignal, For, onMount } from "solid-js";
import { useNavigate, useParams } from "@solidjs/router";
import AppLayout, { currentUser } from "../components/AppLayout";
import { api } from "../api";
import type {
  Complaint,
  Attachment,
  ProcessRecord,
  AuditRemark,
  ExceptionReason,
  ComplaintStatus,
  ExceptionType,
} from "../../types";

type TabKey = "evidence" | "process" | "audit" | "exception";

export default function ComplaintDetail() {
  const params = useParams();
  const nav = useNavigate();
  const id = () => Number(params.id);

  const [loading, setLoading] = createSignal(true);
  const [complaint, setComplaint] = createSignal<Complaint | null>(null);
  const [attachments, setAttachments] = createSignal<Attachment[]>([]);
  const [processRecords, setProcessRecords] = createSignal<ProcessRecord[]>([]);
  const [auditRemarks, setAuditRemarks] = createSignal<AuditRemark[]>([]);
  const [exceptionReasons, setExceptionReasons] = createSignal<ExceptionReason[]>([]);

  const [activeTab, setActiveTab] = createSignal<TabKey>("process");
  const [toast, setToast] = createSignal<{ type: "success" | "error" | "info"; title: string; msg: string } | null>(null);

  const [targetStatus, setTargetStatus] = createSignal<string>("");
  const [actionText, setActionText] = createSignal("");
  const [remarkText, setRemarkText] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);

  const availableStatuses: { status: ComplaintStatus; action: string; desc: string; roles: string[] }[] = [
    { status: "待确认", action: "退回待确认", desc: "返回窗口受理员核验补充", roles: ["window_clerk", "approval_clerk", "hall_leader"] },
    { status: "办理中", action: "受理并办理", desc: "窗口受理员确认材料完整", roles: ["window_clerk", "approval_clerk"] },
    { status: "已转办", action: "转至承办科室", desc: "审批科员指派部门办理", roles: ["approval_clerk", "hall_leader"] },
    { status: "已回复", action: "提交回复意见", desc: "承办部门反馈办理结果", roles: ["approval_clerk", "hall_leader"] },
    { status: "异常", action: "标记异常", desc: "发现缺证据/逾期/冲突等", roles: ["window_clerk", "approval_clerk", "hall_leader"] },
    { status: "已复查", action: "复查通过", desc: "大厅负责人复核整改结果", roles: ["hall_leader"] },
    { status: "已销项", action: "审核收口销项", desc: "办理闭环归档", roles: ["hall_leader"] },
  ];

  const flowSteps = [
    { key: "待确认", label: "待确认", role: "窗口受理员" },
    { key: "办理中", label: "受理办理", role: "窗口受理员" },
    { key: "已转办", label: "科室转办", role: "审批科员" },
    { key: "已回复", label: "回复销项", role: "审批科员" },
    { key: "异常", label: "异常登记", role: "审批科员" },
    { key: "已复查", label: "复查通过", role: "大厅负责人" },
    { key: "已销项", label: "收口销项", role: "大厅负责人" },
  ];

  onMount(loadDetail);

  async function loadDetail() {
    setLoading(true);
    try {
      const d = await api.getComplaintDetail(id());
      setComplaint(d.complaint);
      setAttachments(d.attachments);
      setProcessRecords(d.process_records);
      setAuditRemarks(d.audit_remarks);
      setExceptionReasons(d.exception_reasons);
    } catch (e: any) {
      showToast("error", "加载失败", e.message);
    } finally {
      setLoading(false);
    }
  }

  function showToast(type: "success" | "error" | "info", title: string, msg: string) {
    setToast({ type, title, msg });
    setTimeout(() => setToast(null), 3500);
  }

  function formatDate(s: string, withTime = true) {
    if (!s) return "-";
    const d = new Date(s);
    if (isNaN(d.getTime())) return String(s);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    if (!withTime) return `${y}-${m}-${day}`;
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${y}-${m}-${day} ${hh}:${mm}`;
  }

  function formatFileSize(n: number) {
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
  }

  function statusClass(s: ComplaintStatus) {
    return `status-badge status-${s}`;
  }

  function exceptionTypeColor(t: ExceptionType) {
    switch (t) {
      case "缺证据": return { bg: "#fef3c7", fg: "#92400e" };
      case "逾期": return { bg: "#fee2e2", fg: "#991b1b" };
      case "退回补正": return { bg: "#fef9c3", fg: "#854d0e" };
      case "状态冲突": return { bg: "#ede9fe", fg: "#6d28d9" };
    }
  }

  function flowStepClass(status: string) {
    const cur = complaint()?.status;
    if (cur === status) return "flow-step active";
    const order = ["待确认", "办理中", "已转办", "已回复", "已销项"];
    const curIdx = order.indexOf(cur || "");
    const stIdx = order.indexOf(status);
    if (stIdx >= 0 && curIdx >= 0 && stIdx < curIdx) return "flow-step done";
    return "flow-step";
  }

  async function handleSubmit() {
    if (!targetStatus()) {
      showToast("error", "参数不完整", "请选择目标状态");
      return;
    }
    const user = currentUser();
    if (!user) {
      showToast("error", "未登录", "请重新登录");
      return;
    }
    setSubmitting(true);
    try {
      await api.updateComplaintStatus(id(), {
        target_status: targetStatus(),
        action: actionText() || undefined,
        remark: remarkText() || undefined,
        operator: user.real_name,
        operator_role: user.role,
      });
      showToast("success", "状态流转成功", `投诉单已流转至「${targetStatus()}」`);
      setTargetStatus("");
      setActionText("");
      setRemarkText("");
      await loadDetail();
    } catch (e: any) {
      showToast("error", "操作失败", e.message);
    } finally {
      setSubmitting(false);
    }
  }

  function auditStatusClass(s: ComplaintStatus) {
    if (s === "异常") return "exception";
    if (s === "已复查") return "rechecked";
    if (s === "待确认") return "pending";
    if (s === "已销项") return "closed";
    return "";
  }

  function fileIconClass(f: Attachment) {
    if (f.file_type?.startsWith("image")) return "att-icon img";
    if (f.file_type?.includes("pdf")) return "att-icon pdf";
    return "att-icon";
  }

  const tabCounts = {
    evidence: attachments().length,
    process: processRecords().length,
    audit: auditRemarks().length,
    exception: exceptionReasons().length,
  };

  return (
    <AppLayout>
      <div class="page">
        <div class="page-header">
          <button class="back-link" onClick={() => nav("/complaints")}>← 返回投诉单列表</button>
          <div class="page-title-row">
            <h2 class="page-title" style="margin-top: 6px;">
              {complaint()?.complaint_no || "投诉单详情"}
              {complaint() && (
                <span style="margin-left: 12px; vertical-align: middle;" class={statusClass(complaint()!.status)}>
                  {complaint()!.status}
                </span>
              )}
              {complaint()?.is_overdue && <span class="overdue-tag">逾期办理</span>}
              {complaint()?.is_duplicate && <span class="dup-tag">重复投诉</span>}
            </h2>
            <div style="display: flex; gap: 8px;">
              <button class="btn-secondary" onClick={loadDetail}>🔄 刷新</button>
              <button class="btn-primary" onClick={() => nav("/import")}>📥 批量导入</button>
            </div>
          </div>
          <div class="page-breadcrumb">
            业务线：<span class={`line-tag ${complaint()?.business_line || ""}`} style="margin-right: 8px;">{complaint()?.business_line}</span>
            承办部门：<strong style="font-weight: 500; margin: 0 6px;">{complaint()?.department}</strong>
            · 来源：{complaint()?.source}
            {complaint()?.batch_no && ` · 批次：${complaint()?.batch_no}`}
          </div>
        </div>

        <div class="page-body">
          {loading() && <div class="empty-state">加载中...</div>}

          {!loading() && complaint() && (
            <>
              <div class="detail-grid">
                <div>
                  <div class="detail-section card">
                    <div class="card-header">
                      <h3 class="card-title">📝 投诉内容</h3>
                    </div>
                    <div class="card-body" style="padding: 18px 20px;">
                      <h4 style="margin: 0 0 12px; font-size: 15px; color: #1e293b; font-weight: 600;">{complaint()!.title}</h4>
                      <div class="content-block">{complaint()!.content}</div>

                      {complaint()!.reply_content && (
                        <>
                          <div style="margin-top: 16px; font-size: 13px; font-weight: 600; color: #166534; margin-bottom: 6px;">📨 回复意见</div>
                          <div class="content-block" style="background: #f0fdf4; border: 1px solid #bbf7d0;">
                            {complaint()!.reply_content}
                          </div>
                        </>
                      )}

                      {complaint()!.diff_info && (
                        <>
                          <div style="margin-top: 16px; font-size: 13px; font-weight: 600; color: #7c3aed; margin-bottom: 6px;">🔀 差异信息（重复回填拦截）</div>
                          <div class="content-block" style="background: #faf5ff; border: 1px solid #ddd6fe;">
                            {complaint()!.diff_info}
                            {complaint()!.parent_complaint_no && (
                              <div style="margin-top: 8px; font-size: 12px; color: #6d28d9;">
                                关联主投诉单：<button class="link-btn" onClick={() => nav("/complaints/search")}>{complaint()!.parent_complaint_no}</button>
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div class="detail-section card">
                    <div class="card-body" style="padding: 18px 20px;">
                      <div class="info-grid">
                        <div class="info-item">
                          <span class="info-label">投诉人</span>
                          <span class="info-value">{complaint()!.complainant_name}</span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">联系电话</span>
                          <span class="info-value">{complaint()!.complainant_phone || "-"}</span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">联系地址</span>
                          <span class="info-value">{complaint()!.complainant_address || "-"}</span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">承办部门</span>
                          <span class="info-value">{complaint()!.department}</span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">承办人</span>
                          <span class="info-value">{complaint()!.assignee || "未指派"}</span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">当前办理人</span>
                          <span class="info-value" style="font-weight: 600; color: #1e40af;">
                            {complaint()!.current_handler || "待分配"}
                          </span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">办理时限</span>
                          <span class="info-value">
                            {formatDate(complaint()!.deadline)}
                            {complaint()!.is_overdue && <span class="text-danger" style="font-weight: 600; margin-left: 8px;">⚠️ 已逾期</span>}
                          </span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">导入来源</span>
                          <span class="info-value">{complaint()!.source}</span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">创建时间</span>
                          <span class="info-value">{formatDate(complaint()!.created_at)}</span>
                        </div>
                        <div class="info-item">
                          <span class="info-label">最近更新</span>
                          <span class="info-value">{formatDate(complaint()!.updated_at)}</span>
                        </div>
                        {complaint()!.remark && (
                          <div class="info-item full">
                            <span class="info-label">备注</span>
                            <span class="info-value">{complaint()!.remark}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div class="detail-section card">
                    <div class="detail-tabs" style="padding: 0 20px;">
                      <button class={`detail-tab ${activeTab() === "process" ? "active" : ""}`} onClick={() => setActiveTab("process")}>
                        🔄 处理记录 <span class="tab-count">{tabCounts.process}</span>
                      </button>
                      <button class={`detail-tab ${activeTab() === "evidence" ? "active" : ""}`} onClick={() => setActiveTab("evidence")}>
                        📎 证据附件 <span class="tab-count">{tabCounts.evidence}</span>
                      </button>
                      <button class={`detail-tab ${activeTab() === "audit" ? "active" : ""}`} onClick={() => setActiveTab("audit")}>
                        📑 审计备注 <span class="tab-count">{tabCounts.audit}</span>
                      </button>
                      <button class={`detail-tab ${activeTab() === "exception" ? "active" : ""}`} onClick={() => setActiveTab("exception")}>
                        ⚠️ 异常原因 <span class="tab-count" style={tabCounts.exception > 0 ? { background: "#fee2e2", color: "#dc2626" } : {}}>{tabCounts.exception}</span>
                      </button>
                    </div>

                    <div class="card-body" style="padding: 18px 20px;">
                      {activeTab() === "evidence" && (
                        <div class="attachment-list">
                          <For each={attachments()} fallback={<div class="empty-state">暂无证据附件（异常场景下此处即为"缺证据"）</div>}>
                            {(a) => (
                              <div class="attachment-item">
                                <div class={fileIconClass(a)}>{a.file_type?.startsWith("image") ? "🖼️" : a.file_type?.includes("pdf") ? "📕" : "📄"}</div>
                                <div class="att-meta">
                                  <div class="att-name">{a.file_name}</div>
                                  <div class="att-info">
                                    {formatFileSize(a.file_size)} · 上传人：{a.uploaded_by} · {formatDate(a.created_at)}
                                  </div>
                                </div>
                                <button class="btn-secondary">预览</button>
                              </div>
                            )}
                          </For>
                        </div>
                      )}

                      {activeTab() === "process" && (
                        <div class="timeline">
                          <For each={processRecords()} fallback={<div class="empty-state">暂无处理记录</div>}>
                            {(r) => (
                              <div class={`timeline-item ${auditStatusClass(r.to_status)}`}>
                                <div class="timeline-dot"></div>
                                <div class="timeline-header">
                                  <span class="timeline-action">
                                    {r.action}
                                    {r.from_status && r.from_status !== r.to_status && (
                                      <span style="font-weight: normal; font-size: 12px; color: #64748b; margin: 0 6px;">
                                        [{r.from_status} → <span class={`status-badge status-${r.to_status}`} style="padding: 1px 8px; font-size: 11px;">{r.to_status}</span>]
                                      </span>
                                    )}
                                  </span>
                                  <span class="timeline-time">{formatDate(r.created_at)}</span>
                                </div>
                                <div class="timeline-meta">
                                  <span class={`line-tag ${r.business_line}`}>{r.business_line}</span>
                                  <span style="margin: 0 8px;">操作人：<strong>{r.operator}</strong>（{r.operator_role === "window_clerk" ? "窗口受理员" : r.operator_role === "approval_clerk" ? "审批科员" : "大厅负责人"}）</span>
                                </div>
                                {r.remark && <div class="timeline-content">{r.remark}</div>}
                              </div>
                            )}
                          </For>
                        </div>
                      )}

                      {activeTab() === "audit" && (
                        <div>
                          <For each={auditRemarks()} fallback={<div class="empty-state">暂无审计备注</div>}>
                            {(a) => (
                              <div class={`audit-card ${a.is_key_track ? "key-track" : ""}`}>
                                <div class="audit-card-header">
                                  <span class={statusClass(a.audit_status)} style="font-size: 11px; padding: 2px 8px;">{a.audit_status}</span>
                                  {a.is_key_track && <span class="key-track-tag">🔴 重点督办</span>}
                                  <span style="font-size: 12px; color: #64748b; margin-left: auto;">{a.auditor}（{a.auditor_role}）</span>
                                  <span style="font-size: 11px; color: #94a3b8;">{formatDate(a.created_at)}</span>
                                </div>
                                <div style="font-size: 13px; line-height: 1.7; color: #1e293b; white-space: pre-wrap;">
                                  {a.audit_content}
                                </div>
                              </div>
                            )}
                          </For>
                        </div>
                      )}

                      {activeTab() === "exception" && (
                        <div>
                          <For each={exceptionReasons()} fallback={<div class="empty-state">暂无异常登记（状态正常）</div>}>
                            {(e) => {
                              const colors = exceptionTypeColor(e.exception_type);
                              return (
                                <div class={`exception-card ${e.is_resolved ? "resolved" : ""}`}>
                                  <div class="exception-card-header">
                                    <span class="exception-type" style="background: colors.bg; color: colors.fg; padding: 4px 10px; border-radius: 6px;">
                                      ⚠️ {e.exception_type}
                                    </span>
                                    <span class={`exception-status ${e.is_resolved ? "已解决" : "未解决"}`}>
                                      {e.is_resolved ? "✅ 已解决" : "🔴 待处理"}
                                    </span>
                                  </div>
                                  <div class="exception-desc">{e.description}</div>
                                  <div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px;">
                                    发现人：{e.detected_by} · {formatDate(e.created_at)}
                                  </div>
                                  {e.is_resolved && e.resolution_note && (
                                    <div class="exception-res">
                                      <div style="font-weight: 600; margin-bottom: 4px;">✅ 整改说明（{e.resolved_by} · {e.resolved_at && formatDate(e.resolved_at)}）</div>
                                      {e.resolution_note}
                                    </div>
                                  )}
                                </div>
                              );
                            }}
                          </For>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <aside class="side-panel">
                  <div class="status-panel">
                    <h3 class="status-flow-title">🔀 状态流转 · 主链路</h3>
                    <div class="flow-steps">
                      <For each={flowSteps}>
                        {(step) => (
                          <div class={flowStepClass(step.key)}>
                            <span class="flow-step-index">{flowSteps.indexOf(step) + 1}</span>
                            <span>{step.label}</span>
                            <span class="flow-step-role">{step.role}</span>
                          </div>
                        )}
                      </For>
                    </div>
                    <div style="margin-top: 14px; padding: 10px 12px; background: #f0f9ff; border-radius: 8px; font-size: 11px; line-height: 1.7; color: #0369a1;">
                      💡 角色链路：<br />
                      <strong>窗口受理员</strong> → 补齐材料 · 确认受理<br />
                      <strong>审批科员</strong> → 办理 · 转办 · 回复<br />
                      <strong>大厅负责人</strong> → 复查 · 收口销项
                    </div>
                  </div>

                  <div class="action-form">
                    <h3 class="action-form-title">🎯 推进办理</h3>

                    <div class="form-group">
                      <label>目标状态</label>
                      <select value={targetStatus()} onChange={(e) => setTargetStatus(e.currentTarget.value)}>
                        <option value="">-- 选择要流转到的状态 --</option>
                        <For each={availableStatuses}>
                          {(opt) => {
                            const user = currentUser();
                            const allowed = !user || opt.roles.includes(user.role);
                            return (
                              <option value={opt.status} disabled={!allowed}>
                                {opt.action}（{allowed ? "有权限" : "需" + opt.roles.map(r => r === "window_clerk" ? "窗口" : r === "approval_clerk" ? "审批" : "负责人").join("/") + "角色"}）
                              </option>
                            );
                          }}
                        </For>
                      </select>
                    </div>

                    <div class="form-group">
                      <label>操作动作（可选）</label>
                      <input
                        placeholder="如：窗口核验材料、科室转办、复查通过等"
                        value={actionText()}
                        onInput={(e) => setActionText(e.currentTarget.value)}
                      />
                    </div>

                    <div class="form-group">
                      <label>备注/说明</label>
                      <textarea
                        rows={3}
                        placeholder="记录本次操作的原因、证据或后续要求"
                        value={remarkText()}
                        onInput={(e) => setRemarkText(e.currentTarget.value)}
                      />
                    </div>

                    <div class="form-actions">
                      <button class="btn-secondary" onClick={() => { setTargetStatus(""); setActionText(""); setRemarkText(""); }}>
                        清空
                      </button>
                      <button class="btn-primary" onClick={handleSubmit} disabled={submitting() || !targetStatus()}>
                        {submitting() ? "提交中..." : "✅ 确认流转"}
                      </button>
                    </div>

                    <div style="margin-top: 14px; padding-top: 14px; border-top: 1px solid #e4e8ef;">
                      <div style="font-size: 11px; color: #94a3b8;">当前登录角色</div>
                      <div style="font-size: 13px; font-weight: 600; margin-top: 2px;">
                        {currentUser()?.real_name || "未登录"} · {currentUser()?.role_name || ""}
                      </div>
                    </div>
                  </div>
                </aside>
              </div>
            </>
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
