import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { Form, Link, useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import { useState } from "react";
import { apiRequest, type InspectionOrder, type InspectionOrderDetailResponse, type LoginResponse, type Permissions, type SourceModule } from "~/api";
import { requireUserSession } from "~/session.server";

export const meta: MetaFunction = () => {
  return [
    { title: "巡检单详情 - 冷链物流仓温控巡检单系统" },
  ];
};

interface LoaderData {
  order: InspectionOrder;
  permissions: Permissions;
  user: LoginResponse["user"];
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { token, user } = await requireUserSession(request);
  const id = params.id as string;
  const data = await apiRequest<InspectionOrderDetailResponse>(`/inspection/${id}`, token);
  return json({ order: data.order, permissions: data.permissions, user });
}

interface ActionData {
  success?: boolean;
  error?: string;
}

export async function action({ request, params }: ActionFunctionArgs) {
  const { token } = await requireUserSession(request);
  const id = params.id;
  const formData = await request.formData();
  const actionType = String(formData.get("action") || "");

  try {
    if (actionType === "updateStatus") {
      const status = String(formData.get("status") || "");
      const remark = formData.get("remark") ? String(formData.get("remark")) : undefined;
      const evidenceUrl = formData.get("evidenceUrl") ? String(formData.get("evidenceUrl")) : undefined;
      const abnormalReason = formData.get("abnormalReason") ? String(formData.get("abnormalReason")) : undefined;
      const sourceModule = formData.get("sourceModule") ? String(formData.get("sourceModule")) : undefined;

      await apiRequest(`/inspection/${id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ status, remark, evidenceUrl, abnormalReason, sourceModule }),
      });
      return json({ success: true, message: "状态变更成功" });
    }

    if (actionType === "updateMatching") {
      const matched = formData.get("matched") === "true";
      const sourceModule = String(formData.get("sourceModule") || "");
      const evidenceUrl = formData.get("evidenceUrl") ? String(formData.get("evidenceUrl")) : undefined;
      const abnormalReason = formData.get("abnormalReason") ? String(formData.get("abnormalReason")) : undefined;

      await apiRequest(`/inspection/${id}/matching`, token, {
        method: "PATCH",
        body: JSON.stringify({ matched, sourceModule, evidenceUrl, abnormalReason }),
      });
      return json({ success: true, message: `${sourceModule}核对状态已更新` });
    }

    if (actionType === "correction") {
      const correctionNote = String(formData.get("correctionNote") || "");
      const evidenceUrlsRaw = formData.get("evidenceUrls") ? String(formData.get("evidenceUrls")) : "";
      const abnormalReason = formData.get("abnormalReason") ? String(formData.get("abnormalReason")) : undefined;
      const evidenceUrls = evidenceUrlsRaw
        ? evidenceUrlsRaw.split("\n").map((u) => u.trim()).filter(Boolean)
        : undefined;

      await apiRequest(`/inspection/${id}/correction`, token, {
        method: "PATCH",
        body: JSON.stringify({ correctionNote, evidenceUrls, abnormalReason }),
      });
      return json({ success: true, message: "补正提交成功，已重新进入待审核" });
    }

    return json({ error: "未知的操作类型" }, { status: 400 });
  } catch (err: any) {
    const status = err.status || 400;
    let message = err.message || "操作失败";
    if (status === 403) {
      message = `权限不足：${message}`;
    } else if (status === 400) {
      message = `操作无法执行：${message}`;
    }
    return json({ error: message }, { status: status >= 400 ? status : 400 });
  }
}

function getStatusTag(status: string) {
  const map: Record<string, string> = {
    "待审核": "tag-reviewing",
    "退回补正": "tag-correction",
    "审核通过": "tag-passed",
    "已同步": "tag-synced",
  };
  return map[status] || "tag-pending";
}

function getWarningTag(level: string) {
  const map: Record<string, string> = {
    "正常": "tag-warning-normal",
    "临期": "tag-warning-near",
    "逾期": "tag-warning-overdue",
  };
  return map[level] || "tag-warning-normal";
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface MatchingModuleProps {
  title: string;
  sourceModule: SourceModule;
  matched: boolean;
  attachments: any[];
  orderId: string;
  disabled?: boolean;
}

function MatchingModule({ title, sourceModule, matched, attachments, disabled }: MatchingModuleProps) {
  const submit = useSubmit();
  const [showForm, setShowForm] = useState(false);
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [abnormalReason, setAbnormalReason] = useState("");

  const handleSubmit = (e: React.FormEvent, isMatched: boolean) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append("action", "updateMatching");
    formData.append("matched", String(isMatched));
    formData.append("sourceModule", sourceModule);
    if (evidenceUrl) formData.append("evidenceUrl", evidenceUrl);
    if (abnormalReason) formData.append("abnormalReason", abnormalReason);
    submit(formData, { method: "post" });
    setShowForm(false);
    setEvidenceUrl("");
    setAbnormalReason("");
  };

  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontWeight: 600, fontSize: 14, color: "#0f172a" }}>{title}</div>
        <span className={`tag ${matched ? "tag-match-yes" : "tag-match-no"}`}>
          {matched ? "已匹配" : "未匹配"}
        </span>
      </div>

      {!showForm ? (
        <div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn btn-success"
              onClick={() => setShowForm(true)}
              disabled={disabled}
            >
              标记已匹配
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setShowForm(true)}
              disabled={disabled}
            >
              标记未匹配
            </button>
          </div>
          {disabled && (
            <div style={{ marginTop: 10, padding: "8px 12px", background: "#f8fafc", borderRadius: 6, fontSize: 12, color: "#64748b", fontStyle: "italic" }}>
              ⓘ 当前岗位无权修改此模块核对状态
            </div>
          )}
        </div>
      ) : (
        <Form method="post" onSubmit={(e) => handleSubmit(e, true)}>
          <input type="hidden" name="action" value="updateMatching" />
          <input type="hidden" name="sourceModule" value={sourceModule} />
          <div className="form-row">
            <label className="label">证据URL（可选）</label>
            <input
              className="input"
              value={evidenceUrl}
              onChange={(e) => setEvidenceUrl(e.target.value)}
              placeholder="请输入证据链接"
            />
          </div>
          <div className="form-row">
            <label className="label">异常原因（可选）</label>
            <input
              className="input"
              value={abnormalReason}
              onChange={(e) => setAbnormalReason(e.target.value)}
              placeholder="请输入异常原因"
            />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="submit"
              className="btn btn-success"
              onClick={(e) => handleSubmit(e, true)}
            >
              确认标记已匹配
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={(e) => handleSubmit(e, false)}
            >
              确认标记未匹配
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setShowForm(false);
                setEvidenceUrl("");
                setAbnormalReason("");
              }}
            >
              取消
            </button>
          </div>
        </Form>
      )}

      {attachments.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 13, color: "#64748b", marginBottom: 8 }}>附件：</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {attachments.map((att: any) => (
              <a
                key={att.id}
                href={att.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  color: "#2563eb",
                  padding: "6px 10px",
                  background: "#f8fafc",
                  borderRadius: 6,
                }}
              >
                <span>📎</span>
                <span>{att.fileName}</span>
                {att.uploadedBy && (
                  <span style={{ color: "#94a3b8", fontSize: 12 }}>· {att.uploadedBy}</span>
                )}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatusModal({
  open,
  onClose,
  title,
  status,
  defaultSourceModule,
  orderId,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  status: string;
  defaultSourceModule?: string;
  orderId: string;
}) {
  const submit = useSubmit();
  const [remark, setRemark] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [sourceModule, setSourceModule] = useState(defaultSourceModule || "");
  const navigation = useNavigation();

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceModule) {
      alert("请选择来源模块");
      return;
    }
    const formData = new FormData();
    formData.append("action", "updateStatus");
    formData.append("status", status);
    formData.append("sourceModule", sourceModule);
    if (remark) formData.append("remark", remark);
    if (evidenceUrl) formData.append("evidenceUrl", evidenceUrl);
    submit(formData, { method: "post" });
    setRemark("");
    setEvidenceUrl("");
    setSourceModule(defaultSourceModule || "");
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ fontWeight: 600 }}>{title}</div>
          <button type="button" className="btn btn-secondary" onClick={onClose} style={{ padding: "4px 10px" }}>
            ✕
          </button>
        </div>
        <Form method="post" onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-row">
              <label className="label">来源模块 <span style={{ color: "#dc2626" }}>*</span></label>
              <select
                className="select"
                value={sourceModule}
                onChange={(e) => setSourceModule(e.target.value)}
                required
              >
                <option value="">请选择来源模块</option>
                <option value="温度巡检">温度巡检</option>
                <option value="偏差处置">偏差处置</option>
                <option value="温控巡检单登记">温控巡检单登记</option>
              </select>
            </div>
            <div className="form-row">
              <label className="label">备注 {status === "审核通过" || status === "退回补正" ? <span style={{ color: "#dc2626" }}>*</span> : ""}</label>
              <textarea
                className="textarea"
                rows={3}
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="请输入备注信息"
                required={status === "审核通过" || status === "退回补正"}
              />
            </div>
            <div className="form-row">
              <label className="label">证据URL（可选）</label>
              <input
                className="input"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="请输入证据链接"
              />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>取消</button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={navigation.state === "submitting"}
            >
              确认提交
            </button>
          </div>
        </Form>
      </div>
    </div>
  );
}

export default function OrderDetail() {
  const { order, user } = useLoaderData<LoaderData>();
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const submit = useSubmit();

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [correctionNote, setCorrectionNote] = useState("");
  const [evidenceUrls, setEvidenceUrls] = useState("");
  const [abnormalReason, setAbnormalReason] = useState("");
  const [alertMsg, setAlertMsg] = useState<string | null>(null);

  const isWarehouseKeeper = user.role === "warehouse_keeper";
  const isTemperatureSupervisor = user.role === "temperature_supervisor";
  const isWarehouseManager = user.role === "warehouse_manager";

  function canEditMatching(sourceModule: string): boolean {
    return permissions.editableMatchingModules.includes(sourceModule);
  }

  const canApprove = permissions.availableStatusActions.some(a => a.targetStatus === "审核通过");
  const canReject = permissions.availableStatusActions.some(a => a.targetStatus === "退回补正");
  const canSync = permissions.availableStatusActions.some(a => a.targetStatus === "已同步");
  const canSubmitCorrection = permissions.canSubmitCorrection;

  const tempAttachments = order.attachments.filter((a) => a.sourceModule === "温度巡检");
  const deviationAttachments = order.attachments.filter((a) => a.sourceModule === "偏差处置");
  const registrationAttachments = order.attachments.filter((a) => a.sourceModule === "温控巡检单登记");

  const handleApprove = () => {
    if (!order.hasEvidence) {
      setAlertMsg("请先补充证据后再进行审核通过操作");
      setTimeout(() => setAlertMsg(null), 3000);
      return;
    }
    setApproveModalOpen(true);
  };

  const handleSync = () => {
    if (order.hasStatusConflict) {
      setAlertMsg("三方数据存在冲突，请先完成核对后再归档同步");
      setTimeout(() => setAlertMsg(null), 3000);
      return;
    }
    setSyncModalOpen(true);
  };

  const handleCorrectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append("action", "correction");
    formData.append("correctionNote", correctionNote);
    if (evidenceUrls) formData.append("evidenceUrls", evidenceUrls);
    if (abnormalReason) formData.append("abnormalReason", abnormalReason);
    submit(formData, { method: "post" });
    setCorrectionNote("");
    setEvidenceUrls("");
    setAbnormalReason("");
  };

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: 24 }}>
      {actionData?.error && (
        <div className="alert alert-error">{actionData.error}</div>
      )}
      {actionData?.success && (
        <div className="alert alert-success">{actionData.message || "操作成功"}</div>
      )}
      {alertMsg && (
        <div className="alert alert-error">{alertMsg}</div>
      )}

      {order.hasStatusConflict && (
        <div className="alert alert-error">
          ⚠️ 三方数据存在冲突，请先完成核对后再推进流程
        </div>
      )}

      <div className="page-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Link to="/dashboard" className="btn btn-secondary">
            ← 返回
          </Link>
          <div>
            <div className="page-title">巡检单详情</div>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 20, fontWeight: 600, color: "#0f172a" }}>{order.orderNo}</span>
            <span className={`tag ${getStatusTag(order.status)}`}>{order.status}</span>
            <span className={`tag ${getWarningTag(order.warningLevel)}`}>预警：{order.warningLevel}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, auto)", gap: "8px 24px", fontSize: 13, color: "#475569" }}>
            <div>创建人：<span style={{ color: "#0f172a", fontWeight: 500 }}>{order.createdBy.name}</span></div>
            <div>创建时间：<span style={{ color: "#0f172a" }}>{formatDate(order.createdAt)}</span></div>
            {order.dueDate && (
              <div>到期日：<span style={{ color: "#0f172a" }}>{formatDate(order.dueDate)}</span></div>
            )}
            {order.responsiblePerson && (
              <div>责任人：<span style={{ color: "#0f172a", fontWeight: 500 }}>{order.responsiblePerson}</span></div>
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div className="section-title">基本信息</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
          <div>
            <div className="label">仓库</div>
            <div style={{ fontSize: 15, fontWeight: 500 }}>{order.warehouseName}</div>
          </div>
          <div>
            <div className="label">温区</div>
            <div style={{ fontSize: 15, fontWeight: 500 }}>{order.temperatureZone}</div>
          </div>
          <div>
            <div className="label">目标温度</div>
            <div style={{ fontSize: 15, fontWeight: 500 }}>{order.targetTemperature}°C</div>
          </div>
          <div>
            <div className="label">实际温度</div>
            <div style={{ fontSize: 15, fontWeight: 500 }}>
              {order.actualTemperature !== undefined ? `${order.actualTemperature}°C` : "-"}
            </div>
          </div>
          <div>
            <div className="label">异常原因</div>
            <div style={{ fontSize: 15, fontWeight: 500 }}>{order.abnormalReason || "-"}</div>
          </div>
          <div>
            <div className="label">证据</div>
            <div style={{ fontSize: 15, fontWeight: 500 }}>
              <span className={`tag ${order.hasEvidence ? "tag-match-yes" : "tag-match-no"}`}>
                {order.hasEvidence ? "已上传" : "未上传"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div className="section-title">三方核对</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          <MatchingModule
            title="温度巡检"
            sourceModule="温度巡检"
            matched={order.temperatureInspectionMatched}
            attachments={tempAttachments}
            orderId={order.id}
            disabled={!canEditMatching("温度巡检")}
          />
          <MatchingModule
            title="偏差处置"
            sourceModule="偏差处置"
            matched={order.deviationHandlingMatched}
            attachments={deviationAttachments}
            orderId={order.id}
            disabled={!canEditMatching("偏差处置")}
          />
          <MatchingModule
            title="温控巡检单登记"
            sourceModule="温控巡检单登记"
            matched={order.registrationMatched}
            attachments={registrationAttachments}
            orderId={order.id}
            disabled={!canEditMatching("温控巡检单登记")}
          />
        </div>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div className="section-title">状态流转</div>
        {canSubmitCorrection && (
          <Form method="post" onSubmit={handleCorrectionSubmit}>
            <input type="hidden" name="action" value="correction" />
            <div className="form-row">
              <label className="label">补正说明</label>
              <textarea
                className="textarea"
                rows={4}
                name="correctionNote"
                value={correctionNote}
                onChange={(e) => setCorrectionNote(e.target.value)}
                placeholder="请输入补正说明"
                required
              />
            </div>
            <div className="form-row">
              <label className="label">证据URL（每行一个，可选）</label>
              <textarea
                className="textarea"
                rows={3}
                name="evidenceUrls"
                value={evidenceUrls}
                onChange={(e) => setEvidenceUrls(e.target.value)}
                placeholder="请输入证据链接，每行一个"
              />
            </div>
            <div className="form-row">
              <label className="label">异常原因（可选）</label>
              <input
                className="input"
                name="abnormalReason"
                value={abnormalReason}
                onChange={(e) => setAbnormalReason(e.target.value)}
                placeholder="请输入异常原因"
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={navigation.state === "submitting"}
            >
              提交补正
            </button>
          </Form>
        )}

        {(canApprove || canReject) && (
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {canApprove && (
              <button type="button" className="btn btn-success" onClick={handleApprove}>
                审核通过
              </button>
            )}
            {canReject && (
              <button type="button" className="btn btn-warning" onClick={() => setRejectModalOpen(true)}>
                退回补正
              </button>
            )}
          </div>
        )}

        {canSync && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSync}
            disabled={navigation.state === "submitting"}
          >
            复核归档同步
          </button>
        )}

        {!canSubmitCorrection && !canApprove && !canReject && !canSync && (
          <div className="alert alert-info">
            <div>当前状态：<strong>{order.status}</strong></div>
            <div style={{ marginTop: 6, fontSize: 13, color: "#475569" }}>
              <div>状态流转说明：登记员提交巡检单 → 待审核 → 温控主管审核（通过/退回补正） → 审核通过 → 仓储经理复核归档同步 → 已同步</div>
              {permissions.viewOnlyReason && (
                <div style={{ marginTop: 6, color: "#64748b", fontStyle: "italic" }}>
                  ⓘ 只读原因：{permissions.viewOnlyReason}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {order.attachments.length > 0 && (
        <div className="card" style={{ padding: 20, marginBottom: 20 }}>
          <div className="section-title">附件列表</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
            {order.attachments.map((att) => (
              <a
                key={att.id}
                href={att.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 14px",
                  background: "#f8fafc",
                  borderRadius: 8,
                  border: "1px solid #e2e8f0",
                }}
              >
                <span style={{ fontSize: 18 }}>🔗</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {att.fileName}
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b" }}>
                    {att.sourceModule} · {att.uploadedBy || "未知"}
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div className="section-title">处理记录</div>
        {order.processingRecords.length > 0 ? (
          <table className="table">
            <thead>
              <tr>
                <th>时间</th>
                <th>操作人</th>
                <th>来源模块</th>
                <th>状态流转</th>
                <th>备注/异常原因</th>
              </tr>
            </thead>
            <tbody>
              {order.processingRecords.map((record) => (
                <tr key={record.id}>
                  <td>{formatDate(record.createdAt)}</td>
                  <td>{record.operatorName}</td>
                  <td>
                    <span className="tag tag-reviewing">{record.sourceModule}</span>
                  </td>
                  <td>
                    <span className={`tag ${getStatusTag(record.fromStatus)}`}>{record.fromStatus}</span>
                    <span style={{ margin: "0 8px", color: "#94a3b8" }}>→</span>
                    <span className={`tag ${getStatusTag(record.toStatus)}`}>{record.toStatus}</span>
                  </td>
                  <td>
                    {record.remark || record.abnormalReason || "-"}
                    {record.evidenceUrl && (
                      <div>
                        <a href={record.evidenceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#2563eb", fontSize: 12 }}>
                          查看证据
                        </a>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">暂无处理记录</div>
        )}
      </div>

      {order.auditNotes.length > 0 && (
        <div className="card" style={{ padding: 20 }}>
          <div className="section-title">审计备注</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {order.auditNotes.map((note) => (
              <div
                key={note.id}
                style={{
                  padding: "12px 16px",
                  background: "#f8fafc",
                  borderRadius: 8,
                  borderLeft: "3px solid #2563eb",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontSize: 13 }}>
                  <span style={{ fontWeight: 500, color: "#0f172a" }}>{note.operatorName}</span>
                  <span style={{ color: "#64748b" }}>{formatDate(note.createdAt)}</span>
                </div>
                <div style={{ fontSize: 14, color: "#334155", whiteSpace: "pre-wrap" }}>{note.content}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <StatusModal
        open={approveModalOpen}
        onClose={() => setApproveModalOpen(false)}
        title="审核通过"
        status="审核通过"
        orderId={order.id}
      />
      <StatusModal
        open={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="退回补正"
        status="退回补正"
        orderId={order.id}
      />
      <StatusModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        title="复核归档同步"
        status="已同步"
        orderId={order.id}
      />
    </div>
  );
}
