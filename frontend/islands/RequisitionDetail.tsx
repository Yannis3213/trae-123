import { useState, useEffect } from "preact/hooks";
import {
  apiCall,
  formatDate,
  formatDateOnly,
  getStatusClass,
  getStatusLabel,
  getUser,
  clearUser,
  ROLE_MAP,
} from "../utils/api.ts";

interface RequisitionItem {
  id: number;
  textbook_id: number;
  textbook_name: string;
  isbn: string;
  subject: string;
  grade: string;
  quantity: number;
  received_quantity: number;
  abnormal_quantity: number;
  backorder_quantity: number;
  stock_before: number;
  stock_after: number;
  status: string;
  status_label: string;
  fail_reason: string;
  remark: string;
  diff_fields: any[];
  import_data: any;
}

interface ProcessTrace {
  id: number;
  requisition_id: number;
  action: string;
  from_status: string;
  to_status: string;
  operator_id: number;
  operator_name: string;
  operator_role: string;
  comment: string;
  correction_reason: string;
  return_opinion: string;
  audit_remark: string;
  created_at: string;
}

interface AuditNote {
  id: number;
  type: string;
  content: string;
  operator_name: string;
  created_at: string;
}

interface Backorder {
  id: number;
  textbook_name: string;
  quantity: number;
  status: string;
  evidence: string;
  handler_name: string;
  handle_time: string;
  remark: string;
}

interface AttachmentItem {
  id: string;
  type: string;
  filename: string;
  original_name: string;
  remark?: string;
}

interface Attachment {
  id: number;
  requisition_id: number;
  item_id: number | null;
  type: string;
  filename: string;
  original_name: string;
  file_path: string | null;
  file_size: number | null;
  mime_type: string | null;
  uploaded_by: number | null;
  created_at: string;
}

interface Requisition {
  id: number;
  requisition_no: string;
  title: string;
  campus: string;
  grade: string;
  class_name: string;
  student_count: number;
  status: string;
  status_label: string;
  source: string;
  batch_no: string;
  submitter_name: string;
  handler_name: string;
  confirmer_name: string;
  submit_time: string;
  handle_time: string;
  confirm_time: string;
  due_date: string;
  total_quantity: number;
  received_quantity: number;
  abnormal_quantity: number;
  backorder_quantity: number;
  correction_reason: string;
  return_opinion: string;
  audit_remark: string;
  evidence: string;
  remark: string;
  diff_fields: any[];
}

interface Props {
  id: string;
}

