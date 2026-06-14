import { useState, useEffect } from "preact/hooks";
import AppLayout from "../../components/AppLayout.tsx";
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
  actionNames,
  ProcessingRecord,
  Attachment,
  AuditLog,
  KnowledgeRevision,
} from "../../utils/api.ts";

export default function RevisionDetailPage() {
  const [revision, setRevision] = useState<KnowledgeRevision | null>(null);
  const [records, setRecords] = useState<ProcessingRecord[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [nextStatuses, setNextStatuses] = useState<string[]>([]);
  const [canOperate, setCanOperate] = useState(false);
  const [isHandler, setIsHandler] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("records");
  const [user, setUser] = useState<any>(null);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showSupplementModal, setShowSupplementModal] = useState(false);
  const [supplementFieldName, setSupplementFieldName] = useState("");

  const [formData, setFormData] = useState({
    opinion: "",
    evidence: "",
    content: "",
    handler: "",
  });

  const [revisionId, setRevisionId] = useState<number | null>(null);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      setUser(JSON.parse(userStr));
    }

    const pathParts = window.location.pathname.split("/");
    const id = parseInt(pathParts[pathParts.length - 1]);
    if (!isNaN(id)) {
      setRevisionId(id);
      fetchDetail(id);
    }
  }, []);

  const fetchDetail = async (id: number) => {
    setLoading(true);
    try {
      const result = await getRevisionDetail(id);
      if (result.code === 0 && result.data) {
        setRevision(result.data.revision);
        setRecords(result.data.records);
        setAttachments(result.data.attachments);
        setAuditLogs(result.data.auditLogs);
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

  const handleDispatch = async (e: Event) => {
    e.preventDefault();
    if (!revision) return;
    if (!formData.handler) {
      showMessage("error", "请指定处理人");
      return;
    }

    try {
      const result = await dispatchRevision(revision.id, {
        version: revision.version,
        opinion: formData.opinion,
        handler: formData.handler,
      });
      if (result.code === 0) {
        showMessage("success", "派发成功");
        setShowDispatchModal(false);
        setFormData({ opinion: "", evidence: "", content: "", handler: "" });
        fetchDetail(revision.id);
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "操作失败");
    }
  };

  const handleSubmitFeedback = async (e: Event) => {
    e.preventDefault();
    if (!revision) return;

    try {
      const result = await submitFeedback(revision.id, {
        version: revision.version,
        opinion: formData.opinion,
        evidence: formData.evidence,
        content: formData.content,
      });
      if (result.code === 0) {
        showMessage("success", "提交成功");
        setShowFeedbackModal(false);
        setFormData({ opinion: "", evidence: "", content: "", handler: "" });
        fetchDetail(revision.id);
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "操作失败");
    }
  };

  const handleSubmitRevision = async (e: Event) => {
    e.preventDefault();
    if (!revision) return;

    try {
      const result = await submitRevision(revision.id, {
        version: revision.version,
        opinion: formData.opinion,
        evidence: formData.evidence,
        content: formData.content,
      });
      if (result.code === 0) {
        showMessage("success", "提交成功");
        setShowRevisionModal(false);
        setFormData({ opinion: "", evidence: "", content: "", handler: "" });
        fetchDetail(revision.id);
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "操作失败");
    }
  };

  const handleConfirm = async (e: Event) => {
    e.preventDefault();
    if (!revision) return;

    try {
      const result = await confirmRevision(revision.id, {
        version: revision.version,
        opinion: formData.opinion,
      });
      if (result.code === 0) {
        showMessage("success", "发布确认成功");
        setShowConfirmModal(false);
        setFormData({ opinion: "", evidence: "", content: "", handler: "" });
        fetchDetail(revision.id);
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "操作失败");
    }
  };

  const handleReturn = async (e: Event) => {
    e.preventDefault();
    if (!revision) return;
    if (!formData.opinion) {
      showMessage("error", "请填写退回原因");
      return;
    }

    try {
      const result = await returnRevision(revision.id, {
        version: revision.version,
        opinion: formData.opinion,
        evidence: formData.evidence,
      });
      if (result.code === 0) {
        showMessage("success", "退回成功");
        setShowReturnModal(false);
        setFormData({ opinion: "", evidence: "", content: "", handler: "" });
        fetchDetail(revision.id);
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "操作失败");
    }
  };

  const handleSupplement = async (e: Event) => {
    e.preventDefault();
    if (!revision) return;

    try {
      const result = await supplementField(revision.id, {
        version: revision.version,
        opinion: formData.opinion,
        evidence: formData.evidence,
        content: formData.content,
        field: supplementFieldName,
      });
      if (result.code === 0) {
        showMessage("success", "补正成功");
        setShowSupplementModal(false);
        setFormData({ opinion: "", evidence: "", content: "", handler: "" });
        fetchDetail(revision.id);
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "操作失败");
    }
  };

  const openSupplementModal = (field: string) => {
    setSupplementFieldName(field);
    setShowSupplementModal(true);
  };

  const getAvailableActions = () => {
    if (!revision || !user) return [];
    const actions: { key: string; label: string; type: string }[] = [];

    const status = revision.status;
    const role = user.role;

    if (role === "quality_supervisor") {
      if (status === "pending_dispatch") {
        actions.push({ key: "dispatch", label: "派发至知识库反馈", type: "primary" });
      }
      if (status === "feedback_done") {
        actions.push({ key: "dispatch_revision", label: "派发至内容修订", type: "primary" });
      }
      if (status === "revision_done") {
        actions.push({ key: "dispatch_confirm", label: "提交发布确认", type: "primary" });
      }
      if (status === "revision_pending") {
        actions.push({ key: "submit_revision", label: "提交内容修订", type: "primary" });
      }
      if (status === "feedback_pending" || status === "revision_pending" || status === "confirm_pending") {
        actions.push({ key: "return", label: "退回补正", type: "danger" });
      }
      if (status === "returned") {
        actions.push({ key: "resubmit_revision", label: "补正后重新提交修订", type: "primary" });
      }
    }

    if (role === "customer_service") {
      if (status === "feedback_pending") {
        actions.push({ key: "submit_feedback", label: "提交知识库反馈", type: "primary" });
      }
      if (status === "returned") {
        actions.push({ key: "resubmit_feedback", label: "补正后重新提交反馈", type: "primary" });
      }
    }

    if (role === "service_manager") {
      if (status === "confirm_pending") {
        actions.push({ key: "confirm", label: "发布确认", type: "primary" });
      }
      if (status === "confirm_pending") {
        actions.push({ key: "return", label: "退回补正", type: "danger" });
      }
      if (status === "closed") {
        actions.push({ key: "reopen", label: "重新打开", type: "default" });
      }
    }

    return actions;
  };

  const handleActionClick = (key: string) => {
    setFormData({ opinion: "", evidence: "", content: "", handler: "" });
    switch (key) {
      case "dispatch":
      case "dispatch_revision":
      case "dispatch_confirm":
        setShowDispatchModal(true);
        break;
      case "submit_feedback":
      case "resubmit_feedback":
        setShowFeedbackModal(true);
        break;
      case "submit_revision":
      case "resubmit_revision":
        setShowRevisionModal(true);
        break;
      case "confirm":
        setShowConfirmModal(true);
        break;
      case "return":
        setShowReturnModal(true);
        break;
    }
  };

  if (loading) {
    return (
      <AppLayout activeMenu="revisions">
        <div class="card">
          <p>加载中...</p>
        </div>
      </AppLayout>
    );
  }

  if (!revision) {
    return (
      <AppLayout activeMenu="revisions">
        <div class="card">
          <p>单据不存在</p>
          <a href="/revisions" class="link">返回列表</a>
        </div>
      </AppLayout>
    );
  }

  const actions = getAvailableActions();

  return (
    <AppLayout activeMenu="revisions">
      {message && (
        <div class={`alert alert-${message.type}`} style="margin-bottom: 16px;">
          {message.text}
        </div>
      )}

      <div class="card">
        <div class="card-header">
          <div style="display: flex; align-items: center; gap: 12px;">
            <a href="/revisions" class="link">← 返回列表</a>
            <div class="card-title" style="margin-bottom: 0;">
              {revision.title}
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span
              class="status-tag"
              style={`background: ${statusColors[revision.status] || "#999"}`}
            >
              {statusNames[revision.status] || revision.status}
            </span>
            {revision.is_overdue && <span class="badge">逾期</span>}
          </div>
        </div>

        <div class="detail-item">
          <div class="detail-label">单据号：</div>
          <div class="detail-value">{revision.revision_no}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">分类：</div>
          <div class="detail-value">{revision.category || "-"}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">优先级：</div>
          <div class="detail-value">
            {revision.priority === "high" ? "高" : revision.priority === "low" ? "低" : "中"}
          </div>
        </div>
        <div class="detail-item">
          <div class="detail-label">来源：</div>
          <div class="detail-value">
            {revision.source === "batch" ? "批量导入" : "单条录入"}
            {revision.batch_no && ` (批次: ${revision.batch_no})`}
          </div>
        </div>
        <div class="detail-item">
          <div class="detail-label">当前处理人：</div>
          <div class="detail-value">{revision.current_handler || "-"}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">当前版本：</div>
          <div class="detail-value">v{revision.version}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">创建时间：</div>
          <div class="detail-value">
            {new Date(revision.created_at).toLocaleString("zh-CN")}
          </div>
        </div>
        {revision.deadline && (
          <div class="detail-item">
            <div class="detail-label">截止时间：</div>
            <div class="detail-value">
              {new Date(revision.deadline).toLocaleString("zh-CN")}
            </div>
          </div>
        )}
        <div class="detail-item">
          <div class="detail-label">问题描述：</div>
          <div class="detail-value">{revision.description || "-"}</div>
        </div>

        {revision.exception_reason && (
          <div class="alert alert-warning mt-16">
            <strong>异常原因：</strong>
            {revision.exception_reason}
            {(user?.role === "quality_supervisor" || user?.role === "customer_service") && (
              <button
                class="btn btn-sm btn-default"
                style="margin-left: 12px;"
                onClick={() => openSupplementModal("basic")}
              >
                补正
              </button>
            )}
          </div>
        )}

        {revision.last_operator && (
          <div class="alert alert-info mt-16">
            <div style="margin-bottom: 4px;">
              <strong>上一处理人意见：</strong>
              {revision.last_opinion || "-"}
            </div>
            <div class="text-xs text-gray">
              处理人：{revision.last_operator} | 时间：
              {revision.last_operate_at
                ? new Date(revision.last_operate_at).toLocaleString("zh-CN")
                : "-"}
            </div>
          </div>
        )}

        {actions.length > 0 && (
          <div class="mt-16" style="display: flex; gap: 8px; flex-wrap: wrap;">
            {actions.map((action) => (
              <button
                key={action.key}
                class={`btn btn-${action.type || "default"}`}
                onClick={() => handleActionClick(action.key)}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div class="card">
        <div class="tab-bar">
          <div
            class={`tab-item ${activeTab === "records" ? "active" : ""}`}
            onClick={() => setActiveTab("records")}
          >
            处理记录
          </div>
          <div
            class={`tab-item ${activeTab === "feedback" ? "active" : ""}`}
            onClick={() => setActiveTab("feedback")}
          >
            知识库反馈
          </div>
          <div
            class={`tab-item ${activeTab === "revision" ? "active" : ""}`}
            onClick={() => setActiveTab("revision")}
          >
            内容修订
          </div>
          <div
            class={`tab-item ${activeTab === "attachments" ? "active" : ""}`}
            onClick={() => setActiveTab("attachments")}
          >
            附件
          </div>
          <div
            class={`tab-item ${activeTab === "audit" ? "active" : ""}`}
            onClick={() => setActiveTab("audit")}
          >
            审计轨迹
          </div>
        </div>

        {activeTab === "records" && (
          <div class="timeline">
            {records.length === 0 ? (
              <p class="text-gray">暂无处理记录</p>
            ) : (
              records.map((record) => (
                <div class="timeline-item" key={record.id}>
                  <div class="timeline-title">
                    {actionNames[record.action] || record.action}
                    {record.from_status && record.to_status && (
                      <span class="text-xs text-gray" style="margin-left: 8px;">
                        {statusNames[record.from_status] || record.from_status} →{" "}
                        {statusNames[record.to_status] || record.to_status}
                      </span>
                    )}
                  </div>
                  <div class="timeline-time">
                    {record.operator} | v{record.version} |{" "}
                    {new Date(record.created_at).toLocaleString("zh-CN")}
                  </div>
                  {record.opinion && (
                    <div class="timeline-content">意见：{record.opinion}</div>
                  )}
                  {record.evidence && (
                    <div class="timeline-content">证据：{record.evidence}</div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "feedback" && (
          <div>
            <div class="detail-item">
              <div class="detail-label">反馈内容：</div>
              <div class="detail-value">{revision.feedback_content || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">反馈人：</div>
              <div class="detail-value">{revision.feedback_by || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">反馈时间：</div>
              <div class="detail-value">
                {revision.feedback_at
                  ? new Date(revision.feedback_at).toLocaleString("zh-CN")
                  : "-"}
              </div>
            </div>
            <div class="detail-item">
              <div class="detail-label">反馈证据：</div>
              <div class="detail-value">
                {revision.feedback_evidence || "-"}
                {!revision.feedback_evidence && user?.role === "customer_service" && (
                  <button
                    class="btn btn-sm btn-default"
                    style="margin-left: 8px;"
                    onClick={() => openSupplementModal("feedback")}
                  >
                    补正
                  </button>
                )}
              </div>
            </div>
            {!revision.feedback_content && user?.role === "customer_service" && (
              <div class="alert alert-warning">
                知识库反馈内容缺失，请点击补正按钮补充
              </div>
            )}
          </div>
        )}

        {activeTab === "revision" && (
          <div>
            <div class="detail-item">
              <div class="detail-label">修订内容：</div>
              <div class="detail-value">{revision.revision_content || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">修订人：</div>
              <div class="detail-value">{revision.revision_by || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">修订时间：</div>
              <div class="detail-value">
                {revision.revision_at
                  ? new Date(revision.revision_at).toLocaleString("zh-CN")
                  : "-"}
              </div>
            </div>
            <div class="detail-item">
              <div class="detail-label">修订证据：</div>
              <div class="detail-value">
                {revision.revision_evidence || "-"}
                {!revision.revision_evidence && user?.role === "quality_supervisor" && (
                  <button
                    class="btn btn-sm btn-default"
                    style="margin-left: 8px;"
                    onClick={() => openSupplementModal("revision")}
                  >
                    补正
                  </button>
                )}
              </div>
            </div>
            <div class="detail-item">
              <div class="detail-label">确认备注：</div>
              <div class="detail-value">{revision.confirm_remark || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">确认人：</div>
              <div class="detail-value">{revision.confirm_by || "-"}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">确认时间：</div>
              <div class="detail-value">
                {revision.confirm_at
                  ? new Date(revision.confirm_at).toLocaleString("zh-CN")
                  : "-"}
              </div>
            </div>
            {!revision.revision_content && user?.role === "quality_supervisor" && (
              <div class="alert alert-warning">
                内容修订缺失，请点击补正按钮补充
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
                  <tr>
                    <th>文件名</th>
                    <th>类型</th>
                    <th>大小</th>
                    <th>上传人</th>
                    <th>上传时间</th>
                  </tr>
                </thead>
                <tbody>
                  {attachments.map((att) => (
                    <tr key={att.id}>
                      <td>
                        <a href={att.file_url} class="link">
                          {att.file_name}
                        </a>
                      </td>
                      <td class="text-sm">{att.attach_type}</td>
                      <td class="text-sm">{(att.file_size / 1024).toFixed(1)} KB</td>
                      <td class="text-sm">{att.uploaded_by}</td>
                      <td class="text-sm">
                        {new Date(att.uploaded_at).toLocaleString("zh-CN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === "audit" && (
          <div class="timeline">
            {auditLogs.length === 0 ? (
              <p class="text-gray">暂无审计记录</p>
            ) : (
              auditLogs.map((log) => (
                <div class="timeline-item" key={log.id}>
                  <div class="timeline-title">
                    {log.action}
                    {!log.success && (
                      <span class="badge" style="margin-left: 8px;">失败</span>
                    )}
                  </div>
                  <div class="timeline-time">
                    {log.operator} |{" "}
                    {new Date(log.created_at).toLocaleString("zh-CN")}
                  </div>
                  {log.detail && <div class="timeline-content">{log.detail}</div>}
                  {log.fail_reason && (
                    <div class="timeline-content" style="color: #f5222d;">
                      失败原因：{log.fail_reason}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {showDispatchModal && (
        <div class="modal-overlay" onClick={() => setShowDispatchModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">派发单据</div>
              <button class="close-btn" onClick={() => setShowDispatchModal(false)}>×</button>
            </div>
            <form onSubmit={handleDispatch}>
              <div class="modal-body">
                <div class="form-item">
                  <label class="form-label">处理人 <span style="color: red;">*</span></label>
                  <input
                    type="text"
                    class="form-input"
                    value={formData.handler}
                    onInput={(e) => setFormData({ ...formData, handler: (e.target as HTMLInputElement).value })}
                    placeholder="请输入处理人用户名，如 cs001"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">处理意见</label>
                  <textarea
                    class="form-textarea"
                    value={formData.opinion}
                    onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请输入处理意见（可选）"
                  />
                </div>
                <div class="alert alert-info text-sm">
                  当前版本：v{revision.version}，提交后版本将自动递增
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" onClick={() => setShowDispatchModal(false)}>
                  取消
                </button>
                <button type="submit" class="btn btn-primary">
                  确认派发
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showFeedbackModal && (
        <div class="modal-overlay" onClick={() => setShowFeedbackModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">提交知识库反馈</div>
              <button class="close-btn" onClick={() => setShowFeedbackModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmitFeedback}>
              <div class="modal-body">
                <div class="form-item">
                  <label class="form-label">反馈内容 <span style="color: red;">*</span></label>
                  <textarea
                    class="form-textarea"
                    value={formData.content}
                    onInput={(e) => setFormData({ ...formData, content: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请详细描述反馈内容"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">证据材料</label>
                  <textarea
                    class="form-textarea"
                    style="min-height: 60px;"
                    value={formData.evidence}
                    onInput={(e) => setFormData({ ...formData, evidence: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请提供证据文件名或说明（可选）"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">处理意见</label>
                  <input
                    type="text"
                    class="form-input"
                    value={formData.opinion}
                    onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLInputElement).value })}
                    placeholder="请输入处理意见（可选）"
                  />
                </div>
                <div class="alert alert-info text-sm">
                  当前版本：v{revision.version}，提交后版本将自动递增
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" onClick={() => setShowFeedbackModal(false)}>
                  取消
                </button>
                <button type="submit" class="btn btn-primary">
                  提交
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showRevisionModal && (
        <div class="modal-overlay" onClick={() => setShowRevisionModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">提交内容修订</div>
              <button class="close-btn" onClick={() => setShowRevisionModal(false)}>×</button>
            </div>
            <form onSubmit={handleSubmitRevision}>
              <div class="modal-body">
                <div class="form-item">
                  <label class="form-label">修订内容 <span style="color: red;">*</span></label>
                  <textarea
                    class="form-textarea"
                    value={formData.content}
                    onInput={(e) => setFormData({ ...formData, content: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请详细描述修订内容"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">证据材料</label>
                  <textarea
                    class="form-textarea"
                    style="min-height: 60px;"
                    value={formData.evidence}
                    onInput={(e) => setFormData({ ...formData, evidence: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请提供证据文件名或说明（可选）"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">处理意见</label>
                  <input
                    type="text"
                    class="form-input"
                    value={formData.opinion}
                    onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLInputElement).value })}
                    placeholder="请输入处理意见（可选）"
                  />
                </div>
                <div class="alert alert-info text-sm">
                  当前版本：v{revision.version}，提交后版本将自动递增
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" onClick={() => setShowRevisionModal(false)}>
                  取消
                </button>
                <button type="submit" class="btn btn-primary">
                  提交
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showConfirmModal && (
        <div class="modal-overlay" onClick={() => setShowConfirmModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">发布确认</div>
              <button class="close-btn" onClick={() => setShowConfirmModal(false)}>×</button>
            </div>
            <form onSubmit={handleConfirm}>
              <div class="modal-body">
                <p style="margin-bottom: 16px;">确认后该知识修订单将发布并归档，是否继续？</p>
                <div class="form-item">
                  <label class="form-label">确认备注</label>
                  <textarea
                    class="form-textarea"
                    value={formData.opinion}
                    onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请输入确认备注（可选）"
                  />
                </div>
                <div class="alert alert-info text-sm">
                  当前版本：v{revision.version}，提交后版本将自动递增
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" onClick={() => setShowConfirmModal(false)}>
                  取消
                </button>
                <button type="submit" class="btn btn-primary">
                  确认发布
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReturnModal && (
        <div class="modal-overlay" onClick={() => setShowReturnModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">退回补正</div>
              <button class="close-btn" onClick={() => setShowReturnModal(false)}>×</button>
            </div>
            <form onSubmit={handleReturn}>
              <div class="modal-body">
                <div class="form-item">
                  <label class="form-label">退回原因 <span style="color: red;">*</span></label>
                  <textarea
                    class="form-textarea"
                    value={formData.opinion}
                    onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请详细说明退回原因"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">证据材料</label>
                  <textarea
                    class="form-textarea"
                    style="min-height: 60px;"
                    value={formData.evidence}
                    onInput={(e) => setFormData({ ...formData, evidence: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请提供相关证据（可选）"
                  />
                </div>
                <div class="alert alert-info text-sm">
                  当前版本：v{revision.version}，提交后版本将自动递增
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" onClick={() => setShowReturnModal(false)}>
                  取消
                </button>
                <button type="submit" class="btn btn-danger">
                  确认退回
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSupplementModal && (
        <div class="modal-overlay" onClick={() => setShowSupplementModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">缺项补正</div>
              <button class="close-btn" onClick={() => setShowSupplementModal(false)}>×</button>
            </div>
            <form onSubmit={handleSupplement}>
              <div class="modal-body">
                <div class="form-item">
                  <label class="form-label">补正内容</label>
                  <textarea
                    class="form-textarea"
                    value={formData.content}
                    onInput={(e) => setFormData({ ...formData, content: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请输入补正的内容"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">证据材料</label>
                  <textarea
                    class="form-textarea"
                    style="min-height: 60px;"
                    value={formData.evidence}
                    onInput={(e) => setFormData({ ...formData, evidence: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请提供证据文件名或说明（可选）"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">补正说明 <span style="color: red;">*</span></label>
                  <input
                    type="text"
                    class="form-input"
                    value={formData.opinion}
                    onInput={(e) => setFormData({ ...formData, opinion: (e.target as HTMLInputElement).value })}
                    placeholder="请说明补正原因"
                  />
                </div>
                <div class="alert alert-info text-sm">
                  当前版本：v{revision.version}，提交后版本将自动递增
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" onClick={() => setShowSupplementModal(false)}>
                  取消
                </button>
                <button type="submit" class="btn btn-primary">
                  确认补正
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
