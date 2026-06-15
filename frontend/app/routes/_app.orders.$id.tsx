import { useParams, useNavigate } from "@remix-run/react";
import { useEffect, useState } from "react";
import { ORDER_STATUS, STATUS_COLORS, CHECK_STATUS } from "~/utils/constants";
import { formatDateTime, formatDate } from "~/utils/api";

interface OrderDetail {
  id: number;
  order_no: string;
  elder_name: string;
  elder_id_card: string;
  room_no: string;
  nursing_level: string;
  status: string;
  status_display: string;
  version: number;
  source: string;
  batch_no: string | null;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  return_reason: string;
  exception_desc: string;
  meal_arrangement: any;
  dietary_restriction: any;
  satisfaction_followup: any;
  evidences: any[];
  operation_logs: any[];
  offline_ledgers: any[];
  can_submit: boolean;
  can_audit_pass: boolean;
  can_audit_reject: boolean;
  can_verify_pass: boolean;
  can_verify_reject: boolean;
  can_correct: boolean;
  can_edit: boolean;
  can_archive: boolean;
}

export default function OrderDetailPage() {
  const params = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("basic");
  const [showCorrectModal, setShowCorrectModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectType, setRejectType] = useState<"audit" | "verify">("audit");
  const [remark, setRemark] = useState("");
  const [correctForm, setCorrectForm] = useState({
    remark: "",
    breakfast: "",
    lunch: "",
    dinner: "",
    extra_meal: "",
    dietary_requirements: "",
    allergy_items: "",
    taboo_items: "",
  });

  const orderId = params.id;

  const fetchDetail = async () => {
    if (!orderId) return;
    setLoading(true);
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`http://localhost:8006/api/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setOrder(data);
        if (data.meal_arrangement) {
          setCorrectForm((prev) => ({
            ...prev,
            breakfast: data.meal_arrangement.breakfast,
            lunch: data.meal_arrangement.lunch,
            dinner: data.meal_arrangement.dinner,
            extra_meal: data.meal_arrangement.extra_meal,
            dietary_requirements: data.meal_arrangement.dietary_requirements,
          }));
        }
        if (data.dietary_restriction) {
          setCorrectForm((prev) => ({
            ...prev,
            allergy_items: data.dietary_restriction.allergy_items,
            taboo_items: data.dietary_restriction.taboo_items,
          }));
        }
      }
    } catch (error) {
      console.error("获取详情失败:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [orderId]);

  const handleSubmit = async () => {
    if (!order || !confirm("确定要提交此服务单吗？")) return;
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`http://localhost:8006/api/orders/${order.id}/submit`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        alert("提交成功");
        fetchDetail();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.detail || "提交失败");
      }
    } catch (error) {
      alert("提交失败");
    }
  };

  const handleAuditPass = async () => {
    if (!order || !confirm("确定要审核通过此服务单吗？")) return;
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`http://localhost:8006/api/orders/${order.id}/audit-pass`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ remark: "" }),
      });
      if (res.ok) {
        alert("审核通过");
        fetchDetail();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.detail || "操作失败");
      }
    } catch (error) {
      alert("操作失败");
    }
  };

  const handleAuditReject = () => {
    setRejectType("audit");
    setRemark("");
    setShowRejectModal(true);
  };

  const handleVerifyPass = async () => {
    if (!order || !confirm("确定要复核通过此服务单吗？")) return;
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`http://localhost:8006/api/orders/${order.id}/verify-pass`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ remark: "" }),
      });
      if (res.ok) {
        alert("复核通过，已归档");
        fetchDetail();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.detail || "操作失败");
      }
    } catch (error) {
      alert("操作失败");
    }
  };

  const handleVerifyReject = () => {
    setRejectType("verify");
    setRemark("");
    setShowRejectModal(true);
  };

  const handleRejectConfirm = async () => {
    if (!order || !remark.trim()) {
      alert("请填写退回原因");
      return;
    }
    const token = localStorage.getItem("token");
    const url =
      rejectType === "audit"
        ? `http://localhost:8006/api/orders/${order.id}/audit-reject`
        : `http://localhost:8006/api/orders/${order.id}/verify-reject`;

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ remark }),
      });
      if (res.ok) {
        alert("退回成功");
        setShowRejectModal(false);
        fetchDetail();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.detail || "操作失败");
      }
    } catch (error) {
      alert("操作失败");
    }
  };

  const handleCorrect = async () => {
    if (!order || !correctForm.remark.trim()) {
      alert("请填写补正说明");
      return;
    }
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`http://localhost:8006/api/orders/${order.id}/correct`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(correctForm),
      });
      if (res.ok) {
        alert("补正提交成功");
        setShowCorrectModal(false);
        fetchDetail();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.detail || "操作失败");
      }
    } catch (error) {
      alert("操作失败");
    }
  };

  const handleEdit = () => {
    navigate(`/orders/${orderId}/edit`);
  };

  const getCheckStatusBadge = (status: string) => {
    const statusMap: Record<string, string> = {
      not_started: "badge-default",
      in_progress: "badge-warning",
      passed: "badge-success",
      failed: "badge-danger",
    };
    return statusMap[status] || "badge-default";
  };

  if (loading) {
    return <div style={{ textAlign: "center", padding: "40px" }}>加载中...</div>;
  }

  if (!order) {
    return <div style={{ textAlign: "center", padding: "40px" }}>未找到服务单</div>;
  }

  const tabs = [
    { key: "basic", label: "基本信息" },
    { key: "meal", label: "餐食安排" },
    { key: "dietary", label: "禁忌校验" },
    { key: "satisfaction", label: "满意回访" },
    { key: "evidence", label: "证据材料" },
    { key: "ledger", label: "线下台账" },
    { key: "logs", label: "操作记录" },
  ];

  return (
    <div>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <h2 style={{ fontSize: "18px" }}>服务单详情</h2>
            <span
              className="status-tag"
              style={{
                backgroundColor: STATUS_COLORS[order.status] || "#6b7280",
                fontSize: "13px",
                padding: "4px 10px",
              }}
            >
              {order.status_display}
            </span>
            <span className="badge badge-info">版本 v{order.version}</span>
          </div>
          <div>
            <button className="btn btn-default" onClick={() => navigate(-1)}>
              返回列表
            </button>
            {order.can_edit && (
              <button className="btn btn-primary" onClick={handleEdit}>
                编辑
              </button>
            )}
            {order.can_submit && (
              <button className="btn btn-success" onClick={handleSubmit}>
                提交
              </button>
            )}
            {order.can_audit_pass && (
              <button className="btn btn-success" onClick={handleAuditPass}>
                审核通过
              </button>
            )}
            {order.can_audit_reject && (
              <button className="btn btn-danger" onClick={handleAuditReject}>
                审核退回
              </button>
            )}
            {order.can_verify_pass && (
              <button className="btn btn-success" onClick={handleVerifyPass}>
                复核通过
              </button>
            )}
            {order.can_verify_reject && (
              <button className="btn btn-danger" onClick={handleVerifyReject}>
                复核退回
              </button>
            )}
            {order.can_correct && (
              <button className="btn btn-warning" onClick={() => setShowCorrectModal(true)}>
                补正
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          {tabs.map((tab) => (
            <div
              key={tab.key}
              className={`tab-item ${activeTab === tab.key ? "active" : ""}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </div>
          ))}
        </div>

        {activeTab === "basic" && (
          <div className="detail-section">
            <div className="detail-section-title">基本信息</div>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">服务单号：</span>
                <span className="detail-value">{order.order_no}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">老人姓名：</span>
                <span className="detail-value">{order.elder_name}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">身份证号：</span>
                <span className="detail-value">{order.elder_id_card}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">房间号：</span>
                <span className="detail-value">{order.room_no}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">护理等级：</span>
                <span className="detail-value">{order.nursing_level}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">来源：</span>
                <span className="detail-value">{order.source}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">批次号：</span>
                <span className="detail-value">{order.batch_no || "-"}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">创建人：</span>
                <span className="detail-value">{order.created_by}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">创建时间：</span>
                <span className="detail-value">{formatDateTime(order.created_at)}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">更新人：</span>
                <span className="detail-value">{order.updated_by}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">更新时间：</span>
                <span className="detail-value">{formatDateTime(order.updated_at)}</span>
              </div>
            </div>

            {order.return_reason && (
              <>
                <div className="detail-section-title" style={{ marginTop: "20px" }}>
                  退回原因
                </div>
                <div style={{ background: "#fef2f2", padding: "12px", borderRadius: "4px", color: "#dc2626" }}>
                  {order.return_reason}
                </div>
              </>
            )}

            {order.exception_desc && (
              <>
                <div className="detail-section-title" style={{ marginTop: "20px" }}>
                  异常说明
                </div>
                <div style={{ background: "#fffbeb", padding: "12px", borderRadius: "4px", color: "#92400e" }}>
                  {order.exception_desc}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "meal" && order.meal_arrangement && (
          <div className="detail-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div className="detail-section-title" style={{ marginBottom: 0 }}>
                餐食安排
              </div>
              <span className={`badge ${getCheckStatusBadge(order.meal_arrangement.check_status)}`}>
                {CHECK_STATUS[order.meal_arrangement.check_status as keyof typeof CHECK_STATUS]}
              </span>
            </div>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">早餐：</span>
                <span className="detail-value">{order.meal_arrangement.breakfast}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">午餐：</span>
                <span className="detail-value">{order.meal_arrangement.lunch}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">晚餐：</span>
                <span className="detail-value">{order.meal_arrangement.dinner}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">加餐：</span>
                <span className="detail-value">{order.meal_arrangement.extra_meal || "-"}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">开始日期：</span>
                <span className="detail-value">{formatDate(order.meal_arrangement.start_date)}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">结束日期：</span>
                <span className="detail-value">{formatDate(order.meal_arrangement.end_date)}</span>
              </div>
              <div className="detail-item" style={{ gridColumn: "span 2" }}>
                <span className="detail-label">饮食要求：</span>
                <span className="detail-value">{order.meal_arrangement.dietary_requirements || "-"}</span>
              </div>
              {order.meal_arrangement.check_remark && (
                <div className="detail-item" style={{ gridColumn: "span 2" }}>
                  <span className="detail-label">校验备注：</span>
                  <span className="detail-value">{order.meal_arrangement.check_remark}</span>
                </div>
              )}
              {order.meal_arrangement.checked_by && (
                <div className="detail-item">
                  <span className="detail-label">校验人：</span>
                  <span className="detail-value">{order.meal_arrangement.checked_by}</span>
                </div>
              )}
              {order.meal_arrangement.checked_at && (
                <div className="detail-item">
                  <span className="detail-label">校验时间：</span>
                  <span className="detail-value">{formatDateTime(order.meal_arrangement.checked_at)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "dietary" && order.dietary_restriction && (
          <div className="detail-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div className="detail-section-title" style={{ marginBottom: 0 }}>
                禁忌校验
              </div>
              <span className={`badge ${getCheckStatusBadge(order.dietary_restriction.check_status)}`}>
                {CHECK_STATUS[order.dietary_restriction.check_status as keyof typeof CHECK_STATUS]}
              </span>
            </div>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">是否过敏：</span>
                <span className="detail-value">
                  {order.dietary_restriction.has_allergy ? "是" : "否"}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">过敏源：</span>
                <span className="detail-value">{order.dietary_restriction.allergy_items || "-"}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">饮食禁忌：</span>
                <span className="detail-value">
                  {order.dietary_restriction.has_diet_taboo ? "是" : "否"}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">禁忌事项：</span>
                <span className="detail-value">{order.dietary_restriction.taboo_items || "-"}</span>
              </div>
              <div className="detail-item" style={{ gridColumn: "span 2" }}>
                <span className="detail-label">慢性病：</span>
                <span className="detail-value">{order.dietary_restriction.chronic_disease || "-"}</span>
              </div>
              {order.dietary_restriction.check_result && (
                <div className="detail-item" style={{ gridColumn: "span 2" }}>
                  <span className="detail-label">校验结果：</span>
                  <span className="detail-value">{order.dietary_restriction.check_result}</span>
                </div>
              )}
              {order.dietary_restriction.check_remark && (
                <div className="detail-item" style={{ gridColumn: "span 2" }}>
                  <span className="detail-label">校验备注：</span>
                  <span className="detail-value">{order.dietary_restriction.check_remark}</span>
                </div>
              )}
              {order.dietary_restriction.checked_by && (
                <div className="detail-item">
                  <span className="detail-label">校验人：</span>
                  <span className="detail-value">{order.dietary_restriction.checked_by}</span>
                </div>
              )}
              {order.dietary_restriction.checked_at && (
                <div className="detail-item">
                  <span className="detail-label">校验时间：</span>
                  <span className="detail-value">{formatDateTime(order.dietary_restriction.checked_at)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "satisfaction" && order.satisfaction_followup && (
          <div className="detail-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div className="detail-section-title" style={{ marginBottom: 0 }}>
                满意回访
              </div>
              <span className={`badge ${getCheckStatusBadge(order.satisfaction_followup.check_status)}`}>
                {CHECK_STATUS[order.satisfaction_followup.check_status as keyof typeof CHECK_STATUS]}
              </span>
            </div>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">回访日期：</span>
                <span className="detail-value">
                  {order.satisfaction_followup.followup_date
                    ? formatDate(order.satisfaction_followup.followup_date)
                    : "-"}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">满意度：</span>
                <span className="detail-value">{order.satisfaction_followup.satisfaction_level || "-"}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">回访人：</span>
                <span className="detail-value">{order.satisfaction_followup.followup_by || "-"}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">回访时间：</span>
                <span className="detail-value">
                  {order.satisfaction_followup.followup_at
                    ? formatDateTime(order.satisfaction_followup.followup_at)
                    : "-"}
                </span>
              </div>
              <div className="detail-item" style={{ gridColumn: "span 2" }}>
                <span className="detail-label">回访内容：</span>
                <span className="detail-value">{order.satisfaction_followup.followup_content || "-"}</span>
              </div>
              <div className="detail-item" style={{ gridColumn: "span 2" }}>
                <span className="detail-label">存在问题：</span>
                <span className="detail-value">{order.satisfaction_followup.problems || "-"}</span>
              </div>
              <div className="detail-item" style={{ gridColumn: "span 2" }}>
                <span className="detail-label">改进措施：</span>
                <span className="detail-value">{order.satisfaction_followup.improvement_measures || "-"}</span>
              </div>
            </div>
          </div>
        )}

        {activeTab === "evidence" && (
          <div className="detail-section">
            <div className="detail-section-title">证据材料</div>
            {order.evidences.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", color: "#9ca3af" }}>
                暂无证据材料
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>证据类型</th>
                    <th>标题</th>
                    <th>文件名</th>
                    <th>上传人</th>
                    <th>上传时间</th>
                    <th>备注</th>
                  </tr>
                </thead>
                <tbody>
                  {order.evidences.map((ev) => (
                    <tr key={ev.id}>
                      <td>{ev.evidence_type_display}</td>
                      <td>{ev.title}</td>
                      <td>{ev.file_name}</td>
                      <td>{ev.uploaded_by}</td>
                      <td>{formatDateTime(ev.uploaded_at)}</td>
                      <td>{ev.remark || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === "ledger" && (
          <div className="detail-section">
            <div className="detail-section-title">线下台账</div>
            {order.offline_ledgers.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", color: "#9ca3af" }}>
                暂无线下台账记录
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>来源</th>
                    <th>原始内容</th>
                    <th>差异说明</th>
                    <th>是否重复</th>
                    <th>创建时间</th>
                  </tr>
                </thead>
                <tbody>
                  {order.offline_ledgers.map((ledger) => (
                    <tr key={ledger.id}>
                      <td>{ledger.source}</td>
                      <td style={{ maxWidth: "300px" }}>{ledger.original_content}</td>
                      <td>{ledger.difference || "-"}</td>
                      <td>
                        {ledger.is_duplicate ? (
                          <span className="badge badge-danger">是 ({ledger.duplicate_order_no})</span>
                        ) : (
                          <span className="badge badge-success">否</span>
                        )}
                      </td>
                      <td>{formatDateTime(ledger.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === "logs" && (
          <div className="detail-section">
            <div className="detail-section-title">操作记录</div>
            {order.operation_logs.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", color: "#9ca3af" }}>
                暂无操作记录
              </div>
            ) : (
              <ul className="timeline">
                {order.operation_logs.map((log) => (
                  <li key={log.id} className="timeline-item">
                    <div className="timeline-title">
                      {log.operation_type_display}
                      {log.from_status && log.to_status && (
                        <span style={{ marginLeft: "8px", fontSize: "12px", color: "#9ca3af" }}>
                          {ORDER_STATUS[log.from_status as keyof typeof ORDER_STATUS]} → {ORDER_STATUS[log.to_status as keyof typeof ORDER_STATUS]}
                        </span>
                      )}
                    </div>
                    <div className="timeline-time">
                      {log.operator} · {formatDateTime(log.operated_at)}
                    </div>
                    <div className="timeline-desc">{log.operation_desc}</div>
                    {log.remark && (
                      <div className="timeline-desc" style={{ color: "#6b7280", marginTop: "4px" }}>
                        备注：{log.remark}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {showRejectModal && (
        <div className="modal-overlay" onClick={() => setShowRejectModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                {rejectType === "audit" ? "审核退回" : "复核退回"}
              </div>
              <button className="modal-close" onClick={() => setShowRejectModal(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">退回原因</label>
                <textarea
                  className="form-textarea"
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="请填写退回原因"
                  rows={4}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowRejectModal(false)}>
                取消
              </button>
              <button className="btn btn-danger" onClick={handleRejectConfirm}>
                确认退回
              </button>
            </div>
          </div>
        </div>
      )}

      {showCorrectModal && (
        <div className="modal-overlay" onClick={() => setShowCorrectModal(false)}>
          <div className="modal" style={{ width: "600px" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">补正服务单</div>
              <button className="modal-close" onClick={() => setShowCorrectModal(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">补正说明 *</label>
                <textarea
                  className="form-textarea"
                  value={correctForm.remark}
                  onChange={(e) => setCorrectForm({ ...correctForm, remark: e.target.value })}
                  placeholder="请填写补正说明"
                  rows={3}
                />
              </div>
              <div className="detail-section-title" style={{ fontSize: "14px", marginBottom: "12px" }}>
                餐食安排
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">早餐</label>
                  <input
                    type="text"
                    className="form-input"
                    value={correctForm.breakfast}
                    onChange={(e) => setCorrectForm({ ...correctForm, breakfast: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">午餐</label>
                  <input
                    type="text"
                    className="form-input"
                    value={correctForm.lunch}
                    onChange={(e) => setCorrectForm({ ...correctForm, lunch: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">晚餐</label>
                  <input
                    type="text"
                    className="form-input"
                    value={correctForm.dinner}
                    onChange={(e) => setCorrectForm({ ...correctForm, dinner: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">加餐</label>
                  <input
                    type="text"
                    className="form-input"
                    value={correctForm.extra_meal}
                    onChange={(e) => setCorrectForm({ ...correctForm, extra_meal: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">饮食要求</label>
                <input
                  type="text"
                  className="form-input"
                  value={correctForm.dietary_requirements}
                  onChange={(e) => setCorrectForm({ ...correctForm, dietary_requirements: e.target.value })}
                />
              </div>
              <div className="detail-section-title" style={{ fontSize: "14px", marginBottom: "12px", marginTop: "16px" }}>
                禁忌信息
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">过敏源</label>
                  <input
                    type="text"
                    className="form-input"
                    value={correctForm.allergy_items}
                    onChange={(e) => setCorrectForm({ ...correctForm, allergy_items: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">禁忌事项</label>
                  <input
                    type="text"
                    className="form-input"
                    value={correctForm.taboo_items}
                    onChange={(e) => setCorrectForm({ ...correctForm, taboo_items: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowCorrectModal(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleCorrect}>
                提交补正
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
