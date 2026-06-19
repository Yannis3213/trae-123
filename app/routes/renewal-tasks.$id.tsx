import { useState, useEffect } from "react";
import { useNavigate, useParams } from "@remix-run/react";
import { useAuth } from "../utils/auth";
import { fetchRenewalTask, changeTaskStatus, updateRenewalTask } from "../utils/api";
import { STATUS_CONFIG, PRIORITY_CONFIG, RENEWAL_TYPE_CONFIG, ROLE_CONFIG, getStatusActions } from "../utils/constants";

export default function RenewalTaskDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [task, setTask] = useState(null);
  const [auditTrail, setAuditTrail] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("info");
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [processForm, setProcessForm] = useState({ processing_result: "", discount_approved: false, discount_amount: 0, payment_confirmed: false, payment_amount: 0, comment: "" });
  const [correctForm, setCorrectForm] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    loadTask();
  }, [id]);

  async function loadTask() {
    setLoading(true);
    try {
      const data = await fetchRenewalTask(id);
      setTask(data.task);
      setAuditTrail(data.auditTrail || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleStatusAction(action) {
    if (action === "退回") {
      setShowReturnModal(true);
      return;
    }
    if (action === "完成处理") {
      setShowProcessModal(true);
      return;
    }
    try {
      await changeTaskStatus(id, action);
      loadTask();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReturn() {
    if (!returnReason.trim()) {
      setError("请填写退回原因");
      return;
    }
    try {
      await changeTaskStatus(id, "退回", { return_reason: returnReason, comment: returnReason });
      setShowReturnModal(false);
      setReturnReason("");
      loadTask();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleProcessSubmit() {
    try {
      await updateRenewalTask(id, processForm);
      await changeTaskStatus(id, "完成处理", { comment: processForm.comment });
      setShowProcessModal(false);
      loadTask();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCorrect() {
    if (!correctForm) return;
    try {
      await updateRenewalTask(id, correctForm);
      setCorrectForm(null);
      loadTask();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="empty-state"><p>加载中...</p></div>;
  if (!task) return <div className="empty-state"><p>续费任务不存在</p></div>;

  const allowedActions = getStatusActions(task.status, user?.role);
  const canProcess = ROLE_CONFIG[user?.role]?.canProcess;
  const canReview = ROLE_CONFIG[user?.role]?.canReview;
  const canCorrect = ROLE_CONFIG[user?.role]?.canCorrect;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ display: "flex", alignItems: "center", gap: 12 }}>
            续费任务 #{task.id}
            <span className="status-tag" style={{ color: STATUS_CONFIG[task.status]?.color, background: STATUS_CONFIG[task.status]?.bgColor, fontSize: 14 }}>
              {task.status}
            </span>
          </h1>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
            版本 v{task.version} · 创建于 {task.created_at} · 更新于 {task.updated_at}
          </p>
        </div>
        <button className="btn" onClick={() => navigate("/renewal-tasks")}>← 返回列表</button>
      </div>

      {error && <div className="login-error">{error}</div>}

      {allowedActions.length > 0 && (
        <div className="card">
          <div className="card-title">操作</div>
          <div className="actions-bar">
            {allowedActions.map((action) => {
              let btnClass = "btn";
              if (action === "接单处理") btnClass = "btn btn-primary";
              else if (action === "复核通过") btnClass = "btn btn-success";
              else if (action === "退回") btnClass = "btn btn-danger";
              else if (action === "完成处理") btnClass = "btn btn-primary";
              else if (action === "补正") btnClass = "btn btn-warning";
              return (
                <button key={action} className={btnClass} onClick={() => handleStatusAction(action)}>
                  {action}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="tabs">
        <button className={activeTab === "info" ? "active" : ""} onClick={() => setActiveTab("info")}>基本信息</button>
        <button className={activeTab === "process" ? "active" : ""} onClick={() => setActiveTab("process")}>处理结果</button>
        <button className={activeTab === "attachments" ? "active" : ""} onClick={() => setActiveTab("attachments")}>附件</button>
        <button className={activeTab === "audit" ? "active" : ""} onClick={() => setActiveTab("audit")}>审计轨迹（续费任务）</button>
      </div>

      {activeTab === "info" && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div className="card-title" style={{ margin: 0 }}>续费任务详情</div>
            {canCorrect && task.status === "待派发" && correctForm === null && (
              <button className="btn btn-sm btn-warning" onClick={() => setCorrectForm({
                member_name: task.member_name, member_phone: task.member_phone || "",
                member_id: task.member_id || "", membership_type: task.membership_type || "",
                expiry_date: task.expiry_date || "", priority: task.priority,
                deadline: task.deadline || "",
              })}>补正</button>
            )}
          </div>

          {correctForm ? (
            <div>
              <div className="form-row">
                <div className="form-group">
                  <label>会员姓名</label>
                  <input value={correctForm.member_name} onChange={(e) => setCorrectForm({ ...correctForm, member_name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>会员编号</label>
                  <input value={correctForm.member_id} onChange={(e) => setCorrectForm({ ...correctForm, member_id: e.target.value })} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>手机号</label>
                  <input value={correctForm.member_phone} onChange={(e) => setCorrectForm({ ...correctForm, member_phone: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>会籍类型</label>
                  <select value={correctForm.membership_type} onChange={(e) => setCorrectForm({ ...correctForm, membership_type: e.target.value })}>
                    <option value="年卡">年卡</option>
                    <option value="季卡">季卡</option>
                    <option value="月卡">月卡</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>到期日</label>
                  <input type="date" value={correctForm.expiry_date} onChange={(e) => setCorrectForm({ ...correctForm, expiry_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>优先级</label>
                  <select value={correctForm.priority} onChange={(e) => setCorrectForm({ ...correctForm, priority: e.target.value })}>
                    <option value="高">高</option>
                    <option value="中">中</option>
                    <option value="低">低</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>截止时间</label>
                <input type="date" value={correctForm.deadline} onChange={(e) => setCorrectForm({ ...correctForm, deadline: e.target.value })} />
              </div>
              <div className="actions-bar">
                <button className="btn" onClick={() => setCorrectForm(null)}>取消</button>
                <button className="btn btn-primary" onClick={handleCorrect}>保存补正</button>
              </div>
            </div>
          ) : (
            <div className="detail-grid">
              <div className="detail-item"><span className="detail-label">会员姓名</span><span className="detail-value">{task.member_name}</span></div>
              <div className="detail-item"><span className="detail-label">会员编号</span><span className="detail-value">{task.member_id || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">手机号</span><span className="detail-value">{task.member_phone || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">会籍类型</span><span className="detail-value">{task.membership_type || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">到期日</span><span className="detail-value">{task.expiry_date || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">续费类型</span><span className="detail-value">
                <span className="tag" style={{ color: RENEWAL_TYPE_CONFIG[task.renewal_type]?.color, background: RENEWAL_TYPE_CONFIG[task.renewal_type]?.bgColor }}>
                  {RENEWAL_TYPE_CONFIG[task.renewal_type]?.label || task.renewal_type}
                </span>
              </span></div>
              <div className="detail-item"><span className="detail-label">状态</span><span className="detail-value">
                <span className="status-tag" style={{ color: STATUS_CONFIG[task.status]?.color, background: STATUS_CONFIG[task.status]?.bgColor }}>{task.status}</span>
              </span></div>
              <div className="detail-item"><span className="detail-label">优先级</span><span className="detail-value">
                <span className="tag" style={{ color: PRIORITY_CONFIG[task.priority]?.color, background: PRIORITY_CONFIG[task.priority]?.bgColor }}>{task.priority}</span>
              </span></div>
              <div className="detail-item"><span className="detail-label">责任人</span><span className="detail-value">{task.responsible_person || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">当前处理人</span><span className="detail-value">{task.current_handler_name || task.current_handler || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">截止时间</span><span className="detail-value">{task.deadline || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">来源</span><span className="detail-value">{task.source || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">批次号</span><span className="detail-value">{task.batch_id || "-"}</span></div>
              <div className="detail-item"><span className="detail-label">创建人</span><span className="detail-value">{task.created_by_name || "-"}</span></div>
              <div className="detail-item" style={{ gridColumn: "1 / -1" }}>
                <span className="detail-label">异常标签</span>
                <span className="detail-value">
                  {(task.exception_tags || []).length > 0
                    ? task.exception_tags.map((tag, i) => <span key={i} className="exception-tag">{tag}</span>)
                    : "-"}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "process" && (
        <div className="card">
          <div className="card-title">处理结果</div>
          <div className="detail-grid">
            <div className="detail-item"><span className="detail-label">处理结果</span><span className="detail-value">{task.processing_result || "-"}</span></div>
            <div className="detail-item"><span className="detail-label">优惠审批</span><span className="detail-value">{task.discount_approved ? `已批准 ¥${task.discount_amount}` : "未批准"}</span></div>
            <div className="detail-item"><span className="detail-label">支付确认</span><span className="detail-value">{task.payment_confirmed ? `已确认 ¥${task.payment_amount}` : "未确认"}</span></div>
            <div className="detail-item"><span className="detail-label">退回原因</span><span className="detail-value" style={{ color: task.return_reason ? "var(--danger)" : "inherit" }}>{task.return_reason || "-"}</span></div>
          </div>
        </div>
      )}

      {activeTab === "attachments" && (
        <div className="card">
          <div className="card-title">附件</div>
          {(task.attachments || []).length === 0 ? (
            <div className="empty-state"><p>暂无附件</p></div>
          ) : (
            <ul style={{ listStyle: "none" }}>
              {(task.attachments || []).map((att, i) => (
                <li key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--border)", fontSize: 13 }}>
                  📎 {typeof att === "string" ? att : att.name || JSON.stringify(att)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === "audit" && (
        <div className="card">
          <div className="card-title">审计轨迹（续费任务）</div>
          {auditTrail.length === 0 ? (
            <div className="empty-state"><p>暂无审计记录</p></div>
          ) : (
            <div className="audit-timeline">
              {auditTrail.map((item) => (
                <div key={item.id} className="audit-item">
                  <div className="audit-action">{item.action}</div>
                  <div className="audit-meta">
                    {item.operator_name || item.operator_role || "系统"} ·
                    {item.from_status && <span> {item.from_status} → {item.to_status} ·</span>}
                    {" "}{item.created_at}
                  </div>
                  {item.comment && <div className="audit-comment">{item.comment}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showReturnModal && (
        <div className="modal-overlay" onClick={() => setShowReturnModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>退回续费任务</h3>
            <div className="form-group">
              <label>退回原因 *</label>
              <textarea rows={3} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="请填写退回原因" />
            </div>
            <div className="actions-bar">
              <button className="btn" onClick={() => setShowReturnModal(false)}>取消</button>
              <button className="btn btn-danger" onClick={handleReturn}>确认退回</button>
            </div>
          </div>
        </div>
      )}

      {showProcessModal && (
        <div className="modal-overlay" onClick={() => setShowProcessModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 600 }}>
            <h3>处理续费任务</h3>
            <div className="form-group">
              <label>处理结果</label>
              <textarea rows={2} value={processForm.processing_result} onChange={(e) => setProcessForm({ ...processForm, processing_result: e.target.value })} />
            </div>
            {task.renewal_type === "优惠" && (
              <div className="form-row">
                <div className="form-group">
                  <label>优惠审批</label>
                  <select value={processForm.discount_approved ? "1" : "0"} onChange={(e) => setProcessForm({ ...processForm, discount_approved: e.target.value === "1" })}>
                    <option value="0">未批准</option>
                    <option value="1">已批准</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>优惠金额</label>
                  <input type="number" value={processForm.discount_amount} onChange={(e) => setProcessForm({ ...processForm, discount_amount: parseFloat(e.target.value) || 0 })} />
                </div>
              </div>
            )}
            {task.renewal_type === "支付回写" && (
              <div className="form-row">
                <div className="form-group">
                  <label>支付确认</label>
                  <select value={processForm.payment_confirmed ? "1" : "0"} onChange={(e) => setProcessForm({ ...processForm, payment_confirmed: e.target.value === "1" })}>
                    <option value="0">未确认</option>
                    <option value="1">已确认</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>支付金额</label>
                  <input type="number" value={processForm.payment_amount} onChange={(e) => setProcessForm({ ...processForm, payment_amount: parseFloat(e.target.value) || 0 })} />
                </div>
              </div>
            )}
            <div className="form-group">
              <label>备注</label>
              <textarea rows={2} value={processForm.comment} onChange={(e) => setProcessForm({ ...processForm, comment: e.target.value })} />
            </div>
            <div className="actions-bar">
              <button className="btn" onClick={() => setShowProcessModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleProcessSubmit}>提交</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
