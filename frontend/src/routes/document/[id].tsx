import { For, createEffect, createSignal, onMount, Show } from "solid-js";
import { useNavigate, useParams } from "@solidjs/router";
import { get, getUser, post } from "@/lib/api";
import type { ActionOption, DocDetail, ProcessDocRequest } from "@/lib/types";
import { USER_VISIBLE_STATUSES, mapToUserStatus } from "@/lib/types";
import AppLayout from "@/components/AppLayout";
import { StatusTag } from "@/components/StatusTag";

export default function DocumentDetail() {
  const params = useParams();
  const navigate = useNavigate();
  const [user, setUser] = createSignal<any>(null);
  const [doc, setDoc] = createSignal<DocDetail | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [message, setMessage] = createSignal<{ type: string; text: string } | null>(null);

  const [showProcessModal, setShowProcessModal] = createSignal(false);
  const [processAction, setProcessAction] = createSignal("");
  const [processTargetDisplayStatus, setProcessTargetDisplayStatus] = createSignal("");
  const [processExceptionReason, setProcessExceptionReason] = createSignal("");
  const [processNextAction, setProcessNextAction] = createSignal("");
  const [processMissingDocs, setProcessMissingDocs] = createSignal("");
  const [processRemark, setProcessRemark] = createSignal("");

  const [showAttachmentModal, setShowAttachmentModal] = createSignal(false);
  const [attFileName, setAttFileName] = createSignal("");
  const [attEvidenceType, setAttEvidenceType] = createSignal("对公资料");

  const [showLedgerModal, setShowLedgerModal] = createSignal(false);
  const [ledgerBatchNo, setLedgerBatchNo] = createSignal("");
  const [ledgerSource, setLedgerSource] = createSignal("");
  const [ledgerContent, setLedgerContent] = createSignal("");
  const [ledgerDiff, setLedgerDiff] = createSignal("");

  onMount(() => {
    const u = getUser();
    if (!u) {
      navigate("/login");
      return;
    }
    setUser(u);
    loadDoc();
  });

  const loadDoc = async () => {
    const res = await get<DocDetail>(`/documents/${params.id}`);
    if (res.code === 0 && res.data) {
      setDoc(res.data);
    } else {
      setMessage({ type: "error", text: res.message || "加载失败" });
    }
  };

  const openProcess = (action: string) => {
    setProcessAction(action);
    setProcessTargetDisplayStatus(doc()?.display_status || "");
    setProcessExceptionReason(doc()?.exception_reason || "");
    setProcessNextAction(doc()?.next_action || "");
    setProcessMissingDocs(doc()?.missing_docs || "");
    setProcessRemark("");
    setShowProcessModal(true);
  };

  const openProcessWithAction = (action: ActionOption) => {
    setProcessAction(action.action);
    setProcessTargetDisplayStatus(action.target_display_status);
    setProcessExceptionReason(doc()?.exception_reason || "");
    setProcessNextAction(doc()?.next_action || "");
    setProcessMissingDocs(doc()?.missing_docs || "");
    setProcessRemark("");
    setShowProcessModal(true);
  };

  const submitProcess = async () => {
    if (!doc()) return;
    setLoading(true);
    try {
      const body: ProcessDocRequest = {
        doc_id: doc()!.id,
        action: processAction(),
        target_display_status: processTargetDisplayStatus() || null,
        target_status: null,
        exception_reason: processExceptionReason() || null,
        next_action: processNextAction() || null,
        missing_docs: processMissingDocs() || null,
        remark: processRemark() || null,
        evidence_ids: null,
        version: doc()!.version,
      };
      const res = await post<DocDetail>("/documents/process", body);
      if (res.code === 0) {
        setMessage({ type: "success", text: "操作成功" });
        setShowProcessModal(false);
        loadDoc();
      } else {
        setMessage({ type: "error", text: res.message || "操作失败" });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "网络错误" });
    } finally {
      setLoading(false);
    }
  };

  const submitAttachment = async () => {
    if (!doc()) return;
    setLoading(true);
    try {
      const res = await post<string>("/documents/attachments", {
        doc_id: doc()!.id,
        file_name: attFileName(),
        evidence_type: attEvidenceType(),
      });
      if (res.code === 0) {
        setMessage({ type: "success", text: "附件上传成功" });
        setShowAttachmentModal(false);
        setAttFileName("");
        loadDoc();
      } else {
        setMessage({ type: "error", text: res.message || "上传失败" });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "网络错误" });
    } finally {
      setLoading(false);
    }
  };

  const submitLedger = async () => {
    if (!doc()) return;
    setLoading(true);
    try {
      const res = await post<string>("/documents/ledgers", {
        doc_id: doc()!.id,
        batch_no: ledgerBatchNo(),
        source: ledgerSource(),
        content: ledgerContent(),
        diff_info: ledgerDiff() || null,
      });
      if (res.code === 0) {
        setMessage({ type: "success", text: "离线台账导入成功" });
        setShowLedgerModal(false);
        setLedgerBatchNo("");
        setLedgerSource("");
        setLedgerContent("");
        setLedgerDiff("");
        loadDoc();
      } else {
        setMessage({ type: "error", text: res.message || "导入失败" });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "网络错误" });
    } finally {
      setLoading(false);
    }
  };

  const isManager = () => user()?.role === "客户经理";
  const isOps = () => user()?.role === "运营主管";
  const isBranch = () => user()?.role === "支行行长";

  return (
    <AppLayout user={user()}>
      <div class="back-link" onClick={() => navigate("/workbench")}>
        ← 返回工作台
      </div>

      <Show when={message()}>
        <div class={message()?.type === "error" ? "error-message" : "success-message"}>
          {message()?.text}
        </div>
      </Show>

      <Show when={doc()}>
        <div class="panel">
          <div class="detail-header">
            <div>
              <div class="detail-title">
                {doc()!.doc_no} - {doc()!.customer_name}
              </div>
              <div class="detail-subtitle">
                创建人：{doc()!.creator_name} · 创建时间：
                {doc()!.created_at.slice(0, 16).replace("T", " ")} · 版本：v{doc()!.version}
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <StatusTag status={doc()!.status} overdue={doc()!.overdue_flag} />
              <For each={doc()!.allowed_actions.filter((a) => a.action !== '查看')}>
                {(action) => {
                  const btnClass =
                    action.action === '复核' || action.action === '补录' || action.action === '解除异常' ? 'btn-success' :
                    action.action === '标记异常' || action.action === '退回' ? 'btn-danger' :
                    action.action === '标记补录' ? 'btn-warning' :
                    'btn-primary';
                  return (
                    <button
                      class={`btn ${btnClass} btn-sm`}
                      onClick={() => openProcessWithAction(action)}
                    >
                      {action.label}
                      <Show when={action.need_evidence}>
                        <span style="font-size:10px;margin-left:4px;opacity:0.8">（需证据）</span>
                      </Show>
                    </button>
                  );
                }}
              </For>
            </div>
          </div>

          <Show when={doc()!.overdue_flag === 1}>
            <div class="alert-box">
              <div class="alert-title">⚠️ 年检已逾期</div>
              <div class="alert-content">该单据年检已超过截止日期，请尽快推进处理。</div>
            </div>
          </Show>

          <Show when={doc()!.exception_reason}>
            <div class="alert-box warning">
              <div class="alert-title">异常原因</div>
              <div class="alert-content">{doc()!.exception_reason}</div>
            </div>
          </Show>

          <div class="detail-grid">
            <div class="detail-item">
              <span class="detail-label">客户名称：</span>
              <span class="detail-value">{doc()!.customer_name}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">客户号：</span>
              <span class="detail-value">{doc()!.customer_no}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">资料类型：</span>
              <span class="detail-value">{doc()!.doc_type}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">年度：</span>
              <span class="detail-value">{doc()!.doc_year}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">当前状态：</span>
              <span class="detail-value">
                <StatusTag status={doc()!.status} />
              </span>
            </div>
            <div class="detail-item">
              <span class="detail-label">当前处理人：</span>
              <span class="detail-value">{doc()!.current_handler_name || "未分配"}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">处理角色：</span>
              <span class="detail-value">{doc()!.handler_role}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">截止日期：</span>
              <span class="detail-value">
                {doc()!.deadline ? doc()!.deadline!.slice(0, 10) : "-"}
              </span>
            </div>
            <div class="detail-item">
              <span class="detail-label">缺材料：</span>
              <span class="detail-value" style="color:var(--danger)">
                {doc()!.missing_docs || "无"}
              </span>
            </div>
            <div class="detail-item">
              <span class="detail-label">下一步动作：</span>
              <span class="detail-value">{doc()!.next_action || "未设置"}</span>
            </div>
            <div class="detail-item" style="grid-column: span 2">
              <span class="detail-label">备注：</span>
              <span class="detail-value">{doc()!.remark || "-"}</span>
            </div>
          </div>

          <div class="section">
            <div class="section-title">补录入口（附件 & 离线台账）</div>
            <div style="display:flex;gap:8px;margin-bottom:12px">
              <button class="btn btn-sm" onClick={() => setShowAttachmentModal(true)}>
                + 上传附件（证据）
              </button>
              <button class="btn btn-sm" onClick={() => setShowLedgerModal(true)}>
                + 导入离线台账
              </button>
            </div>

            <div class="attachment-list">
              <For each={doc()!.attachments}>
                {(att) => (
                  <div class="attachment-item">
                    <div class="attachment-info">
                      <div class="attachment-icon">
                        {att.file_type ? att.file_type.toUpperCase().slice(0, 3) : "FILE"}
                      </div>
                      <div>
                        <div class="attachment-name">{att.file_name}</div>
                        <div class="attachment-meta">
                          {att.evidence_type || "未分类"} · 上传人：{att.uploader_name || "-"} ·{" "}
                          {att.uploaded_at.slice(0, 16).replace("T", " ")}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </For>
              <Show when={doc()!.attachments.length === 0}>
                <div style="padding:20px;text-align:center;color:var(--gray-500);font-size:13px">
                  暂无附件
                </div>
              </Show>
            </div>
          </div>

          <div class="section">
            <div class="section-title">处理记录 / 审计日志</div>
            <div class="timeline">
              <For each={doc()!.audit_logs}>
                {(log) => (
                  <div class="timeline-item">
                    <div class="timeline-action">
                      {log.action}
                      <Show when={log.from_status && log.to_status}>
                        <span style="font-weight:400;color:var(--gray-500);font-size:12px">
                          {"  "}
                          ({mapToUserStatus(log.from_status)} → {mapToUserStatus(log.to_status)})
                        </span>
                      </Show>
                    </div>
                    <div class="timeline-meta">
                      {log.operator_name || "-"} · {log.created_at.slice(0, 16).replace("T", " ")}
                    </div>
                    <Show when={log.remark}>
                      <div class="timeline-remark">{log.remark}</div>
                    </Show>
                    <Show when={log.exception_reason}>
                      <div class="timeline-exception">异常原因：{log.exception_reason}</div>
                    </Show>
                  </div>
                )}
              </For>
              <Show when={doc()!.audit_logs.length === 0}>
                <div style="padding:20px;color:var(--gray-500);font-size:13px">暂无处理记录</div>
              </Show>
            </div>
          </div>
        </div>

        <Show when={showProcessModal()}>
          <div class="modal-backdrop" onClick={() => setShowProcessModal(false)}>
            <div class="modal" onClick={(e) => e.stopPropagation()}>
              <div class="modal-header">
                <div class="modal-title">{processAction()} - {doc()!.doc_no}</div>
                <button class="modal-close" onClick={() => setShowProcessModal(false)}>
                  ×
                </button>
              </div>

              <div class="form-group">
                <label>目标状态（三标签口径，内部流程由系统映射）</label>
                <select
                  value={processTargetDisplayStatus()}
                  onInput={(e) => setProcessTargetDisplayStatus(e.target.value)}
                >
                  <For each={USER_VISIBLE_STATUSES}>
                    {(s) => (
                      <option value={s}>{s}</option>
                    )}
                  </For>
                </select>
              </div>
              <div class="form-group">
                <label>异常原因</label>
                <textarea
                  rows={2}
                  value={processExceptionReason()}
                  onInput={(e) => setProcessExceptionReason(e.target.value)}
                  placeholder="如有异常请填写原因"
                />
              </div>
              <div class="form-group">
                <label>缺材料清单</label>
                <input
                  type="text"
                  value={processMissingDocs()}
                  onInput={(e) => setProcessMissingDocs(e.target.value)}
                  placeholder="如：营业执照,法人身份证,公章印模"
                />
              </div>
              <div class="form-group">
                <label>下一步动作</label>
                <input
                  type="text"
                  value={processNextAction()}
                  onInput={(e) => setProcessNextAction(e.target.value)}
                  placeholder="例如：客户经理补录后重新提交"
                />
              </div>
              <div class="form-group">
                <label>处理备注</label>
                <textarea
                  rows={2}
                  value={processRemark()}
                  onInput={(e) => setProcessRemark(e.target.value)}
                  placeholder="处理说明"
                />
              </div>
              <div style="font-size:12px;color:var(--danger)">
                ⚠️ 注意：后端会校验角色权限、状态流转顺序、版本冲突和必要证据。
              </div>

              <div class="modal-footer">
                <button class="btn" onClick={() => setShowProcessModal(false)}>
                  取消
                </button>
                <button
                  class="btn btn-primary"
                  onClick={submitProcess}
                  disabled={loading()}
                >
                  {loading() ? "处理中..." : "确认提交"}
                </button>
              </div>
            </div>
          </div>
        </Show>

        <Show when={showAttachmentModal()}>
          <div class="modal-backdrop" onClick={() => setShowAttachmentModal(false)}>
            <div class="modal" onClick={(e) => e.stopPropagation()}>
              <div class="modal-header">
                <div class="modal-title">上传附件 / 证据</div>
                <button class="modal-close" onClick={() => setShowAttachmentModal(false)}>
                  ×
                </button>
              </div>
              <div class="form-group">
                <label>文件名</label>
                <input
                  type="text"
                  value={attFileName()}
                  onInput={(e) => setAttFileName(e.target.value)}
                  placeholder="如：营业执照扫描件_2024.pdf"
                />
              </div>
              <div class="form-group">
                <label>证据类型</label>
                <select
                  value={attEvidenceType()}
                  onInput={(e) => setAttEvidenceType(e.target.value)}
                >
                  <option value="对公资料">对公资料</option>
                  <option value="年检提醒">年检提醒</option>
                  <option value="补正归档">补正归档</option>
                  <option value="其他">其他</option>
                </select>
              </div>
              <div class="modal-footer">
                <button class="btn" onClick={() => setShowAttachmentModal(false)}>
                  取消
                </button>
                <button class="btn btn-primary" onClick={submitAttachment} disabled={loading()}>
                  {loading() ? "处理中..." : "确认上传"}
                </button>
              </div>
            </div>
          </div>
        </Show>

        <Show when={showLedgerModal()}>
          <div class="modal-backdrop" onClick={() => setShowLedgerModal(false)}>
            <div class="modal" onClick={(e) => e.stopPropagation()}>
              <div class="modal-header">
                <div class="modal-title">导入离线台账</div>
                <button class="modal-close" onClick={() => setShowLedgerModal(false)}>
                  ×
                </button>
              </div>
              <div class="form-group">
                <label>批次号（不可重复回填）</label>
                <input
                  type="text"
                  value={ledgerBatchNo()}
                  onInput={(e) => setLedgerBatchNo(e.target.value)}
                  placeholder="如：BATCH20240615001"
                />
              </div>
              <div class="form-group">
                <label>来源</label>
                <input
                  type="text"
                  value={ledgerSource()}
                  onInput={(e) => setLedgerSource(e.target.value)}
                  placeholder="如：线下柜面导入、历史系统迁移"
                />
              </div>
              <div class="form-group">
                <label>台账内容</label>
                <textarea
                  rows={3}
                  value={ledgerContent()}
                  onInput={(e) => setLedgerContent(e.target.value)}
                  placeholder="离线台账内容说明"
                />
              </div>
              <div class="form-group">
                <label>差异信息（选填）</label>
                <textarea
                  rows={2}
                  value={ledgerDiff()}
                  onInput={(e) => setLedgerDiff(e.target.value)}
                  placeholder="线上线下差异说明（如有冲突会被拦截）"
                />
              </div>
              <div style="font-size:12px;color:var(--danger)">
                ⚠️ 重复回填、线上线下冲突、覆盖请求都会被后端拦截拒绝。
              </div>
              <div class="modal-footer">
                <button class="btn" onClick={() => setShowLedgerModal(false)}>
                  取消
                </button>
                <button class="btn btn-primary" onClick={submitLedger} disabled={loading()}>
                  {loading() ? "处理中..." : "确认导入"}
                </button>
              </div>
            </div>
          </div>
        </Show>
      </Show>
    </AppLayout>
  );
}
