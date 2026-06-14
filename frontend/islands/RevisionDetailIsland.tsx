import { useState, useEffect } from "preact/hooks";
import {
  getRevisionDetail,
  dispatchRevision,
  submitFeedback,
  submitRevision,
  confirmRevision,
  returnRevision,
  supplementField,
  statusNames,
  statusColors,
  roleNames,
  actionNames,
  type KnowledgeRevision,
  type ProcessingRecord,
  type Attachment,
  type AuditLog,
} from "../utils/api.ts";

export default function RevisionDetailIsland(props: { id: string }) {
  const revisionId = parseInt(props.id);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState<KnowledgeRevision | null>(null);
  const [records, setRecords] = useState<ProcessingRecord[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [nextStatuses, setNextStatuses] = useState<string[]>([]);
  const [canOperate, setCanOperate] = useState(false);
  const [isHandler, setIsHandler] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("records");
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showSupplementModal, setShowSupplementModal] = useState(false);

  const [formData, setFormData] = useState({
    opinion: "",
    evidence: "",
    content: "",
    handler: "",
    field: "feedback",
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) setUser(JSON.parse(userStr));
    fetchDetail();
  }, []);

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const result = await getRevisionDetail(revisionId);
      if (result.code === 0 && result.data) {
        setRevision(result.data.revision);
        setRecords(result.data.records || []);
        setAttachments(result.data.attachments || []);
        setAuditLogs(result.data.auditLogs || []);
        setNextStatuses(result.data.nextStatuses || []);
        setCanOperate(result.data.canOperate || false);
        setIsHandler(result.data.isHandler || false);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (type: string, text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const resetForm = () => {
    setFormData({ opinion: "", evidence: "", content: "", handler: "", field: "feedback" });
  };

  const handleDispatch = async () => {
    if (!formData.handler) {
      showMessage("error", "请选择处理人");
      return;
    }
    setSubmitting(true);
    try {
      const result = await dispatchRevision(revisionId, {
        version: revision!.version,
        opinion: formData.opinion,
        handler: formData.handler,
      });
      if (result.code === 0) {
        showMessage("success", "派发成功");
        setShowDispatchModal(false);
        resetForm();
        fetchDetail();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "派发失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitFeedback = async () => {
    if (!formData.content && !formData.evidence) {
      showMessage("error", "请提供反馈内容或证据材料");
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitFeedback(revisionId, {
        version: revision!.version,
        opinion: formData.opinion,
        evidence: formData.evidence,
        content: formData.content,
      });
      if (result.code === 0) {
        showMessage("success", "反馈提交成功");
        setShowFeedbackModal(false);
        resetForm();
        fetchDetail();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRevision = async () => {
    if (!formData.content) {
      showMessage("error", "请提供修订内容");
      return;
    }
    if (!formData.evidence) {
      showMessage("error", "请提供证据材料");
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitRevision(revisionId, {
        version: revision!.version,
        opinion: formData.opinion,
        evidence: formData.evidence,
        content: formData.content,
      });
      if (result.code === 0) {
        showMessage("success", "修订提交成功");
        setShowRevisionModal(false);
        resetForm();
        fetchDetail();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const result = await confirmRevision(revisionId, {
        version: revision!.version,
        opinion: formData.opinion,
      });
      if (result.code === 0) {
        showMessage("success", "发布确认成功，已归档");
        setShowConfirmModal(false);
        resetForm();
        fetchDetail();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "确认失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async () => {
    if (!formData.opinion) {
      showMessage("error", "请填写退回原因");
      return;
    }
    if (!formData.evidence) {
      showMessage("error", "请提供证据材料");
      return;
    }
    setSubmitting(true);
    try {
      const result = await returnRevision(revisionId, {
        version: revision!.version,
        opinion: formData.opinion,
        evidence: formData.evidence,
      });
      if (result.code === 0) {
        showMessage("success", "退回成功");
        setShowReturnModal(false);
        resetForm();
        fetchDetail();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "退回失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSupplement = async () => {
    setSubmitting(true);
    try {
      const result = await supplementField(revisionId, {
        version: revision!.version,
        opinion: formData.opinion,
        evidence: formData.evidence,
        content: formData.content,
        field: formData.field,
      });
      if (result.code === 0) {
        showMessage("success", "补正成功");
        setShowSupplementModal(false);
        resetForm();
        fetchDetail();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "补正失败");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div class="card">加载中...</div>;
  }
  if (!revision) {
    return <div class="card">知识修订单不存在</div>;
  }

  const canDispatch = user?.role === "quality_supervisor" && revision.status === "pending_dispatch";
  const canFeedback = (user?.role === "customer_service") &&
    (revision.status === "feedback_pending" || revision.status === "returned") && isHandler;
  const canRevision = (user?.role === "quality_supervisor") &&
    (revision.status === "revision_pending" || revision.status === "returned") && isHandler;
  const canConfirm = user?.role === "service_manager" && revision.status === "confirm_pending";
  const canReturn =
    (user?.role === "quality_supervisor" && (revision.status === "feedback_pending" || revision.status === "revision_pending")) ||
    (user?.role === "service_manager" && revision.status === "confirm_pending");
  const canSupplement =
    revision.exception_reason && revision.exception_reason !== "" && canOperate;

  return (
    <div>
      {message && (
        <div class={`alert alert-${message.type}`} style="margin-bottom:16px;">
          {message.text}
        </div>
      )}

      <div class="card">
        <div class="card-header">
          <span class="card-title">
            {revision.revision_no} - {revision.title}
            <span class="status-tag" style="background:{statusColors[revision.status]};margin-left:8px;">
              {statusNames[revision.status]}
            </span>
            {revision.is_overdue && <span style="color:#f5222d;margin-left:8px;">⏰ 已逾期</span>}
          </span>
          <div class="flex gap-8">
            {canSupplement && (
              <button class="btn btn-sm btn-default" onClick={() => setShowSupplementModal(true)}>
                补正缺项
              </button>
            )}
            {canReturn && (
              <button class="btn btn-sm btn-danger" onClick={() => setShowReturnModal(true)}>
                退回
              </button>
            )}
            {canDispatch && (
              <button class="btn btn-sm btn-primary" onClick={() => setShowDispatchModal(true)}>
                派发
              </button>
            )}
            {canFeedback && (
              <button class="btn btn-sm btn-primary" onClick={() => setShowFeedbackModal(true)}>
                提交反馈
              </button>
            )}
            {canRevision && (
              <button class="btn btn-sm btn-primary" onClick={() => setShowRevisionModal(true)}>
                提交修订
              </button>
            )}
            {canConfirm && (
              <button class="btn btn-sm btn-primary" onClick={() => setShowConfirmModal(true)}>
                发布确认
              </button>
            )}
          </div>
        </div>

        {revision.last_operator && (
          <div class="alert alert-info mb-16">
            <strong>上一处理人：</strong>{revision.last_operator}
            {revision.last_opinion && <span> | 意见：{revision.last_opinion}</span>}
            {revision.last_operate_at && <span> | 时间：{revision.last_operate_at?.slice(0, 19)}</span>}
          </div>
        )}
        {revision.exception_reason && (
          <div class="alert alert-error mb-16">
            <strong>异常原因：</strong>{revision.exception_reason}
            {canSupplement && <span class="link" style="margin-left:8px;" onClick={() => setShowSupplementModal(true)}>去补正 →</span>}
          </div>
        )}

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
          <div class="detail-item"><span class="detail-label">单据号：</span><span class="detail-value">{revision.revision_no}</span></div>
          <div class="detail-item"><span class="detail-label">分类：</span><span class="detail-value">{revision.category || "-"}</span></div>
          <div class="detail-item"><span class="detail-label">优先级：</span><span class="detail-value">{revision.priority === "high" ? "高" : revision.priority === "low" ? "低" : "中"}</span></div>
          <div class="detail-item"><span class="detail-label">版本号：</span><span class="detail-value">v{revision.version}</span></div>
          <div class="detail-item"><span class="detail-label">来源：</span><span class="detail-value">{revision.source || "手动创建"}</span></div>
          <div class="detail-item"><span class="detail-label">导入批次：</span><span class="detail-value">{revision.batch_no || "-"}</span></div>
          <div class="detail-item"><span class="detail-label">当前处理人：</span><span class="detail-value">{revision.current_handler || "-"}</span></div>
          <div class="detail-item"><span class="detail-label">截止时间：</span><span class="detail-value">{revision.deadline?.slice(0, 16) || "-"}</span></div>
          <div class="detail-item" style="grid-column:1 / -1;">
            <span class="detail-label">问题描述：</span><span class="detail-value">{revision.description || "-"}</span>
          </div>
          <div class="detail-item" style="grid-column:1 / -1;">
            <span class="detail-label">创建时间：</span><span class="detail-value">{revision.created_at?.slice(0, 19)}</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="tab-bar">
          <div class={`tab-item ${activeTab === "records" ? "active" : ""}`} onClick={() => setActiveTab("records")}>处理记录</div>
          <div class={`tab-item ${activeTab === "feedback" ? "active" : ""}`} onClick={() => setActiveTab("feedback")}>知识库反馈</div>
          <div class={`tab-item ${activeTab === "revision" ? "active" : ""}`} onClick={() => setActiveTab("revision")}>内容修订</div>
          <div class={`tab-item ${activeTab === "attachments" ? "active" : ""}`} onClick={() => setActiveTab("attachments")}>附件 ({attachments.length})</div>
          <div class={`tab-item ${activeTab === "audit" ? "active" : ""}`} onClick={() => setActiveTab("audit")}>审计轨迹</div>
        </div>

        {activeTab === "records" && (
          <div class="timeline">
            {records.length === 0 ? (
              <p class="text-gray">暂无处理记录</p>
            ) : records.map((r) => (
              <div class="timeline-item" key={r.id}>
                <div class="timeline-title">{actionNames[r.action] || r.action}</div>
                <div class="timeline-time">
                  {r.created_at?.slice(0, 19)} | {r.operator} | 版本 v{r.version} | IP: {r.ip_address}
                </div>
                <div class="timeline-content">
                  {r.from_status && r.to_status && <div>状态：{statusNames[r.from_status]} → {statusNames[r.to_status]}</div>}
                  {r.opinion && <div>意见：{r.opinion}</div>}
                  {r.evidence && <div>证据：{r.evidence}</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === "feedback" && (
          <div>
            {!revision.feedback_content && !revision.feedback_evidence ? (
              <p class="text-gray">暂无知识库反馈，{canFeedback ? '可点击上方「提交反馈」按钮办理' : '等待反馈处理'}</p>
            ) : (
              <div>
                <div class="detail-item"><span class="detail-label">反馈人：</span><span class="detail-value">{revision.feedback_by}</span></div>
                <div class="detail-item"><span class="detail-label">反馈时间：</span><span class="detail-value">{revision.feedback_at?.slice(0, 19)}</span></div>
                <div class="detail-item"><span class="detail-label">反馈内容：</span><span class="detail-value">{revision.feedback_content}</span></div>
                <div class="detail-item"><span class="detail-label">证据：</span><span class="detail-value">{revision.feedback_evidence || "-"}</span></div>
              </div>
            )}
          </div>
        )}

        {activeTab === "revision" && (
          <div>
            {!revision.revision_content && !revision.revision_evidence ? (
              <p class="text-gray">暂无内容修订，{canRevision ? '可点击上方「提交修订」按钮办理' : '等待修订处理'}</p>
            ) : (
              <div>
                <div class="detail-item"><span class="detail-label">修订人：</span><span class="detail-value">{revision.revision_by}</span></div>
                <div class="detail-item"><span class="detail-label">修订时间：</span><span class="detail-value">{revision.revision_at?.slice(0, 19)}</span></div>
                <div class="detail-item"><span class="detail-label">修订内容：</span><span class="detail-value">{revision.revision_content}</span></div>
                <div class="detail-item"><span class="detail-label">证据：</span><span class="detail-value">{revision.revision_evidence || "-"}</span></div>
              </div>
            )}
          </div>
        )}

        {activeTab === "attachments" && (
          <div>
            {attachments.length === 0 ? (
              <p class="text-gray">暂无附件</p>
            ) : (
              <table>
                <thead>
                  <tr><th>文件名</th><th>类型</th><th>大小</th><th>上传人</th><th>上传时间</th></tr>
                </thead>
                <tbody>
                  {attachments.map((a) => (
                    <tr key={a.id}>
                      <td>{a.file_name}</td>
                      <td>{a.attach_type}</td>
                      <td>{Math.round(a.file_size / 1024)} KB</td>
                      <td>{a.uploaded_by}</td>
                      <td>{a.uploaded_at?.slice(0, 19)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === "audit" && (
          <div>
            {auditLogs.length === 0 ? (
              <p class="text-gray">暂无审计轨迹</p>
            ) : (
              <table>
                <thead>
                  <tr><th>类型</th><th>操作人</th><th>动作</th><th>详情</th><th>结果</th><th>时间</th></tr>
                </thead>
                <tbody>
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td>{l.audit_type}</td>
                      <td>{l.operator}</td>
                      <td>{l.action}</td>
                      <td style="max-width:300px;">{l.detail}</td>
                      <td>{l.success ? <span style="color:#52c41a;">成功</span> : <span style="color:#f5222d;">失败：{l.fail_reason}</span>}</td>
                      <td>{l.created_at?.slice(0, 19)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* 派发弹窗 */}
      {showDispatchModal && (
        <div class="modal-overlay" onClick={() => setShowDispatchModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header"><span class="modal-title">派发知识修订单</span><button class="close-btn" onClick={() => setShowDispatchModal(false)}>×</button></div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">派发给（用户名）*</label>
                <input type="text" class="form-input" placeholder="如 cs001、qs001" value={formData.handler}
                  onInput={(e) => setFormData({ ...formData, handler: (e.target as HTMLInputElement).value })} />
              </div>
              <div class="form-item">
                <label class="form-label">派发意见</label>
                <textarea class="form-textarea" value={formData.opinion}
                  onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })} placeholder="请输入派发意见" />
              </div>
              <div class="alert alert-info">当前版本 v{revision.version}，操作后版本号会自动递增。</div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowDispatchModal(false)}>取消</button>
              <button class="btn btn-primary" disabled={submitting} onClick={handleDispatch}>{submitting ? "提交中..." : "确认派发"}</button>
            </div>
          </div>
        </div>
      )}

      {/* 提交反馈弹窗 */}
      {showFeedbackModal && (
        <div class="modal-overlay" onClick={() => setShowFeedbackModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header"><span class="modal-title">{revision.status === "returned" ? "补正反馈" : "提交知识库反馈"}</span><button class="close-btn" onClick={() => setShowFeedbackModal(false)}>×</button></div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">反馈内容 *</label>
                <textarea class="form-textarea" value={formData.content}
                  onInput={(e) => setFormData({ ...formData, content: (e.target as HTMLTextAreaElement).value })} placeholder="请详细描述知识库反馈内容" />
              </div>
              <div class="form-item">
                <label class="form-label">证据材料 *</label>
                <input type="text" class="form-input" value={formData.evidence}
                  onInput={(e) => setFormData({ ...formData, evidence: (e.target as HTMLInputElement).value })} placeholder="请提供证据说明或附件链接" />
              </div>
              <div class="form-item">
                <label class="form-label">处理意见</label>
                <textarea class="form-textarea" value={formData.opinion}
                  onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })} />
              </div>
              <div class="alert alert-warning">该操作需要提供证据；当前版本 v{revision.version}。</div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowFeedbackModal(false)}>取消</button>
              <button class="btn btn-primary" disabled={submitting} onClick={handleSubmitFeedback}>{submitting ? "提交中..." : "确认提交"}</button>
            </div>
          </div>
        </div>
      )}

      {/* 提交修订弹窗 */}
      {showRevisionModal && (
        <div class="modal-overlay" onClick={() => setShowRevisionModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header"><span class="modal-title">{revision.status === "returned" ? "补正修订" : "提交内容修订"}</span><button class="close-btn" onClick={() => setShowRevisionModal(false)}>×</button></div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">修订内容 *</label>
                <textarea class="form-textarea" value={formData.content}
                  onInput={(e) => setFormData({ ...formData, content: (e.target as HTMLTextAreaElement).value })} placeholder="请详细描述内容修订结果" />
              </div>
              <div class="form-item">
                <label class="form-label">证据材料 *</label>
                <input type="text" class="form-input" value={formData.evidence}
                  onInput={(e) => setFormData({ ...formData, evidence: (e.target as HTMLInputElement).value })} placeholder="请提供修订依据或附件链接" />
              </div>
              <div class="form-item">
                <label class="form-label">处理意见</label>
                <textarea class="form-textarea" value={formData.opinion}
                  onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })} />
              </div>
              <div class="alert alert-warning">该操作需要提供证据；当前版本 v{revision.version}。</div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowRevisionModal(false)}>取消</button>
              <button class="btn btn-primary" disabled={submitting} onClick={handleSubmitRevision}>{submitting ? "提交中..." : "确认提交"}</button>
            </div>
          </div>
        </div>
      )}

      {/* 发布确认弹窗 */}
      {showConfirmModal && (
        <div class="modal-overlay" onClick={() => setShowConfirmModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header"><span class="modal-title">发布确认</span><button class="close-btn" onClick={() => setShowConfirmModal(false)}>×</button></div>
            <div class="modal-body">
              <div class="alert alert-warning">确认发布后，知识修订单将归档为「已关闭」状态。</div>
              <div class="form-item">
                <label class="form-label">确认意见</label>
                <textarea class="form-textarea" value={formData.opinion}
                  onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })} placeholder="可选" />
              </div>
              <div class="alert alert-info">当前版本 v{revision.version}。</div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowConfirmModal(false)}>取消</button>
              <button class="btn btn-primary" disabled={submitting} onClick={handleConfirm}>{submitting ? "提交中..." : "确认发布归档"}</button>
            </div>
          </div>
        </div>
      )}

      {/* 退回弹窗 */}
      {showReturnModal && (
        <div class="modal-overlay" onClick={() => setShowReturnModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header"><span class="modal-title">退回知识修订单</span><button class="close-btn" onClick={() => setShowReturnModal(false)}>×</button></div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">退回原因 *</label>
                <textarea class="form-textarea" value={formData.opinion}
                  onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })} placeholder="请详细说明退回原因" />
              </div>
              <div class="form-item">
                <label class="form-label">证据材料 *</label>
                <input type="text" class="form-input" value={formData.evidence}
                  onInput={(e) => setFormData({ ...formData, evidence: (e.target as HTMLInputElement).value })} placeholder="退回依据说明" />
              </div>
              <div class="alert alert-warning">退回需要提供证据；退回后状态变为「已退回」，需对应处理人补正。当前版本 v{revision.version}。</div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowReturnModal(false)}>取消</button>
              <button class="btn btn-danger" disabled={submitting} onClick={handleReturn}>{submitting ? "提交中..." : "确认退回"}</button>
            </div>
          </div>
        </div>
      )}

      {/* 补正缺项弹窗 */}
      {showSupplementModal && (
        <div class="modal-overlay" onClick={() => setShowSupplementModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header"><span class="modal-title">补正缺项</span><button class="close-btn" onClick={() => setShowSupplementModal(false)}>×</button></div>
            <div class="modal-body">
              <div class="alert alert-error">当前异常：{revision.exception_reason}</div>
              <div class="form-item">
                <label class="form-label">补正字段</label>
                <select class="form-select" value={formData.field}
                  onChange={(e) => setFormData({ ...formData, field: (e.target as HTMLSelectElement).value })}>
                  <option value="feedback">知识库反馈</option>
                  <option value="revision">内容修订</option>
                  <option value="evidence">证据材料</option>
                </select>
              </div>
              <div class="form-item">
                <label class="form-label">补正内容</label>
                <textarea class="form-textarea" value={formData.content}
                  onInput={(e) => setFormData({ ...formData, content: (e.target as HTMLTextAreaElement).value })} placeholder="请输入补正内容" />
              </div>
              <div class="form-item">
                <label class="form-label">证据材料</label>
                <input type="text" class="form-input" value={formData.evidence}
                  onInput={(e) => setFormData({ ...formData, evidence: (e.target as HTMLInputElement).value })} placeholder="补正证据说明" />
              </div>
              <div class="form-item">
                <label class="form-label">补正意见</label>
                <textarea class="form-textarea" value={formData.opinion}
                  onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })} />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowSupplementModal(false)}>取消</button>
              <button class="btn btn-primary" disabled={submitting} onClick={handleSupplement}>{submitting ? "提交中..." : "确认补正"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