export default function RequisitionDetail({ id }: Props) {
  const [requisition, setRequisition] = useState<Requisition | null>(null);
  const [items, setItems] = useState<RequisitionItem[]>([]);
  const [traces, setTraces] = useState<ProcessTrace[]>([]);
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([]);
  const [backorders, setBackorders] = useState<Backorder[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("items");
  const [user, setUser] = useState<any>(null);

  const [showHandleModal, setShowHandleModal] = useState(false);
  const [handleAction, setHandleAction] = useState("");
  const [handleItems, setHandleItems] = useState<any[]>([]);
  const [handleComment, setHandleComment] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [returnOpinion, setReturnOpinion] = useState("");
  const [evidence, setEvidence] = useState("");
  const [submitLoading, setSubmitLoading] = useState(false);
  const [error, setError] = useState("");

  const [showBackorderModal, setShowBackorderModal] = useState(false);
  const [selectedBackorder, setSelectedBackorder] = useState<Backorder | null>(null);
  const [boEvidence, setBoEvidence] = useState("");
  const [boRemark, setBoRemark] = useState("");
  const [boQuantity, setBoQuantity] = useState(0);
  const [boAttachments, setBoAttachments] = useState<AttachmentItem[]>([]);
  const [newBoAttachmentName, setNewBoAttachmentName] = useState("");

  const [handleAttachments, setHandleAttachments] = useState<AttachmentItem[]>([]);
  const [newHandleAttachmentName, setNewHandleAttachmentName] = useState("");
  const [newHandleAttachmentType, setNewHandleAttachmentType] = useState("evidence");

  useEffect(() => {
    const u = getUser();
    setUser(u);
    if (!u) {
      window.location.href = "/";
    }
  }, []);

  useEffect(() => {
    if (id && user) {
      fetchDetail();
    }
  }, [id, user]);

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const result = await apiCall(`/requisitions/${id}`);
      if (result.success) {
        setRequisition(result.data.requisition);
        setItems(result.data.items);
        setTraces(result.data.traces);
        setAuditNotes(result.data.audit_notes);
        setBackorders(result.data.backorders);
        setAttachments(result.data.attachments || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const openHandleModal = (action: string) => {
    setHandleAction(action);
    setShowHandleModal(true);
    setError("");
    setHandleComment("");
    setCorrectionReason("");
    setReturnOpinion("");
    setEvidence(requisition?.evidence || "");
    setHandleAttachments([]);
    setNewHandleAttachmentName("");
    setNewHandleAttachmentType("evidence");

    if (action === "complete" || action === "abnormal") {
      setHandleItems(
        items.map((item) => ({
          id: item.id,
          textbook_name: item.textbook_name,
          quantity: item.quantity,
          received_quantity: item.received_quantity || item.quantity,
          abnormal_quantity: item.abnormal_quantity || 0,
          fail_reason: item.fail_reason || "",
        }))
      );
    }
  };

  const updateHandleItem = (index: number, field: string, value: any) => {
    setHandleItems((prev) => {
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], [field]: value };

      if (field === "received_quantity") {
        const qty = parseInt(value) || 0;
        const maxQty = newItems[index].quantity;
        newItems[index].received_quantity = Math.min(qty, maxQty);
        newItems[index].abnormal_quantity = maxQty - newItems[index].received_quantity;
      }

      return newItems;
    });
  };

  const handleSubmit = async () => {
    if (handleAction === "return" && !returnOpinion) {
      setError("请填写退回意见");
      return;
    }

    setSubmitLoading(true);
    setError("");

    try {
      const endpoint =
        user.role === "principal"
          ? `/requisitions/${id}/confirm`
          : `/requisitions/${id}/handle`;

      const body: any = {
        action: handleAction,
        comment: handleComment,
        correction_reason: correctionReason,
        return_opinion: returnOpinion,
        evidence: evidence,
        attachments: handleAttachments.map((a) => ({
          type: a.type,
          filename: a.filename,
          original_name: a.original_name,
        })),
      };

      if (handleAction === "complete" || handleAction === "abnormal") {
        body.items = handleItems;
      }

      const result = await apiCall(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (result.success) {
        setShowHandleModal(false);
        fetchDetail();
      } else {
        setError(result.message || "操作失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setSubmitLoading(false);
    }
  };

  const openBackorderModal = (bo: Backorder) => {
    setSelectedBackorder(bo);
    setBoEvidence(bo.evidence || "");
    setBoRemark(bo.remark || "");
    setBoQuantity(bo.quantity);
    setBoAttachments([]);
    setNewBoAttachmentName("");
    setShowBackorderModal(true);
  };

  const addHandleAttachment = () => {
    if (!newHandleAttachmentName.trim()) return;
    const att: AttachmentItem = {
      id: Date.now().toString() + Math.random(),
      type: newHandleAttachmentType,
      filename: newHandleAttachmentName.trim(),
      original_name: newHandleAttachmentName.trim(),
    };
    setHandleAttachments((prev) => [...prev, att]);
    setNewHandleAttachmentName("");
  };

  const removeHandleAttachment = (id: string) => {
    setHandleAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const addBoAttachment = () => {
    if (!newBoAttachmentName.trim()) return;
    const att: AttachmentItem = {
      id: Date.now().toString() + Math.random(),
      type: "backorder_evidence",
      filename: newBoAttachmentName.trim(),
      original_name: newBoAttachmentName.trim(),
    };
    setBoAttachments((prev) => [...prev, att]);
    setNewBoAttachmentName("");
  };

  const removeBoAttachment = (id: string) => {
    setBoAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleBackorderSubmit = async () => {
    if (!selectedBackorder) return;

    setSubmitLoading(true);
    try {
      const result = await apiCall(`/requisitions/${id}/backorder/handle`, {
        method: "POST",
        body: JSON.stringify({
          backorder_id: selectedBackorder.id,
          evidence: boEvidence,
          remark: boRemark,
          quantity: boQuantity,
          attachments: boAttachments.map((a) => ({
            type: a.type,
            filename: a.filename,
            original_name: a.original_name,
          })),
        }),
      });

      if (result.success) {
        setShowBackorderModal(false);
        fetchDetail();
      } else {
        setError(result.message || "操作失败");
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleLogout = () => {
    clearUser();
    window.location.href = "/";
  };

  if (loading || !requisition || !user) {
    return <div style={{ padding: "40px", textAlign: "center" }}>加载中...</div>;
  }

  const canHandle = user.role === "headteacher" && (requisition.status === "pending" || requisition.status === "abnormal");
  const canConfirm = user.role === "principal" && (requisition.status === "abnormal" || requisition.status === "completed");
  const canEdit = user.role === "teacher" && requisition.status === "pending";
  const canDelete = user.role === "teacher" && requisition.status === "pending";
  const canHandleBackorder = user.role === "headteacher";

  return (
    <div>
      <header className="header">
        <div className="header-content">
          <h1>📚 K12教材领用单系统</h1>
          <nav>
            <a href="/requisitions">领用单管理</a>
            {user.role === "teacher" && <a href="/import">批量导入</a>}
            <a href="/textbooks">教材库存</a>
            <div className="user-info">
              <span className="role-badge">{ROLE_MAP[user.role]}</span>
              <span>{user.name}</span>
              <button onClick={handleLogout} className="btn btn-sm btn-outline" style={{ color: "white", borderColor: "rgba(255,255,255,0.5)" }}>
                退出
              </button>
            </div>
          </nav>
        </div>
      </header>

      <div className="container">
        <div className="card">
          <div className="flex-between mb-4">
            <div>
              <h2 className="card-title" style={{ marginBottom: "4px" }}>
                {requisition.title}
              </h2>
              <div className="text-sm text-muted">
                单号: {requisition.requisition_no}
                {requisition.batch_no && ` | 批次: ${requisition.batch_no}`}
                {requisition.source === "import" && <span className="text-warning"> | 批量导入</span>}
              </div>
            </div>
            <div className="flex gap-2">
              <span className={`status-badge ${getStatusClass(requisition.status)}`}>
                {getStatusLabel(requisition.status)}
              </span>
            </div>
          </div>

          <div className="detail-grid">
            <div className="detail-item">
              <div className="label">校区</div>
              <div className="value">{requisition.campus || "-"}</div>
            </div>
            <div className="detail-item">
              <div className="label">年级/班级</div>
              <div className="value">{requisition.grade || "-"} {requisition.class_name || ""}</div>
            </div>
            <div className="detail-item">
              <div className="label">学生人数</div>
              <div className="value">{requisition.student_count || 0} 人</div>
            </div>
            <div className="detail-item">
              <div className="label">教材总数</div>
              <div className="value">{requisition.total_quantity} 本</div>
            </div>
            <div className="detail-item">
              <div className="label">已签收</div>
              <div className="value text-success">{requisition.received_quantity} 本</div>
            </div>
            <div className="detail-item">
              <div className="label">异常</div>
              <div className="value text-danger">{requisition.abnormal_quantity} 本</div>
            </div>
            <div className="detail-item">
              <div className="label">缺货</div>
              <div className="value text-warning">{requisition.backorder_quantity} 本</div>
            </div>
            <div className="detail-item">
              <div className="label">到期日期</div>
              <div className="value">{formatDateOnly(requisition.due_date)}</div>
            </div>
          </div>

          {requisition.diff_fields && requisition.diff_fields.length > 0 && (
            <div className="mt-4">
              <div className="alert alert-warning">
                <strong>⚠️ 导入数据与系统数据存在差异</strong>
                <div style={{ marginTop: "8px" }}>
                  {requisition.diff_fields.map((diff: any, idx: number) => (
                    <div key={idx} className="diff-field">
                      <div className="diff-label">教材: {diff.item}</div>
                      {diff.diffs?.map((d: any, i: number) => (
                        <div key={i} className="diff-values">
                          <span>{d.label}:</span>
                          <span className="import-value">导入: {d.import_value}</span>
                          <span className="system-value">系统: {d.system_value}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {requisition.correction_reason && (
            <div className="mt-4">
              <div className="alert alert-info">
                <strong>补正原因:</strong> {requisition.correction_reason}
              </div>
            </div>
          )}

          {requisition.return_opinion && (
            <div className="mt-4">
              <div className="alert alert-error">
                <strong>退回意见:</strong> {requisition.return_opinion}
              </div>
            </div>
          )}

          {requisition.remark && (
            <div className="mt-4">
              <div className="text-sm text-muted">
                <strong>备注:</strong> {requisition.remark}
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="flex-between">
            <div className="tab-bar" style={{ marginBottom: 0, borderBottom: "none" }}>
              <div
                className={`tab ${activeTab === "items" ? "active" : ""}`}
                onClick={() => setActiveTab("items")}
              >
                教材明细
              </div>
              <div
                className={`tab ${activeTab === "attachments" ? "active" : ""}`}
                onClick={() => setActiveTab("attachments")}
              >
                附件清单 ({attachments.length})
              </div>
              <div
                className={`tab ${activeTab === "traces" ? "active" : ""}`}
                onClick={() => setActiveTab("traces")}
              >
                处理轨迹 ({traces.length})
              </div>
              <div
                className={`tab ${activeTab === "audit" ? "active" : ""}`}
                onClick={() => setActiveTab("audit")}
              >
                审计备注 ({auditNotes.length})
              </div>
              {backorders.length > 0 && (
                <div
                  className={`tab ${activeTab === "backorders" ? "active" : ""}`}
                  onClick={() => setActiveTab("backorders")}
                >
                  缺货补发 ({backorders.length})
                </div>
              )}
            </div>
            <div className="flex gap-2">
              {canEdit && (
                <button className="btn btn-secondary">编辑</button>
              )}
              {canHandle && (
                <>
                  <button className="btn btn-success" onClick={() => openHandleModal("complete")}>
                    签收完成
                  </button>
                  <button className="btn btn-warning" onClick={() => openHandleModal("abnormal")}>
                    异常回传
                  </button>
                  <button className="btn btn-danger" onClick={() => openHandleModal("return")}>
                    退回补正
                  </button>
                </>
              )}
              {canConfirm && (
                <>
                  <button className="btn btn-success" onClick={() => openHandleModal("confirm")}>
                    确认归档
                  </button>
                  <button className="btn btn-danger" onClick={() => openHandleModal("return")}>
                    退回处理
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {activeTab === "items" && (
          <div className="card">
            <h3 className="card-title">教材明细</h3>
            <table>
              <thead>
                <tr>
                  <th>教材名称</th>
                  <th>ISBN</th>
                  <th>科目</th>
                  <th>年级</th>
                  <th>申请数量</th>
                  <th>已收数量</th>
                  <th>异常数量</th>
                  <th>缺货数量</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: "500" }}>
                      {item.textbook_name}
                      {item.diff_fields && item.diff_fields.length > 0 && (
                        <span className="text-warning" style={{ marginLeft: "8px" }}>
                          ⚠️ 有差异
                        </span>
                      )}
                    </td>
                    <td>{item.isbn || "-"}</td>
                    <td>{item.subject || "-"}</td>
                    <td>{item.grade || "-"}</td>
                    <td className="text-center">{item.quantity}</td>
                    <td className="text-center text-success">{item.received_quantity}</td>
                    <td className="text-center text-danger">{item.abnormal_quantity}</td>
                    <td className="text-center text-warning">{item.backorder_quantity}</td>
                    <td>
                      <span className={`status-badge ${getStatusClass(item.status)}`}>
                        {getStatusLabel(item.status)}
                      </span>
                    </td>
                    <td>
                      {item.diff_fields && item.diff_fields.length > 0 && (
                        <div className="diff-field" style={{ marginTop: 0 }}>
                          {item.diff_fields.map((d: any, i: number) => (
                            <div key={i} className="diff-values">
                              <span>{d.label}:</span>
                              <span className="import-value">导入: {d.import_value}</span>
                              <span className="system-value">系统: {d.system_value}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {item.fail_reason && (
                        <div className="text-sm text-danger">失败原因: {item.fail_reason}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "attachments" && (
          <div className="card">
            <h3 className="card-title">附件清单</h3>
            {attachments.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "40px",
                  color: "#a0aec0",
                }}
              >
                暂无附件
              </div>
            ) : (
              <>
                {attachments.filter(a => a.type === "import").length > 0 && (
                  <div style={{ marginBottom: "24px" }}>
                    <h4 style={{ marginBottom: "12px", color: "#2b6cb0" }}>
                      📥 导入文件
                    </h4>
                    <table>
                      <thead>
                        <tr>
                          <th>文件名称</th>
                          <th>原始名称</th>
                          <th style={{ width: "120px" }}>大小</th>
                          <th style={{ width: "180px" }}>上传时间</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attachments.filter(a => a.type === "import").map((att) => (
                          <tr key={att.id}>
                            <td style={{ fontWeight: "500" }}>📄 {att.filename}</td>
                            <td>{att.original_name || "-"}</td>
                            <td>{att.file_size ? (att.file_size / 1024).toFixed(1) + " KB" : "-"}</td>
                            <td className="text-sm text-muted">{formatDate(att.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {attachments.filter(a => a.type === "evidence").length > 0 && (
                  <div style={{ marginBottom: "24px" }}>
                    <h4 style={{ marginBottom: "12px", color: "#2f855a" }}>
                      📋 证据材料
                    </h4>
                    <table>
                      <thead>
                        <tr>
                          <th>文件名称</th>
                          <th>原始名称</th>
                          <th style={{ width: "120px" }}>大小</th>
                          <th style={{ width: "180px" }}>上传时间</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attachments.filter(a => a.type === "evidence").map((att) => (
                          <tr key={att.id}>
                            <td style={{ fontWeight: "500" }}>📄 {att.filename}</td>
                            <td>{att.original_name || "-"}</td>
                            <td>{att.file_size ? (att.file_size / 1024).toFixed(1) + " KB" : "-"}</td>
                            <td className="text-sm text-muted">{formatDate(att.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {attachments.filter(a => a.type === "backorder_evidence").length > 0 && (
                  <div>
                    <h4 style={{ marginBottom: "12px", color: "#d69e2e" }}>
                      🚚 补发证据
                    </h4>
                    <table>
                      <thead>
                        <tr>
                          <th>文件名称</th>
                          <th>原始名称</th>
                          <th style={{ width: "120px" }}>大小</th>
                          <th style={{ width: "180px" }}>上传时间</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attachments.filter(a => a.type === "backorder_evidence").map((att) => (
                          <tr key={att.id}>
                            <td style={{ fontWeight: "500" }}>📄 {att.filename}</td>
                            <td>{att.original_name || "-"}</td>
                            <td>{att.file_size ? (att.file_size / 1024).toFixed(1) + " KB" : "-"}</td>
                            <td className="text-sm text-muted">{formatDate(att.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "traces" && (
          <div className="card">
            <h3 className="card-title">处理轨迹</h3>
            <div className="timeline">
              {traces.map((trace) => {
                const isBlockedAction = trace.action && (
                  trace.action.endsWith("_blocked")
                  || trace.comment?.startsWith("[拦截-")
                );
                const actionLabel = (() => {
                  switch (trace.action) {
                    case "submit": return "提交申请";
                    case "import": return "批量导入";
                    case "handle": return "班主任处理";
                    case "confirm": return "校长确认";
                    case "return": return "退回补正";
                    case "backorder_complete": return "缺货补发处理";
                    case "update": return "修改领用单";
                    case "handle_blocked": return "处理被拦截";
                    case "confirm_blocked": return "确认被拦截";
                    case "return_blocked": return "退回被拦截";
                    case "backorder_blocked": return "补发被拦截";
                    default: return trace.action || "-";
                  }
                })();
                return (
                  <div
                    key={trace.id}
                    className="timeline-item"
                    style={{
                      background: isBlockedAction ? "#fff8f8" : "transparent",
                      border: isBlockedAction ? "1px dashed #ffccc7" : "none",
                      borderRadius: "6px",
                      padding: isBlockedAction ? "8px" : "0",
                    }}
                  >
                    <div className="flex-between">
                      <div className="time">{formatDate(trace.created_at)}</div>
                      <span className="text-sm" style={{
                        color: isBlockedAction ? "#f5222d" : "#8c8c8c",
                        fontWeight: isBlockedAction ? "600" : "400",
                      }}>
                        {isBlockedAction && "⛔ "}
                        {actionLabel}
                      </span>
                    </div>
                    <div className="title" style={{ marginTop: "4px" }}>
                      {trace.operator_name}
                      <span className="text-sm text-muted" style={{ marginLeft: "8px" }}>
                        ({ROLE_MAP[trace.operator_role] || trace.operator_role})
                      </span>
                    </div>
                    <div className="content" style={{
                      color: isBlockedAction ? "#cf1322" : undefined,
                      fontWeight: isBlockedAction ? "500" : "400",
                    }}>
                      {trace.comment || trace.action}
                      {trace.from_status && trace.to_status && trace.from_status !== trace.to_status && (
                        <div className="text-sm" style={{ marginTop: "4px" }}>
                          {getStatusLabel(trace.from_status)} → {getStatusLabel(trace.to_status)}
                        </div>
                      )}
                      {trace.from_status && trace.to_status && trace.from_status === trace.to_status && isBlockedAction && (
                        <div className="text-sm" style={{ marginTop: "4px" }}>
                          状态未变更: {getStatusLabel(trace.from_status)}
                        </div>
                      )}
                      {trace.correction_reason && (
                        <div className="text-sm" style={{ marginTop: "4px", color: "#2c5282" }}>
                          补正原因: {trace.correction_reason}
                        </div>
                      )}
                      {trace.return_opinion && (
                        <div className="text-sm text-danger" style={{ marginTop: "4px" }}>
                          退回意见: {trace.return_opinion}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "audit" && (
          <div className="card">
            <h3 className="card-title">审计备注</h3>
            {auditNotes.length === 0 ? (
              <div className="text-muted" style={{ padding: "20px", textAlign: "center" }}>
                暂无审计备注
              </div>
            ) : (
              auditNotes.map((note) => {
                const isBlocked = note.type === "permission_denied"
                  || note.type === "status_conflict"
                  || note.type === "missing_reason"
                  || note.type === "campus_mismatch"
                  || note.type === "flow_conflict";
                return (
                  <div
                    key={note.id}
                    className="audit-note"
                    style={{
                      border: isBlocked ? "1px solid #ffe0e0" : "1px solid #f0f0f0",
                      background: isBlocked ? "#fff8f8" : "transparent",
                      borderLeft: isBlocked ? "4px solid #f5222d" : "4px solid #1890ff",
                    }}
                  >
                    <div className="flex-between" style={{ marginBottom: "4px" }}>
                      <div className="audit-type" style={{
                        color: isBlocked ? "#f5222d" : undefined,
                        fontWeight: "600",
                      }}>
                        {isBlocked && "⛔ "}
                        {note.type === "permission_denied" && "越权拦截"}
                        {note.type === "status_conflict" && "状态冲突拦截"}
                        {note.type === "missing_reason" && "缺少必填原因"}
                        {note.type === "campus_mismatch" && "校区不一致拦截"}
                        {note.type === "flow_conflict" && "流转顺序拦截"}
                        {note.type === "attachment" && "附件"}
                        {note.type === "abnormal" && "异常回传"}
                        {note.type === "return" && "退回补正"}
                        {note.type === "return_principal" && "校长退回"}
                        {note.type === "diff" && "导入差异"}
                        {note.type === "import_diff" && "导入差异"}
                        {note.type === "missing_evidence" && "缺证据"}
                        {note.type === "overdue" && "逾期"}
                        {note.type === "submit_note" && "提交备注"}
                        {note.type === "correction_note" && "补正说明"}
                        {note.type !== "permission_denied"
                          && note.type !== "status_conflict"
                          && note.type !== "missing_reason"
                          && note.type !== "campus_mismatch"
                          && note.type !== "flow_conflict"
                          && note.type !== "attachment"
                          && note.type !== "abnormal"
                          && note.type !== "return"
                          && note.type !== "return_principal"
                          && note.type !== "diff"
                          && note.type !== "import_diff"
                          && note.type !== "missing_evidence"
                          && note.type !== "overdue"
                          && note.type !== "submit_note"
                          && note.type !== "correction_note"
                          && note.type}
                      </div>
                    </div>
                    <div className="audit-content">{note.content}</div>
                    <div className="audit-meta">
                      {note.operator_name} · {formatDate(note.created_at)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "backorders" && backorders.length > 0 && (
          <div className="card">
            <h3 className="card-title">缺货补发记录</h3>
            {backorders.map((bo) => (
              <div key={bo.id} className="backorder-item">
                <div className="bo-header">
                  <span className="bo-name">{bo.textbook_name}</span>
                  <span className="bo-status">
                    {bo.status === "completed" ? "已补发" : "待处理"}
                  </span>
                </div>
                <div className="text-sm">
                  <span>缺货数量: {bo.quantity} 本</span>
                  <span style={{ marginLeft: "16px" }}>处理人: {bo.handler_name || "-"}</span>
                  {bo.handle_time && (
                    <span style={{ marginLeft: "16px" }}>
                      处理时间: {formatDate(bo.handle_time)}
                    </span>
                  )}
                </div>
                {bo.evidence && (
                  <div className="text-sm" style={{ marginTop: "4px" }}>
                    补发证据: {bo.evidence}
                  </div>
                )}
                {bo.remark && (
                  <div className="text-sm text-muted" style={{ marginTop: "4px" }}>
                    备注: {bo.remark}
                  </div>
                )}
                {canHandleBackorder && bo.status === "pending" && (
                  <div style={{ marginTop: "8px" }}>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => openBackorderModal(bo)}
                    >
                      处理补发
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="card">
          <h3 className="card-title">处理人员信息</h3>
          <div className="detail-grid">
            <div className="detail-item">
              <div className="label">提交人 (教务老师)</div>
              <div className="value">
                {requisition.submitter_name || "-"}
                {requisition.submit_time && (
                  <div className="text-sm text-muted">
                    {formatDate(requisition.submit_time)}
                  </div>
                )}
              </div>
            </div>
            <div className="detail-item">
              <div className="label">处理人 (班主任)</div>
              <div className="value">
                {requisition.handler_name || "-"}
                {requisition.handle_time && (
                  <div className="text-sm text-muted">
                    {formatDate(requisition.handle_time)}
                  </div>
                )}
              </div>
            </div>
            <div className="detail-item">
              <div className="label">确认人 (校长)</div>
              <div className="value">
                {requisition.confirmer_name || "-"}
                {requisition.confirm_time && (
                  <div className="text-sm text-muted">
                    {formatDate(requisition.confirm_time)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {showHandleModal && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h3 className="modal-title">
                {handleAction === "complete" && "签收确认"}
                {handleAction === "abnormal" && "异常回传"}
                {handleAction === "return" && "退回补正"}
                {handleAction === "confirm" && "确认归档"}
              </h3>
              <button className="modal-close" onClick={() => setShowHandleModal(false)}>
                ×
              </button>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            {(handleAction === "complete" || handleAction === "abnormal") && (
              <div>
                <h4 style={{ marginBottom: "12px" }}>教材明细处理</h4>
                {handleItems.map((item, index) => (
                  <div key={item.id} className="item-row">
                    <div className="item-name">{item.textbook_name}</div>
                    <div>
                      <div className="text-sm text-muted">申请数量</div>
                      <div>{item.quantity}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted">已收数量</div>
                      <input
                        type="number"
                        className="form-input"
                        value={item.received_quantity}
                        onInput={(e) =>
                          updateHandleItem(index, "received_quantity", (e.target as HTMLInputElement).value)
                        }
                        min={0}
                        max={item.quantity}
                      />
                    </div>
                    <div>
                      <div className="text-sm text-muted">异常/缺货</div>
                      <div className="text-warning">{item.abnormal_quantity}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted">失败原因</div>
                      <input
                        type="text"
                        className="form-input"
                        value={item.fail_reason}
                        onInput={(e) =>
                          updateHandleItem(index, "fail_reason", (e.target as HTMLInputElement).value)
                        }
                        placeholder="可选"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(handleAction === "return" || handleAction === "complete" || handleAction === "abnormal") && (
              <>
                <div className="form-group" style={{ marginTop: "16px" }}>
                  <label className="form-label">处理备注</label>
                  <textarea
                    className="form-textarea"
                    value={handleComment}
                    onInput={(e) => setHandleComment((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入处理备注..."
                  />
                </div>

                {handleAction === "return" && (
                  <div className="form-group">
                    <label className="form-label">退回意见 <span className="text-danger">*</span></label>
                    <textarea
                      className="form-textarea"
                      value={returnOpinion}
                      onInput={(e) => setReturnOpinion((e.target as HTMLTextAreaElement).value)}
                      placeholder="请详细说明退回原因..."
                    />
                  </div>
                )}

                {(handleAction === "complete" || handleAction === "abnormal") && (
                  <div className="form-group">
                    <label className="form-label">补正原因</label>
                    <input
                      type="text"
                      className="form-input"
                      value={correctionReason}
                      onInput={(e) => setCorrectionReason((e.target as HTMLInputElement).value)}
                      placeholder="如有补正，请填写原因"
                    />
                  </div>
                )}

                {(handleAction === "complete" || handleAction === "abnormal") && (
                  <div className="form-group">
                    <label className="form-label">证据材料</label>
                    <input
                      type="text"
                      className="form-input"
                      value={evidence}
                      onInput={(e) => setEvidence((e.target as HTMLInputElement).value)}
                      placeholder="请输入证据链接或描述"
                    />
                  </div>
                )}

                <div className="form-group" style={{ marginTop: "16px" }}>
                  <label className="form-label">
                    附件/证据明细 ({handleAttachments.length} 项)
                  </label>
                  <div className="flex gap-2" style={{ marginBottom: "8px" }}>
                    <select
                      className="form-select"
                      style={{ width: "120px" }}
                      value={newHandleAttachmentType}
                      onInput={(e) =>
                        setNewHandleAttachmentType(
                          (e.target as HTMLSelectElement).value
                        )
                      }
                    >
                      <option value="evidence">证据材料</option>
                      <option value="import">导入文件</option>
                    </select>
                    <input
                      type="text"
                      className="form-input"
                      style={{ flex: 1 }}
                      value={newHandleAttachmentName}
                      onInput={(e) =>
                        setNewHandleAttachmentName(
                          (e.target as HTMLInputElement).value
                        )
                      }
                      placeholder="输入文件名称，如：签收凭证.pdf"
                      onKeyDown={(e) => {
                        if ((e as KeyboardEvent).key === "Enter") {
                          (e as KeyboardEvent).preventDefault();
                          addHandleAttachment();
                        }
                      }}
                    />
                    <button
                      className="btn btn-primary"
                      onClick={addHandleAttachment}
                      disabled={!newHandleAttachmentName.trim()}
                    >
                      + 添加
                    </button>
                  </div>
                  {handleAttachments.length > 0 && (
                    <div style={{ maxHeight: "120px", overflowY: "auto" }}>
                      {handleAttachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex-between"
                          style={{
                            padding: "6px 8px",
                            borderBottom: "1px solid #e2e8f0",
                          }}
                        >
                          <span className="text-sm">
                            📄 {att.filename}
                            <span
                              className="text-xs text-muted"
                              style={{ marginLeft: "8px" }}
                            >
                              {att.type === "evidence" ? "证据材料" : "导入文件"}
                            </span>
                          </span>
                          <button
                            className="btn btn-sm btn-danger"
                            onClick={() => removeHandleAttachment(att.id)}
                          >
                            删除
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {handleAction === "confirm" && (
              <>
                <div className="form-group">
                  <label className="form-label">确认意见</label>
                  <textarea
                    className="form-textarea"
                    value={handleComment}
                    onInput={(e) => setHandleComment((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入确认意见..."
                  />
                </div>

                <div className="form-group" style={{ marginTop: "8px" }}>
                  <label className="form-label">
                    附件/证据明细 ({handleAttachments.length} 项)
                  </label>
                  <div className="flex gap-2" style={{ marginBottom: "8px" }}>
                    <select
                      className="form-select"
                      style={{ width: "120px" }}
                      value={newHandleAttachmentType}
                      onInput={(e) =>
                        setNewHandleAttachmentType(
                          (e.target as HTMLSelectElement).value
                        )
                      }
                    >
                      <option value="evidence">证据材料</option>
                      <option value="import">导入文件</option>
                    </select>
                    <input
                      type="text"
                      className="form-input"
                      style={{ flex: 1 }}
                      value={newHandleAttachmentName}
                      onInput={(e) =>
                        setNewHandleAttachmentName(
                          (e.target as HTMLInputElement).value
                        )
                      }
                      placeholder="输入文件名称，如：审核意见.pdf"
                      onKeyDown={(e) => {
                        if ((e as KeyboardEvent).key === "Enter") {
                          (e as KeyboardEvent).preventDefault();
                          addHandleAttachment();
                        }
                      }}
                    />
                    <button
                      className="btn btn-primary"
                      onClick={addHandleAttachment}
                      disabled={!newHandleAttachmentName.trim()}
                    >
                      + 添加
                    </button>
                  </div>
                  {handleAttachments.length > 0 && (
                    <div style={{ maxHeight: "120px", overflowY: "auto" }}>
                      {handleAttachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex-between"
                          style={{
                            padding: "6px 8px",
                            borderBottom: "1px solid #e2e8f0",
                          }}
                        >
                          <span className="text-sm">
                            📄 {att.filename}
                            <span
                              className="text-xs text-muted"
                              style={{ marginLeft: "8px" }}
                            >
                              {att.type === "evidence" ? "证据材料" : "导入文件"}
                            </span>
                          </span>
                          <button
                            className="btn btn-sm btn-danger"
                            onClick={() => removeHandleAttachment(att.id)}
                          >
                            删除
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                onClick={() => setShowHandleModal(false)}
              >
                取消
              </button>
              <button
                className={`btn ${
                  handleAction === "return" ? "btn-danger" :
                  handleAction === "abnormal" ? "btn-warning" : "btn-primary"
                }`}
                onClick={handleSubmit}
                disabled={submitLoading}
              >
                {submitLoading ? "处理中..." : "确认提交"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showBackorderModal && selectedBackorder && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h3 className="modal-title">处理缺货补发 - {selectedBackorder.textbook_name}</h3>
              <button className="modal-close" onClick={() => setShowBackorderModal(false)}>
                ×
              </button>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <div className="form-group">
              <label className="form-label">补发数量</label>
              <input
                type="number"
                className="form-input"
                value={boQuantity}
                onInput={(e) => setBoQuantity(parseInt((e.target as HTMLInputElement).value) || 0)}
                min={1}
                max={selectedBackorder.quantity}
              />
              <div className="text-sm text-muted">缺货数量: {selectedBackorder.quantity} 本</div>
            </div>

            <div className="form-group">
              <label className="form-label">补发证据</label>
              <input
                type="text"
                className="form-input"
                value={boEvidence}
                onInput={(e) => setBoEvidence((e.target as HTMLInputElement).value)}
                placeholder="请输入补发凭证链接或描述"
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                补发证据附件 ({boAttachments.length} 项)
              </label>
              <div className="flex gap-2" style={{ marginBottom: "8px" }}>
                <input
                  type="text"
                  className="form-input"
                  style={{ flex: 1 }}
                  value={newBoAttachmentName}
                  onInput={(e) =>
                    setNewBoAttachmentName(
                      (e.target as HTMLInputElement).value
                    )
                  }
                  placeholder="输入文件名称，如：补货通知单.pdf"
                  onKeyDown={(e) => {
                    if ((e as KeyboardEvent).key === "Enter") {
                      (e as KeyboardEvent).preventDefault();
                      addBoAttachment();
                    }
                  }}
                />
                <button
                  className="btn btn-primary"
                  onClick={addBoAttachment}
                  disabled={!newBoAttachmentName.trim()}
                >
                  + 添加
                </button>
              </div>
              {boAttachments.length > 0 && (
                <div style={{ maxHeight: "120px", overflowY: "auto" }}>
                  {boAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex-between"
                      style={{
                        padding: "6px 8px",
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <span className="text-sm">
                        📄 {att.filename}
                        <span
                          className="text-xs text-muted"
                          style={{ marginLeft: "8px" }}
                        >
                          补发证据
                        </span>
                      </span>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => removeBoAttachment(att.id)}
                      >
                        删除
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">备注</label>
              <textarea
                className="form-textarea"
                value={boRemark}
                onInput={(e) => setBoRemark((e.target as HTMLTextAreaElement).value)}
                placeholder="可选备注信息"
              />
            </div>

            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                onClick={() => setShowBackorderModal(false)}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleBackorderSubmit}
                disabled={submitLoading}
              >
                {submitLoading ? "处理中..." : "确认补发"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
