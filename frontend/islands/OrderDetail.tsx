import { useState, useEffect } from "preact/hooks";
import { getOrder, correctOrder, submitOrder, auditOrder, reviewOrder } from "../lib/api.ts";
import { currentUser } from "../lib/store.ts";
import StatusBadge from "../components/StatusBadge.tsx";
import Timeline from "../components/Timeline.tsx";
import {
  ROLE_REGISTRANT,
  ROLE_AUDITOR,
  ROLE_REVIEWER,
  STATUS_DRAFT,
  STATUS_SUBMITTED,
  STATUS_RETURNED,
  STATUS_RESUBMITTED,
  STATUS_AUDITED_PASS,
  STATUS_AUDITED_FAIL,
  STATUS_REVIEWED,
  STATUS_REJECTED,
  STATUS_ARCHIVED,
} from "../lib/types.ts";
import type {
  OrderDetailResponse,
  ProcessRecord,
  Attachment,
  AbnormalRecord,
  AuditLog,
  TraceabilityOrder,
} from "../lib/types.ts";

interface OrderDetailProps {
  orderId: number;
  action?: "correct" | "audit" | "review";
}

const abnormalTypeColors: Record<string, { bg: string; color: string; border: string }> = {
  "退回补正": { bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  "超时": { bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" },
  "缺材料": { bg: "#e0e7ff", color: "#3730a3", border: "#a5b4fc" },
  "状态冲突": { bg: "#fce7f3", color: "#9d174d", border: "#f9a8d4" },
};

export default function OrderDetail({ orderId, action }: OrderDetailProps) {
  const [order, setOrder] = useState<TraceabilityOrder | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [processRecords, setProcessRecords] = useState<ProcessRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [abnormalRecords, setAbnormalRecords] = useState<AbnormalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState("basic");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (action === "correct") {
      setActiveTab("basic");
      setTimeout(() => {
        const input = document.querySelector('textarea[placeholder="请输入补正原因说明"]') as HTMLTextAreaElement;
        if (input) input.focus();
      }, 100);
    } else if (action === "audit") {
      setActiveTab("verify");
      setTimeout(() => {
        const input = document.querySelector('textarea[placeholder="请输入核验意见（选填）"]') as HTMLTextAreaElement;
        if (input) input.focus();
      }, 100);
    } else if (action === "review") {
      setActiveTab("review");
      setTimeout(() => {
        const input = document.querySelector('textarea[placeholder="请输入复核意见（选填）"]') as HTMLTextAreaElement;
        if (input) input.focus();
      }, 100);
    }
  }, [action, order]);

  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionEvidence, setCorrectionEvidence] = useState("");
  const [editPatientName, setEditPatientName] = useState("");
  const [editPatientID, setEditPatientID] = useState("");
  const [editDeviceName, setEditDeviceName] = useState("");
  const [editDeviceBatchNo, setEditDeviceBatchNo] = useState("");
  const [editDeviceType, setEditDeviceType] = useState("");
  const [editUsageDate, setEditUsageDate] = useState("");
  const [editMaterialList, setEditMaterialList] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editClinicName, setEditClinicName] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [savedCorrection, setSavedCorrection] = useState(false);

  const [submitEvidence, setSubmitEvidence] = useState("");

  const [auditPass, setAuditPass] = useState(true);
  const [auditRemark, setAuditRemark] = useState("");
  const [auditEvidence, setAuditEvidence] = useState("");
  const [auditReturnReason, setAuditReturnReason] = useState("");

  const [reviewPass, setReviewPass] = useState(true);
  const [reviewRemark, setReviewRemark] = useState("");
  const [reviewEvidence, setReviewEvidence] = useState("");
  const [reviewReturnReason, setReviewReturnReason] = useState("");

  const user = currentUser.value;

  const fetchDetail = async () => {
    try {
      setLoading(true);
      const resp = await getOrder(orderId);
      const data = resp.data as unknown as OrderDetailResponse;
      setOrder(data.order);
      setAttachments(data.attachments || []);
      setProcessRecords(data.processRecords || []);
      setAuditLogs(data.auditLogs || []);
      setAbnormalRecords(data.abnormalRecords || []);
      if (savedCorrection) {
        setCorrectionReason(data.order.correctionReason || "");
        setCorrectionEvidence(data.order.evidenceURL || "");
      }
      setEditPatientName(data.order.patientName || "");
      setEditPatientID(data.order.patientID || "");
      setEditDeviceName(data.order.deviceName || "");
      setEditDeviceBatchNo(data.order.deviceBatchNo || "");
      setEditDeviceType(data.order.deviceType || "");
      setEditUsageDate(data.order.usageDate || "");
      setEditMaterialList(data.order.materialList || "");
      setEditQuantity(String(data.order.quantity || ""));
      setEditClinicName(data.order.clinicName || "");
      setEditDueDate(data.order.dueDate || "");
      setSubmitEvidence(data.order.evidenceURL || "");
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "加载详情失败";
      setMessage({ type: "error", text: errMsg });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [orderId]);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
  };

  const canShowAuditButtons = () => {
    if (!order || !user) return false;
    return (
      user.role === ROLE_AUDITOR &&
      (order.status === STATUS_SUBMITTED || order.status === STATUS_RESUBMITTED)
    );
  };

  const canShowReviewButtons = () => {
    if (!order || !user) return false;
    return (
      user.role === ROLE_REVIEWER &&
      (order.status === STATUS_AUDITED_PASS || order.status === STATUS_REJECTED)
    );
  };

  const canShowCorrectionForm = () => {
    if (!order || !user) return false;
    return (
      user.role === ROLE_REGISTRANT &&
      (order.status === STATUS_RETURNED || order.status === STATUS_REJECTED)
    );
  };

  const canShowAllRecords = () => {
    if (!order || !user) return false;
    return user.role === ROLE_REVIEWER && order.status !== STATUS_REVIEWED;
  };

  const filterAuditRecords = () => {
    return processRecords.filter((r) =>
      r.action.startsWith("核验") ||
      r.handlerRole === ROLE_AUDITOR ||
      r.currentStatus === STATUS_AUDITED_PASS ||
      r.currentStatus === STATUS_AUDITED_FAIL ||
      r.previousStatus === STATUS_SUBMITTED ||
      r.previousStatus === STATUS_RESUBMITTED
    );
  };

  const filterReviewRecords = () => {
    return processRecords.filter((r) =>
      r.action.startsWith("复核") ||
      r.handlerRole === ROLE_REVIEWER ||
      r.currentStatus === STATUS_ARCHIVED ||
      r.currentStatus === STATUS_REJECTED ||
      r.currentStatus === STATUS_REVIEWED ||
      r.previousStatus === STATUS_AUDITED_PASS ||
      r.previousStatus === STATUS_REJECTED
    );
  };

  const handleSaveCorrection = async () => {
    if (!order) return;
    if (!correctionReason.trim()) {
      showMessage("error", "请输入补正原因");
      return;
    }
    try {
      setSubmitting(true);
      const data: { correctionReason: string; evidenceURL?: string; version: number; [key: string]: unknown; } = {
        correctionReason: correctionReason,
        version: order.version,
      };
      if (correctionEvidence.trim()) {
        data.evidenceURL = correctionEvidence;
      }
      if (editPatientName.trim()) data.patientName = editPatientName;
      if (editPatientID.trim()) data.patientID = editPatientID;
      if (editDeviceName.trim()) data.deviceName = editDeviceName;
      if (editDeviceBatchNo.trim()) data.deviceBatchNo = editDeviceBatchNo;
      if (editDeviceType.trim()) data.deviceType = editDeviceType;
      if (editUsageDate.trim()) data.usageDate = editUsageDate;
      if (editMaterialList.trim()) data.materialList = editMaterialList;
      if (editQuantity.trim()) data.quantity = Number(editQuantity);
      if (editClinicName.trim()) data.clinicName = editClinicName;
      if (editDueDate.trim()) data.dueDate = editDueDate;
      await correctOrder(orderId, data);
      setSavedCorrection(true);
      showMessage("success", "补正信息保存成功");
      await fetchDetail();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "保存失败";
      showMessage("error", errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (!order) return;
    try {
      setSubmitting(true);
      const data: { version: number; evidenceURL?: string } = {
        version: order.version,
      };
      if (submitEvidence.trim()) {
        data.evidenceURL = submitEvidence;
      }
      await submitOrder(orderId, data);
      setSavedCorrection(false);
      showMessage("success", "提交成功");
      await fetchDetail();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "提交失败";
      showMessage("error", errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAudit = async () => {
    if (!order) return;
    if (!auditPass && !auditReturnReason.trim()) {
      showMessage("error", "请填写退回原因");
      return;
    }
    try {
      setSubmitting(true);
      const data = {
        pass: auditPass,
        remark: auditRemark,
        evidenceURL: auditEvidence || undefined,
        returnReason: !auditPass ? auditReturnReason : undefined,
        version: order.version,
      };
      await auditOrder(orderId, data);
      showMessage("success", `核验${auditPass ? "通过" : "退回"}成功`);
      setAuditRemark("");
      setAuditEvidence("");
      setAuditReturnReason("");
      setAuditPass(true);
      await fetchDetail();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "核验失败";
      showMessage("error", errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async () => {
    if (!order) return;
    if (!reviewPass && !reviewReturnReason.trim()) {
      showMessage("error", "请填写退回原因");
      return;
    }
    try {
      setSubmitting(true);
      const data = {
        pass: reviewPass,
        remark: reviewRemark,
        evidenceURL: reviewEvidence || undefined,
        returnReason: !reviewPass ? reviewReturnReason : undefined,
        version: order.version,
      };
      await reviewOrder(orderId, data);
      showMessage("success", `复核${reviewPass ? "通过" : "退回"}成功`);
      setReviewRemark("");
      setReviewEvidence("");
      setReviewReturnReason("");
      setReviewPass(true);
      await fetchDetail();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "复核失败";
      showMessage("error", errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "48px", textAlign: "center", color: "#6b7280" }}>
        加载中...
      </div>
    );
  }

  if (!order) {
    return (
      <div style={{ padding: "48px", textAlign: "center", color: "#ef4444" }}>
        加载失败
      </div>
    );
  }

  const tabs = [
    { key: "basic", label: "登记信息" },
    { key: "verify", label: "核验记录" },
    { key: "review", label: "复核记录" },
    { key: "timeline", label: "处理记录" },
    { key: "abnormal", label: "异常原因" },
    { key: "audit", label: "审计日志" },
  ];

  const auditRecords = filterAuditRecords();
  const reviewRecords = filterReviewRecords();

  return (
    <div>
      {message && (
        <div
          style={{
            position: "sticky",
            top: 0,
            zIndex: 100,
            padding: "12px 16px",
            borderRadius: "8px",
            marginBottom: "16px",
            backgroundColor: message.type === "success" ? "#dcfce7" : "#fee2e2",
            color: message.type === "success" ? "#166534" : "#991b1b",
            border: `1px solid ${message.type === "success" ? "#86efac" : "#fca5a5"}`,
          }}
        >
          {message.text}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "24px", flexWrap: "wrap" }}>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#1f2937", margin: 0 }}>
          {order.orderNo}
        </h2>
        <StatusBadge status={order.status} />
        {order.currentHandlerRole && (
          <span style={{ fontSize: "13px", color: "#6b7280" }}>
            当前处理角色：
            <span style={{ color: "#3b82f6", fontWeight: 500 }}>
              {order.currentHandlerRole}
            </span>
          </span>
        )}
      </div>

      <div style={{ display: "flex", gap: "4px", marginBottom: "20px", borderBottom: "1px solid #e5e7eb" }}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            style={{
              padding: "10px 20px",
              fontSize: "14px",
              fontWeight: activeTab === tab.key ? 600 : 400,
              color: activeTab === tab.key ? "#1e40af" : "#6b7280",
              backgroundColor: "transparent",
              border: "none",
              borderBottom: activeTab === tab.key ? "2px solid #1e40af" : "2px solid transparent",
              cursor: "pointer",
              marginBottom: "-1px",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "basic" && (
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "8px",
            border: "1px solid #e5e7eb",
            padding: "24px",
          }}
        >
          <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "20px", color: "#1f2937" }}>
            器械追溯单登记信息
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "16px 24px" }}>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>单号</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.orderNo}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>状态</div>
              <StatusBadge status={order.status} />
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>患者姓名</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.patientName}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>患者ID</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.patientID}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>器械名称</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.deviceName}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>器械批次号</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.deviceBatchNo}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>器械类型</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.deviceType}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>使用日期</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.usageDate}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>数量</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.quantity}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>所属门诊</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.clinicName}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>登记人ID</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.registrantID}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>登记人</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.registrantName}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>版本号</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.version}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>截止日期</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.dueDate}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>创建时间</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.createdAt}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>更新时间</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.updatedAt}</div>
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>材料清单</div>
              <div style={{ fontSize: "14px", color: "#1f2937", whiteSpace: "pre-wrap" }}>{order.materialList || "-"}</div>
            </div>
            {order.evidenceURL && (
              <div style={{ gridColumn: "1 / -1" }}>
                <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>证据链接</div>
                <a
                  href={order.evidenceURL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: "14px", color: "#3b82f6", textDecoration: "none" }}
                >
                  {order.evidenceURL}
                </a>
              </div>
            )}
            {order.returnReason && (
              <div style={{ gridColumn: "1 / -1" }}>
                <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>退回原因</div>
                <div style={{ fontSize: "14px", color: "#991b1b" }}>{order.returnReason}</div>
              </div>
            )}
            {order.correctionReason && (
              <div style={{ gridColumn: "1 / -1" }}>
                <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>补正原因</div>
                <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.correctionReason}</div>
              </div>
            )}
            {order.abnormalReason && (
              <div style={{ gridColumn: "1 / -1" }}>
                <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>异常原因</div>
                <div style={{ fontSize: "14px", color: "#991b1b" }}>{order.abnormalReason}</div>
              </div>
            )}
            {order.auditRemark && (
              <div style={{ gridColumn: "1 / -1" }}>
                <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>审核备注</div>
                <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.auditRemark}</div>
              </div>
            )}
          </div>

          {attachments && attachments.length > 0 && (
            <div style={{ marginTop: "24px" }}>
              <div style={{ fontSize: "14px", fontWeight: 500, marginBottom: "12px", color: "#1f2937" }}>
                附件列表
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {attachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.fileURL}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "10px 12px",
                      backgroundColor: "#f9fafb",
                      borderRadius: "6px",
                      textDecoration: "none",
                      color: "#3b82f6",
                      fontSize: "13px",
                    }}
                  >
                    <span>📎</span>
                    <span>{att.fileName}</span>
                    <span style={{ color: "#9ca3af", fontSize: "12px" }}>
                      [{att.type}]
                    </span>
                    <span style={{ color: "#6b7280", fontSize: "12px" }}>
                      上传人：{att.uploaderName}
                    </span>
                    <span style={{ color: "#9ca3af", fontSize: "12px", marginLeft: "auto" }}>
                      {att.createdAt}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {order.status === STATUS_DRAFT && user?.role === ROLE_REGISTRANT && (
            <div style={{ marginTop: "32px", paddingTop: "24px", borderTop: "1px solid #e5e7eb" }}>
              <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "16px", color: "#1f2937" }}>
                提交操作
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    证据链接
                  </label>
                  <input
                    type="text"
                    value={submitEvidence}
                    onInput={(e) => setSubmitEvidence((e.target as HTMLInputElement).value)}
                    placeholder="https://example.com/evidence.jpg"
                  />
                </div>
                <div>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    style={{ opacity: submitting ? 0.6 : 1 }}
                  >
                    提交审核
                  </button>
                </div>
              </div>
            </div>
          )}

          {canShowCorrectionForm() && (
            <div style={{ marginTop: "32px", paddingTop: "24px", borderTop: "1px solid #e5e7eb" }}>
              <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "16px", color: "#1f2937" }}>
                补正操作
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    患者姓名
                  </label>
                  <input
                    type="text"
                    value={editPatientName}
                    onInput={(e) => setEditPatientName((e.target as HTMLInputElement).value)}
                    placeholder="请输入患者姓名"
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    患者ID
                  </label>
                  <input
                    type="text"
                    value={editPatientID}
                    onInput={(e) => setEditPatientID((e.target as HTMLInputElement).value)}
                    placeholder="请输入患者ID"
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    器械名称
                  </label>
                  <input
                    type="text"
                    value={editDeviceName}
                    onInput={(e) => setEditDeviceName((e.target as HTMLInputElement).value)}
                    placeholder="请输入器械名称"
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    器械批次号
                  </label>
                  <input
                    type="text"
                    value={editDeviceBatchNo}
                    onInput={(e) => setEditDeviceBatchNo((e.target as HTMLInputElement).value)}
                    placeholder="请输入器械批次号"
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    器械类型
                  </label>
                  <input
                    type="text"
                    value={editDeviceType}
                    onInput={(e) => setEditDeviceType((e.target as HTMLInputElement).value)}
                    placeholder="请输入器械类型"
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    使用日期
                  </label>
                  <input
                    type="text"
                    value={editUsageDate}
                    onInput={(e) => setEditUsageDate((e.target as HTMLInputElement).value)}
                    placeholder="YYYY-MM-DD"
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    数量
                  </label>
                  <input
                    type="number"
                    value={editQuantity}
                    onInput={(e) => setEditQuantity((e.target as HTMLInputElement).value)}
                    placeholder="请输入数量"
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    所属门诊
                  </label>
                  <input
                    type="text"
                    value={editClinicName}
                    onInput={(e) => setEditClinicName((e.target as HTMLInputElement).value)}
                    placeholder="请输入所属门诊"
                  />
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    材料清单
                  </label>
                  <textarea
                    value={editMaterialList}
                    onInput={(e) => setEditMaterialList((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入材料清单"
                    style={{ minHeight: "60px" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    截止日期
                  </label>
                  <input
                    type="text"
                    value={editDueDate}
                    onInput={(e) => setEditDueDate((e.target as HTMLInputElement).value)}
                    placeholder="YYYY-MM-DD"
                  />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    补正原因 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <textarea
                    value={correctionReason}
                    onInput={(e) => setCorrectionReason((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入补正原因说明"
                    style={{ minHeight: "60px" }}
                  />
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    证据链接
                  </label>
                  <input
                    type="text"
                    value={correctionEvidence}
                    onInput={(e) => setCorrectionEvidence((e.target as HTMLInputElement).value)}
                    placeholder="https://example.com/evidence.jpg"
                  />
                </div>
              </div>
              <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                <button
                  onClick={handleSaveCorrection}
                  disabled={submitting}
                  className="secondary"
                  style={{ opacity: submitting ? 0.6 : 1 }}
                >
                  补正保存
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  style={{ opacity: submitting ? 0.6 : 1 }}
                >
                  重新提交
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "verify" && (
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "8px",
            border: "1px solid #e5e7eb",
            padding: "24px",
          }}
        >
          <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "20px", color: "#1f2937" }}>
            核验记录
          </h3>

          {auditRecords.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
              {auditRecords.map((record) => (
                <div key={record.id} style={{ backgroundColor: "#f9fafb", borderRadius: "8px", padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px", flexWrap: "wrap" }}>
                    <span
                      style={{
                        padding: "4px 12px",
                        fontSize: "13px",
                        fontWeight: 500,
                        borderRadius: "20px",
                        backgroundColor: record.currentStatus === STATUS_AUDITED_PASS ? "#dcfce7" : "#fee2e2",
                        color: record.currentStatus === STATUS_AUDITED_PASS ? "#166534" : "#991b1b",
                        border: `1px solid ${record.currentStatus === STATUS_AUDITED_PASS ? "#86efac" : "#fca5a5"}`,
                      }}
                    >
                      {record.action}
                    </span>
                    <span style={{ fontSize: "14px", fontWeight: 500 }}>
                      {record.handlerName}
                    </span>
                    {record.handlerRole && (
                      <span style={{ fontSize: "12px", color: "#6b7280" }}>
                        （{record.handlerRole}）
                      </span>
                    )}
                    <span style={{ fontSize: "12px", color: "#9ca3af", marginLeft: "auto" }}>
                      {record.createdAt}
                    </span>
                  </div>
                  {record.remark && (
                    <div style={{ fontSize: "13px", color: "#4b5563", marginBottom: "8px" }}>
                      <span style={{ color: "#6b7280" }}>核验意见：</span>
                      {record.remark}
                    </div>
                  )}
                  {record.previousStatus && record.currentStatus && (
                    <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "8px" }}>
                      状态变更：
                      <span style={{ color: "#ef4444" }}>{record.previousStatus}</span>
                      {" → "}
                      <span style={{ color: "#22c55e" }}>{record.currentStatus}</span>
                    </div>
                  )}
                  {record.evidenceURL && (
                    <div>
                      <span style={{ fontSize: "12px", color: "#6b7280" }}>核验证据：</span>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "4px" }}>
                        <a
                          href={record.evidenceURL}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: "12px",
                            color: "#3b82f6",
                            textDecoration: "none",
                            backgroundColor: "#eff6ff",
                            padding: "4px 8px",
                            borderRadius: "4px",
                          }}
                        >
                          查看证据
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: "24px", textAlign: "center", color: "#6b7280", backgroundColor: "#f9fafb", borderRadius: "8px", marginBottom: "20px" }}>
              暂无核验记录
            </div>
          )}

          {canShowAuditButtons() && (
            <div style={{ paddingTop: "20px", borderTop: "1px solid #e5e7eb" }}>
              <h4 style={{ fontSize: "14px", fontWeight: 600, marginBottom: "16px", color: "#1f2937" }}>
                核验操作
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "8px", fontSize: "14px", fontWeight: 500 }}>
                    核验结果 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <div style={{ display: "flex", gap: "16px" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="radio"
                        name="auditResult"
                        checked={auditPass}
                        onChange={() => setAuditPass(true)}
                        style={{ width: "auto" }}
                      />
                      <span>通过</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="radio"
                        name="auditResult"
                        checked={!auditPass}
                        onChange={() => setAuditPass(false)}
                        style={{ width: "auto" }}
                      />
                      <span>退回</span>
                    </label>
                  </div>
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    核验意见
                  </label>
                  <textarea
                    value={auditRemark}
                    onInput={(e) => setAuditRemark((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入核验意见（选填）"
                    style={{ minHeight: "80px" }}
                  />
                </div>
                {!auditPass && (
                  <div>
                    <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                      退回原因 <span style={{ color: "#ef4444" }}>*</span>
                    </label>
                    <textarea
                      value={auditReturnReason}
                      onInput={(e) => setAuditReturnReason((e.target as HTMLTextAreaElement).value)}
                      placeholder="请详细说明退回原因"
                      style={{ minHeight: "80px" }}
                    />
                  </div>
                )}
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    证据链接
                  </label>
                  <input
                    type="text"
                    value={auditEvidence}
                    onInput={(e) => setAuditEvidence((e.target as HTMLInputElement).value)}
                    placeholder="https://example.com/evidence.jpg"
                  />
                </div>
                <div>
                  <button
                    onClick={handleAudit}
                    disabled={submitting}
                    className={auditPass ? "success" : "danger"}
                    style={{ opacity: submitting ? 0.6 : 1 }}
                  >
                    提交核验
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "review" && (
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "8px",
            border: "1px solid #e5e7eb",
            padding: "24px",
          }}
        >
          <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "20px", color: "#1f2937" }}>
            复核记录
          </h3>

          {canShowAllRecords() && (
            <div style={{ backgroundColor: "#eff6ff", padding: "12px 16px", borderRadius: "6px", marginBottom: "16px" }}>
              <span style={{ fontSize: "13px", color: "#1e40af" }}>
                作为复核负责人，您可以查看全部核验记录和复核记录
              </span>
            </div>
          )}

          {reviewRecords.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
              {reviewRecords.map((record) => (
                <div key={record.id} style={{ backgroundColor: "#f9fafb", borderRadius: "8px", padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px", flexWrap: "wrap" }}>
                    <span
                      style={{
                        padding: "4px 12px",
                        fontSize: "13px",
                        fontWeight: 500,
                        borderRadius: "20px",
                        backgroundColor: record.currentStatus === STATUS_REVIEWED ? "#dcfce7" : "#fee2e2",
                        color: record.currentStatus === STATUS_REVIEWED ? "#166534" : "#991b1b",
                        border: `1px solid ${record.currentStatus === STATUS_REVIEWED ? "#86efac" : "#fca5a5"}`,
                      }}
                    >
                      {record.action}
                    </span>
                    <span style={{ fontSize: "14px", fontWeight: 500 }}>
                      {record.handlerName}
                    </span>
                    {record.handlerRole && (
                      <span style={{ fontSize: "12px", color: "#6b7280" }}>
                        （{record.handlerRole}）
                      </span>
                    )}
                    <span style={{ fontSize: "12px", color: "#9ca3af", marginLeft: "auto" }}>
                      {record.createdAt}
                    </span>
                  </div>
                  {record.remark && (
                    <div style={{ fontSize: "13px", color: "#4b5563", marginBottom: "8px" }}>
                      <span style={{ color: "#6b7280" }}>复核意见：</span>
                      {record.remark}
                    </div>
                  )}
                  {record.previousStatus && record.currentStatus && (
                    <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "8px" }}>
                      状态变更：
                      <span style={{ color: "#ef4444" }}>{record.previousStatus}</span>
                      {" → "}
                      <span style={{ color: "#22c55e" }}>{record.currentStatus}</span>
                    </div>
                  )}
                  {record.evidenceURL && (
                    <div>
                      <span style={{ fontSize: "12px", color: "#6b7280" }}>复核证据：</span>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "4px" }}>
                        <a
                          href={record.evidenceURL}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: "12px",
                            color: "#3b82f6",
                            textDecoration: "none",
                            backgroundColor: "#eff6ff",
                            padding: "4px 8px",
                            borderRadius: "4px",
                          }}
                        >
                          查看证据
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: "24px", textAlign: "center", color: "#6b7280", backgroundColor: "#f9fafb", borderRadius: "8px", marginBottom: "20px" }}>
              暂无复核记录
            </div>
          )}

          {canShowReviewButtons() && (
            <div style={{ paddingTop: "20px", borderTop: "1px solid #e5e7eb" }}>
              <h4 style={{ fontSize: "14px", fontWeight: 600, marginBottom: "16px", color: "#1f2937" }}>
                复核操作
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "8px", fontSize: "14px", fontWeight: 500 }}>
                    复核结果 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <div style={{ display: "flex", gap: "16px" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="radio"
                        name="reviewResult"
                        checked={reviewPass}
                        onChange={() => setReviewPass(true)}
                        style={{ width: "auto" }}
                      />
                      <span>通过</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="radio"
                        name="reviewResult"
                        checked={!reviewPass}
                        onChange={() => setReviewPass(false)}
                        style={{ width: "auto" }}
                      />
                      <span>退回</span>
                    </label>
                  </div>
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    复核意见
                  </label>
                  <textarea
                    value={reviewRemark}
                    onInput={(e) => setReviewRemark((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入复核意见（选填）"
                    style={{ minHeight: "80px" }}
                  />
                </div>
                {!reviewPass && (
                  <div>
                    <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                      退回原因 <span style={{ color: "#ef4444" }}>*</span>
                    </label>
                    <textarea
                      value={reviewReturnReason}
                      onInput={(e) => setReviewReturnReason((e.target as HTMLTextAreaElement).value)}
                      placeholder="请详细说明退回原因"
                      style={{ minHeight: "80px" }}
                    />
                  </div>
                )}
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    证据链接
                  </label>
                  <input
                    type="text"
                    value={reviewEvidence}
                    onInput={(e) => setReviewEvidence((e.target as HTMLInputElement).value)}
                    placeholder="https://example.com/evidence.jpg"
                  />
                </div>
                <div>
                  <button
                    onClick={handleReview}
                    disabled={submitting}
                    className={reviewPass ? "success" : "danger"}
                    style={{ opacity: submitting ? 0.6 : 1 }}
                  >
                    提交复核
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "timeline" && (
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "8px",
            border: "1px solid #e5e7eb",
            padding: "24px",
          }}
        >
          <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "20px", color: "#1f2937" }}>
            处理记录
          </h3>
          <Timeline records={processRecords} />
        </div>
      )}

      {activeTab === "abnormal" && (
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "8px",
            border: "1px solid #e5e7eb",
            padding: "24px",
          }}
        >
          <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "20px", color: "#1f2937" }}>
            异常原因
          </h3>
          {!abnormalRecords || abnormalRecords.length === 0 ? (
            <div style={{ padding: "24px", textAlign: "center", color: "#6b7280" }}>
              暂无异常记录
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {abnormalRecords.map((record) => {
                const colors = abnormalTypeColors[record.type] || {
                  bg: "#f3f4f6",
                  color: "#4b5563",
                  border: "#e5e7eb",
                };
                return (
                  <div
                    key={record.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "12px",
                      padding: "16px",
                      borderRadius: "8px",
                      backgroundColor: colors.bg,
                      border: `1px solid ${colors.border}`,
                    }}
                  >
                    <span
                      style={{
                        padding: "4px 10px",
                        fontSize: "12px",
                        fontWeight: 500,
                        borderRadius: "4px",
                        backgroundColor: "#ffffff",
                        color: colors.color,
                        border: `1px solid ${colors.border}`,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {record.type}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: "13px", color: colors.color, marginBottom: "4px" }}>
                        {record.reason}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "12px", color: colors.color, opacity: 0.8 }}>
                          {record.createdAt}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "audit" && (
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "8px",
            border: "1px solid #e5e7eb",
            padding: "24px",
          }}
        >
          <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "20px", color: "#1f2937" }}>
            审计日志
          </h3>
          {!auditLogs || auditLogs.length === 0 ? (
            <div style={{ padding: "24px", textAlign: "center", color: "#6b7280" }}>
              暂无审计日志
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    padding: "12px 16px",
                    backgroundColor: "#f9fafb",
                    borderRadius: "6px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "4px", flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 500, fontSize: "14px", color: "#1f2937" }}>{log.action}</span>
                    <span style={{ fontSize: "13px", color: "#6b7280" }}>{log.userName}</span>
                    <span style={{ fontSize: "12px", color: "#9ca3af", marginLeft: "auto" }}>{log.createdAt}</span>
                  </div>
                  <div style={{ fontSize: "13px", color: "#4b5563" }}>{log.detail}</div>
                  {log.ipAddress && (
                    <div style={{ fontSize: "12px", color: "#9ca3af", marginTop: "4px" }}>IP: {log.ipAddress}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
