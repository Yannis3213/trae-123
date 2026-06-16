import { useEffect, useState } from "react";
import { useParams, useNavigate, useOutletContext } from "@remix-run/react";
import {
  getOrderDetail,
  auditOrder,
  reviewOrder,
  correctOrder,
  dispatchOrder,
  reportException,
  statusLabels,
  categoryLabels,
  exceptionLabels,
  roleLabels,
} from "~/api";
import type { Order, OperationLog, Attachment, UserInfo } from "~/api";
import type { Role, ExceptionType } from "~/types";

export default function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useOutletContext<{ user: UserInfo; setUser: (u: UserInfo) => void }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [logs, setLogs] = useState<OperationLog[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"info" | "logs" | "attachments">("info");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showCorrectModal, setShowCorrectModal] = useState(false);
  const [showExceptionModal, setShowExceptionModal] = useState(false);

  const [auditPass, setAuditPass] = useState(true);
  const [auditOpinion, setAuditOpinion] = useState("");
  const [reviewPass, setReviewPass] = useState(true);
  const [reviewOpinion, setReviewOpinion] = useState("");
  const [correctData, setCorrectData] = useState({
    title: "",
    customer_name: "",
    customer_phone: "",
    customer_address: "",
    service_type: "",
    appointment_time: "",
    amount: "",
    correction_note: "",
  });
  const [exceptionType, setExceptionType] = useState<ExceptionType>("material_shortage");
  const [exceptionReason, setExceptionReason] = useState("");

  const fetchDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await getOrderDetail(parseInt(id));
      if (res.success && res.data) {
        setOrder(res.data.order);
        setLogs(res.data.logs);
        setAttachments(res.data.attachments);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  useEffect(() => {
    if (order) {
      setCorrectData({
        title: order.title,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        customer_address: order.customer_address,
        service_type: order.service_type,
        appointment_time: order.appointment_time,
        amount: String(order.amount),
        correction_note: "",
      });
    }
  }, [order]);

  const showMsg = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const canAudit = user.role === "audit_supervisor" && order?.status === "pending_dispatch";
  const canReview = user.role === "review_leader" && (order?.status === "processing" || order?.status === "reviewing");
  const canCorrect = user.role === "registrar" && order?.status === "returned_for_correction";
  const canDispatch = user.role === "dispatch_customer_service" && order?.status === "pending_dispatch";
  const canReportException =
    (user.role === "service_supervisor" || user.role === "dispatch_customer_service") &&
    order?.status === "processing";

  const handleAudit = async () => {
    if (!order) return;
    try {
      const res = await auditOrder(order.id, auditPass, auditOpinion);
      if (res.success) {
        showMsg("success", res.message || "操作成功");
        setShowAuditModal(false);
        fetchDetail();
      } else {
        showMsg("error", res.message || "操作失败");
      }
    } catch (e) {
      showMsg("error", "网络错误");
    }
  };

  const handleReview = async () => {
    if (!order) return;
    try {
      const res = await reviewOrder(order.id, reviewPass, reviewOpinion);
      if (res.success) {
        showMsg("success", res.message || "操作成功");
        setShowReviewModal(false);
        fetchDetail();
      } else {
        showMsg("error", res.message || "操作失败");
      }
    } catch (e) {
      showMsg("error", "网络错误");
    }
  };

  const handleCorrect = async () => {
    if (!order) return;
    try {
      const data = {
        ...correctData,
        amount: parseFloat(correctData.amount) || 0,
      };
      const res = await correctOrder(order.id, data);
      if (res.success) {
        showMsg("success", res.message || "补正提交成功");
        setShowCorrectModal(false);
        fetchDetail();
      } else {
        showMsg("error", res.message || "操作失败");
      }
    } catch (e) {
      showMsg("error", "网络错误");
    }
  };

  const handleDispatch = async () => {
    if (!order) return;
    try {
      const res = await dispatchOrder(order.id);
      if (res.success) {
        showMsg("success", res.message || "派单成功");
        fetchDetail();
      } else {
        showMsg("error", res.message || "操作失败");
      }
    } catch (e) {
      showMsg("error", "网络错误");
    }
  };

  const handleReportException = async () => {
    if (!order) return;
    try {
      const res = await reportException(order.id, exceptionType, exceptionReason);
      if (res.success) {
        showMsg("success", res.message || "异常上报成功");
        setShowExceptionModal(false);
        fetchDetail();
      } else {
        showMsg("error", res.message || "操作失败");
      }
    } catch (e) {
      showMsg("error", "网络错误");
    }
  };

  const getStatusTagClass = (status: string) => {
    switch (status) {
      case "pending_dispatch":
        return "tag tag-yellow";
      case "processing":
        return "tag tag-blue";
      case "closed":
        return "tag tag-green";
      case "returned_for_correction":
        return "tag tag-red";
      case "reviewing":
        return "tag tag-purple";
      default:
        return "tag tag-blue";
    }
  };

  const getExceptionTagClass = (type: string) => {
    switch (type) {
      case "none":
        return "tag tag-green";
      case "material_shortage":
        return "tag tag-yellow";
      case "timeout":
        return "tag tag-red";
      case "returned_correction":
        return "tag tag-magenta";
      case "status_conflict":
        return "tag tag-purple";
      default:
        return "tag tag-blue";
    }
  };

  const getActionIcon = (action: string) => {
    const icons: Record<string, string> = {
      create: "📝",
      audit_pass: "✅",
      audit_reject: "❌",
      review_pass: "📦",
      review_return: "↩️",
      correction_submit: "📨",
      dispatch: "🚚",
      report_exception: "⚠️",
      mark_overdue: "⏰",
      month_end_batch_close: "📅",
    };
    return icons[action] || "📌";
  };

  if (loading) {
    return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  }

  if (!order) {
    return <div style={{ padding: 40, textAlign: "center" }}>订单不存在</div>;
  }

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 20 }}>
        <button
          className="btn btn-default btn-sm"
          onClick={() => navigate("/")}
          style={{ marginRight: 12 }}
        >
          ← 返回列表
        </button>
        <h1 className="page-title" style={{ marginBottom: 0, flex: 1 }}>
          订单详情 - {order.order_no}
        </h1>
      </div>

      {message && (
        <div className={`alert alert-${message.type}`} style={{ marginBottom: 16 }}>
          {message.text}
        </div>
      )}

      <div className="card" style={{ marginBottom: 16, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>{order.title}</h2>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span className={getStatusTagClass(order.status)}>{statusLabels[order.status]}</span>
              <span className="tag tag-blue">{categoryLabels[order.category]}</span>
              {order.exception_type !== "none" && (
                <span className={getExceptionTagClass(order.exception_type)}>
                  {exceptionLabels[order.exception_type]}
                </span>
              )}
              {order.is_overdue === 1 && <span className="tag tag-red">已逾期</span>}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {canDispatch && (
              <button className="btn btn-primary" onClick={handleDispatch}>
                确认派单
              </button>
            )}
            {canAudit && (
              <button className="btn btn-primary" onClick={() => setShowAuditModal(true)}>
                审核办理
              </button>
            )}
            {canReview && (
              <button className="btn btn-success" onClick={() => setShowReviewModal(true)}>
                复核归档
              </button>
            )}
            {canCorrect && (
              <button className="btn btn-primary" onClick={() => setShowCorrectModal(true)}>
                补正提交
              </button>
            )}
            {canReportException && (
              <button className="btn btn-danger" onClick={() => setShowExceptionModal(true)}>
                上报异常
              </button>
            )}
            {!canAudit && !canReview && !canCorrect && !canDispatch && !canReportException && (
              <span style={{ color: "#999", fontSize: 13 }}>
                当前角色（{roleLabels[user.role]}）对此订单无操作权限
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", borderBottom: "1px solid #f0f0f0" }}>
          {[
            { key: "info", label: "基本信息" },
            { key: "logs", label: `处理轨迹 (${logs.length})` },
            { key: "attachments", label: `附件 (${attachments.length})` },
          ].map((tab) => (
            <div
              key={tab.key}
              style={{
                padding: "12px 20px",
                cursor: "pointer",
                borderBottom: activeTab === tab.key ? "2px solid #1890ff" : "2px solid transparent",
                color: activeTab === tab.key ? "#1890ff" : "#666",
                fontWeight: activeTab === tab.key ? 500 : 400,
              }}
              onClick={() => setActiveTab(tab.key as typeof activeTab)}
            >
              {tab.label}
            </div>
          ))}
        </div>

        <div style={{ padding: 20 }}>
          {activeTab === "info" && (
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px 24px" }}>
                <InfoRow label="订单编号" value={order.order_no} />
                <InfoRow label="订单分类" value={categoryLabels[order.category]} />
                <InfoRow label="客户姓名" value={order.customer_name} />
                <InfoRow label="联系电话" value={order.customer_phone} />
                <InfoRow label="服务地址" value={order.customer_address} full />
                <InfoRow label="服务类型" value={order.service_type} />
                <InfoRow label="预约时间" value={order.appointment_time} />
                <InfoRow label="订单金额" value={`¥${order.amount.toFixed(2)}`} />
                <InfoRow label="所属城市" value={order.city} />
                <InfoRow label="创建时间" value={order.created_at} />
                <InfoRow label="更新时间" value={order.updated_at} />
                {order.closed_at && <InfoRow label="关闭时间" value={order.closed_at} />}
              </div>

              {order.exception_type !== "none" && (
                <div
                  className="alert alert-warning"
                  style={{ marginTop: 20, marginBottom: 0 }}
                >
                  <strong>异常类型：</strong>
                  {exceptionLabels[order.exception_type]}
                  <br />
                  <strong>异常原因：</strong>
                  {order.exception_reason || "暂无描述"}
                </div>
              )}

              {order.review_opinion && (
                <div className="alert alert-info" style={{ marginTop: 16, marginBottom: 0 }}>
                  <strong>复核/审核意见：</strong>
                  {order.review_opinion}
                </div>
              )}

              {order.correction_note && (
                <div className="alert alert-success" style={{ marginTop: 16, marginBottom: 0 }}>
                  <strong>补正说明：</strong>
                  {order.correction_note}
                </div>
              )}
            </div>
          )}

          {activeTab === "logs" && (
            <div style={{ position: "relative" }}>
              {logs.length === 0 ? (
                <div style={{ textAlign: "center", padding: 40, color: "#999" }}>暂无操作记录</div>
              ) : (
                <div style={{ position: "relative", paddingLeft: 24 }}>
                  <div
                    style={{
                      position: "absolute",
                      left: 7,
                      top: 8,
                      bottom: 8,
                      width: 2,
                      background: "#e8e8e8",
                    }}
                  />
                  {logs.map((log) => (
                    <div key={log.id} style={{ position: "relative", marginBottom: 20 }}>
                      <div
                        style={{
                          position: "absolute",
                          left: -24,
                          top: 2,
                          width: 16,
                          height: 16,
                          borderRadius: "50%",
                          background: "#fff",
                          border: "2px solid #1890ff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 10,
                        }}
                      >
                        {getActionIcon(log.action)}
                      </div>
                      <div style={{ background: "#fafafa", padding: 12, borderRadius: 6 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                          <span style={{ fontWeight: 500 }}>
                            {log.user_name}
                            <span
                              style={{
                                marginLeft: 8,
                                fontSize: 12,
                                color: "#1890ff",
                                background: "#e6f7ff",
                                padding: "2px 6px",
                                borderRadius: 4,
                              }}
                            >
                              {roleLabels[log.user_role as Role]}
                            </span>
                          </span>
                          <span style={{ color: "#999", fontSize: 12 }}>{log.created_at}</span>
                        </div>
                        <div style={{ color: "#666", fontSize: 13 }}>{log.description}</div>
                        {log.from_status && log.to_status && (
                          <div style={{ marginTop: 8, fontSize: 12, color: "#999" }}>
                            状态变更：
                            <span className={getStatusTagClass(log.from_status)}>
                              {statusLabels[log.from_status as keyof typeof statusLabels]}
                            </span>
                            {" → "}
                            <span className={getStatusTagClass(log.to_status)}>
                              {statusLabels[log.to_status as keyof typeof statusLabels]}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "attachments" && (
            <div>
              {attachments.length === 0 ? (
                <div style={{ textAlign: "center", padding: 40, color: "#999" }}>暂无附件</div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      style={{
                        padding: 12,
                        border: "1px solid #e8e8e8",
                        borderRadius: 6,
                        cursor: "pointer",
                        transition: "all 0.2s",
                      }}
                    >
                      <div style={{ fontSize: 32, textAlign: "center", marginBottom: 8 }}>
                        {att.file_type.startsWith("image") ? "🖼️" : "📄"}
                      </div>
                      <div style={{ fontSize: 13, color: "#333", textAlign: "center" }}>
                        {att.file_name}
                      </div>
                      <div style={{ fontSize: 11, color: "#999", textAlign: "center", marginTop: 4 }}>
                        {(att.file_size / 1024).toFixed(1)} KB
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showAuditModal && (
        <Modal title="审核办理" onClose={() => setShowAuditModal(false)} onConfirm={handleAudit} confirmText="提交审核">
          <div className="form-item">
            <label className="form-label">审核结果</label>
            <div style={{ display: "flex", gap: 16 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="radio"
                  checked={auditPass}
                  onChange={() => setAuditPass(true)}
                />
                通过
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="radio"
                  checked={!auditPass}
                  onChange={() => setAuditPass(false)}
                />
                退回补正
              </label>
            </div>
          </div>
          <div className="form-item">
            <label className="form-label">审核意见</label>
            <textarea
              className="form-textarea"
              value={auditOpinion}
              onChange={(e) => setAuditOpinion(e.target.value)}
              placeholder="请输入审核意见（可选）"
            />
          </div>
        </Modal>
      )}

      {showReviewModal && (
        <Modal
          title="复核归档"
          onClose={() => setShowReviewModal(false)}
          onConfirm={handleReview}
          confirmText="提交复核"
        >
          <div className="form-item">
            <label className="form-label">复核结果</label>
            <div style={{ display: "flex", gap: 16 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="radio"
                  checked={reviewPass}
                  onChange={() => setReviewPass(true)}
                />
                通过归档
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="radio"
                  checked={!reviewPass}
                  onChange={() => setReviewPass(false)}
                />
                退回补正
              </label>
            </div>
          </div>
          <div className="form-item">
            <label className="form-label">复核意见</label>
            <textarea
              className="form-textarea"
              value={reviewOpinion}
              onChange={(e) => setReviewOpinion(e.target.value)}
              placeholder="请输入复核意见"
            />
          </div>
          {order?.is_overdue === 1 && reviewPass && (
            <div className="alert alert-warning">
              ⚠️ 此订单为逾期订单，月底集中处理时不能整批放行，需单独复核
            </div>
          )}
        </Modal>
      )}

      {showCorrectModal && (
        <Modal
          title="补正订单信息"
          onClose={() => setShowCorrectModal(false)}
          onConfirm={handleCorrect}
          confirmText="提交补正"
          width={600}
        >
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 16px" }}>
            <div className="form-item">
              <label className="form-label">订单标题</label>
              <input
                type="text"
                className="form-input"
                value={correctData.title}
                onChange={(e) => setCorrectData({ ...correctData, title: e.target.value })}
              />
            </div>
            <div className="form-item">
              <label className="form-label">客户姓名</label>
              <input
                type="text"
                className="form-input"
                value={correctData.customer_name}
                onChange={(e) => setCorrectData({ ...correctData, customer_name: e.target.value })}
              />
            </div>
            <div className="form-item">
              <label className="form-label">联系电话</label>
              <input
                type="text"
                className="form-input"
                value={correctData.customer_phone}
                onChange={(e) => setCorrectData({ ...correctData, customer_phone: e.target.value })}
              />
            </div>
            <div className="form-item">
              <label className="form-label">服务类型</label>
              <input
                type="text"
                className="form-input"
                value={correctData.service_type}
                onChange={(e) => setCorrectData({ ...correctData, service_type: e.target.value })}
              />
            </div>
            <div className="form-item">
              <label className="form-label">预约时间</label>
              <input
                type="text"
                className="form-input"
                value={correctData.appointment_time}
                onChange={(e) => setCorrectData({ ...correctData, appointment_time: e.target.value })}
              />
            </div>
            <div className="form-item">
              <label className="form-label">金额（元）</label>
              <input
                type="number"
                className="form-input"
                value={correctData.amount}
                onChange={(e) => setCorrectData({ ...correctData, amount: e.target.value })}
              />
            </div>
            <div className="form-item" style={{ gridColumn: "span 2" }}>
              <label className="form-label">服务地址</label>
              <input
                type="text"
                className="form-input"
                value={correctData.customer_address}
                onChange={(e) => setCorrectData({ ...correctData, customer_address: e.target.value })}
              />
            </div>
            <div className="form-item" style={{ gridColumn: "span 2" }}>
              <label className="form-label">补正说明</label>
              <textarea
                className="form-textarea"
                value={correctData.correction_note}
                onChange={(e) => setCorrectData({ ...correctData, correction_note: e.target.value })}
                placeholder="请描述补正内容，操作将留痕"
              />
            </div>
          </div>
        </Modal>
      )}

      {showExceptionModal && (
        <Modal
          title="上报异常"
          onClose={() => setShowExceptionModal(false)}
          onConfirm={handleReportException}
          confirmText="提交上报"
        >
          <div className="form-item">
            <label className="form-label">异常类型</label>
            <select
              className="form-input"
              value={exceptionType}
              onChange={(e) => setExceptionType(e.target.value as ExceptionType)}
            >
              <option value="material_shortage">缺料</option>
              <option value="timeout">超时</option>
              <option value="status_conflict">状态冲突</option>
              <option value="returned_correction">退回补正</option>
            </select>
          </div>
          <div className="form-item">
            <label className="form-label">异常原因</label>
            <textarea
              className="form-textarea"
              value={exceptionReason}
              onChange={(e) => setExceptionReason(e.target.value)}
              placeholder="请详细描述异常情况，操作将留痕"
            />
          </div>
        </Modal>
      )}
    </div>
  );
}

function InfoRow({ label, value, full = false }: { label: string; value: string; full?: boolean }) {
  return (
    <div style={{ display: "flex", gridColumn: full ? "span 2" : undefined }}>
      <div style={{ width: 100, color: "#999", flexShrink: 0 }}>{label}：</div>
      <div style={{ color: "#333", flex: 1 }}>{value || "-"}</div>
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
  onConfirm,
  confirmText = "确定",
  width = 500,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  onConfirm: () => void;
  confirmText?: string;
  width?: number;
}) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{title}</span>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-footer">
          <button className="btn btn-default" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-primary" onClick={onConfirm}>
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
