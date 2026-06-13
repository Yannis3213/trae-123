import { useState, useEffect } from "preact/hooks";
import { getOrder, correctOrder, submitOrder, auditOrder, reviewOrder, getAuditLogs } from "../lib/api.ts";
import { currentUser } from "../lib/store.ts";
import StatusBadge from "../components/StatusBadge.tsx";
import Timeline from "../components/Timeline.tsx";
import { ROLE_STAFF, ROLE_MANAGER, ROLE_ADMIN, STATUS_DRAFT, STATUS_SUBMITTED, STATUS_RETURNED, STATUS_RESUBMITTED, STATUS_AUDITED_PASS, STATUS_REJECTED } from "../lib/types.ts";
import type { ProcessRecord, Attachment, User } from "../lib/types.ts";

export interface AbnormalRecord {
  id: string;
  orderId: string;
  type: "退回补正" | "超时" | "缺材料" | "状态冲突";
  reason: string;
  operatorId?: string;
  operator?: User;
  createdAt: string;
}

export interface OrderDetailData {
  id: string;
  orderNo: string;
  title: string;
  description: string;
  instrumentType?: string;
  instrumentModel?: string;
  batchNo?: string;
  quantity?: number;
  clinic?: string;
  applicantId: string;
  applicant?: User & { realName?: string; roleName?: string };
  status: string;
  currentHandlerId?: string;
  currentHandler?: User & { realName?: string; roleName?: string };
  verifierId?: string;
  verifier?: User & { realName?: string; roleName?: string };
  archiverId?: string;
  archiver?: User & { realName?: string; roleName?: string };
  attachments: Attachment[];
  processRecords: ProcessRecord[];
  abnormalRecords: AbnormalRecord[];
  verifyRecord?: {
    id: string;
    result: "通过" | "退回";
    comment?: string;
    evidence?: string[];
    rejectReason?: string;
    operatorId?: string;
    operator?: User & { realName?: string; roleName?: string };
    createdAt: string;
  };
  archiveRecord?: {
    id: string;
    result: "通过归档" | "退回";
    comment?: string;
    evidence?: string[];
    rejectReason?: string;
    operatorId?: string;
    operator?: User & { realName?: string; roleName?: string };
    createdAt: string;
  };
  correctionReason?: string;
  evidenceURL?: string;
  returnReason?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface OrderDetailProps {
  orderId: string;
}

const abnormalTypeColors: Record<string, { bg: string; color: string; border: string }> = {
  "退回补正": { bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  "超时": { bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" },
  "缺材料": { bg: "#e0e7ff", color: "#3730a3", border: "#a5b4fc" },
  "状态冲突": { bg: "#fce7f3", color: "#9d174d", border: "#f9a8d4" },
};

export default function OrderDetail({ orderId }: OrderDetailProps) {
  const [order, setOrder] = useState<OrderDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState("basic");

  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionEvidence, setCorrectionEvidence] = useState("");
  const [savedCorrection, setSavedCorrection] = useState(false);

  const [verifyResult, setVerifyResult] = useState<"通过" | "退回">("通过");
  const [verifyComment, setVerifyComment] = useState("");
  const [verifyEvidence, setVerifyEvidence] = useState("");
  const [verifyRejectReason, setVerifyRejectReason] = useState("");

  const [archiveResult, setArchiveResult] = useState<"通过归档" | "退回">("通过归档");
  const [archiveComment, setArchiveComment] = useState("");
  const [archiveEvidence, setArchiveEvidence] = useState("");
  const [archiveRejectReason, setArchiveRejectReason] = useState("");

  const [submitting, setSubmitting] = useState(false);

  const user = currentUser.value;

  const fetchDetail = async () => {
    try {
      setLoading(true);
      const resp = await getOrder(orderId);
      const data = resp.data as OrderDetailData;
      setOrder(data);
      if (savedCorrection) {
        setCorrectionReason(data.correctionReason || "");
        setCorrectionEvidence(data.evidenceURL || "");
      }
    } catch (e) {
      setMessage({ type: "error", text: e instanceof Error ? e.message : "加载详情失败" });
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

  const canShowVerifyButtons = () => {
    if (!order || !user) return false;
    return (
      user.role === ROLE_MANAGER &&
      (order.status === STATUS_SUBMITTED || order.status === STATUS_RESUBMITTED)
    );
  };

  const canShowArchiveButtons = () => {
    if (!order || !user) return false;
    return (
      user.role === ROLE_ADMIN &&
      (order.status === STATUS_AUDITED_PASS || order.status === STATUS_REJECTED)
    );
  };

  const canShowCorrectionForm = () => {
    if (!order || !user) return false;
    return (
      user.role === ROLE_STAFF &&
      (order.status === STATUS_RETURNED || order.status === STATUS_REJECTED)
    );
  };

  const handleSaveCorrection = async () => {
    if (!correctionReason.trim()) {
      showMessage("error", "请输入补正原因");
      return;
    }
    try {
      setSubmitting(true);
      const data: Record<string, unknown> = {
        correctionReason: correctionReason,
      };
      if (correctionEvidence.trim()) {
        data.evidenceURL = correctionEvidence;
      }
      await correctOrder(orderId, data);
      setSavedCorrection(true);
      showMessage("success", "补正信息保存成功");
      await fetchDetail();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "保存失败";
      if (errMsg.includes("越权")) showMessage("error", "越权操作：您没有权限保存补正信息");
      else if (errMsg.includes("状态冲突")) showMessage("error", "状态冲突：当前状态不允许补正操作");
      else showMessage("error", `保存失败：${errMsg}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmit = async () => {
    if (!correctionReason.trim()) {
      showMessage("error", "请先填写并保存补正原因");
      return;
    }
    try {
      setSubmitting(true);
      await submitOrder(orderId);
      setSavedCorrection(false);
      showMessage("success", "重新提交成功");
      await fetchDetail();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "提交失败";
      if (errMsg.includes("越权")) showMessage("error", "越权操作：您没有权限重新提交");
      else if (errMsg.includes("状态冲突")) showMessage("error", "状态冲突：当前状态不允许重新提交");
      else if (errMsg.includes("旧版本") || errMsg.includes("version")) showMessage("error", "版本冲突：数据已更新，请刷新页面后重试");
      else if (errMsg.includes("缺证据")) showMessage("error", "缺证据：请上传补正证据");
      else showMessage("error", `提交失败：${errMsg}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async () => {
    if (verifyResult === "退回" && !verifyRejectReason.trim()) {
      showMessage("error", "请填写退回意见");
      return;
    }
    try {
      setSubmitting(true);
      const data = {
        pass: verifyResult === "通过",
        remark: verifyComment,
        evidenceURL: verifyEvidence || undefined,
        returnReason: verifyResult === "退回" ? verifyRejectReason : undefined,
      };
      await auditOrder(orderId, data);
      showMessage("success", `核验${verifyResult}成功`);
      setVerifyComment("");
      setVerifyEvidence("");
      setVerifyRejectReason("");
      await fetchDetail();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "核验失败";
      if (errMsg.includes("越权")) showMessage("error", "越权操作：您没有权限进行核验");
      else if (errMsg.includes("状态冲突")) showMessage("error", "状态冲突：当前状态不允许核验");
      else if (errMsg.includes("旧版本") || errMsg.includes("version")) showMessage("error", "版本冲突：数据已更新，请刷新页面后重试");
      else if (errMsg.includes("缺证据")) showMessage("error", "缺证据：请上传核验证据");
      else showMessage("error", `核验失败：${errMsg}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async () => {
    if (archiveResult === "退回" && !archiveRejectReason.trim()) {
      showMessage("error", "请填写退回意见");
      return;
    }
    try {
      setSubmitting(true);
      const data = {
        pass: archiveResult === "通过归档",
        remark: archiveComment,
        evidenceURL: archiveEvidence || undefined,
        returnReason: archiveResult === "退回" ? archiveRejectReason : undefined,
      };
      await reviewOrder(orderId, data);
      showMessage("success", `复核${archiveResult}成功`);
      setArchiveComment("");
      setArchiveEvidence("");
      setArchiveRejectReason("");
      await fetchDetail();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "复核失败";
      if (errMsg.includes("越权")) showMessage("error", "越权操作：您没有权限进行复核");
      else if (errMsg.includes("状态冲突")) showMessage("error", "状态冲突：当前状态不允许复核");
      else if (errMsg.includes("旧版本") || errMsg.includes("version")) showMessage("error", "版本冲突：数据已更新，请刷新页面后重试");
      else if (errMsg.includes("缺证据")) showMessage("error", "缺证据：请上传复核证据");
      else showMessage("error", `复核失败：${errMsg}`);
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
    { key: "verify", label: "过程核验" },
    { key: "archive", label: "复核归档" },
    { key: "timeline", label: "处理记录" },
    { key: "abnormal", label: "异常原因" },
  ];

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
          {order.orderNo || order.title}
        </h2>
        <StatusBadge status={order.status} />
        {order.currentHandler && (
          <span style={{ fontSize: "13px", color: "#6b7280" }}>
            当前处理人：
            <span style={{ color: "#3b82f6", fontWeight: 500 }}>
              {order.currentHandler.realName || order.currentHandler.username}
              {order.currentHandler.roleName && `（${order.currentHandler.roleName}）`}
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
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>标题</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.title}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>器械类型</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.instrumentType || "-"}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>器械型号</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.instrumentModel || "-"}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>批次号</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.batchNo || "-"}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>数量</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.quantity ?? "-"}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>所属门诊</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.clinic || "-"}</div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>状态</div>
              <StatusBadge status={order.status} />
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>登记人</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>
                {order.applicant?.realName || order.applicant?.username || "-"}
                {order.applicant?.roleName && `（${order.applicant.roleName}）`}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>登记时间</div>
              <div style={{ fontSize: "14px", color: "#1f2937" }}>{order.createdAt}</div>
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "4px" }}>描述说明</div>
              <div style={{ fontSize: "14px", color: "#1f2937", whiteSpace: "pre-wrap" }}>
                {order.description || "-"}
              </div>
            </div>
          </div>

          {order.attachments && order.attachments.length > 0 && (
            <div style={{ marginTop: "24px" }}>
              <div style={{ fontSize: "14px", fontWeight: 500, marginBottom: "12px", color: "#1f2937" }}>
                附件列表
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {order.attachments.map((att) => (
                  <a
                    key={att.id}
                    href={att.url}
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
                    <span>{att.originalName || att.filename}</span>
                    <span style={{ color: "#9ca3af", fontSize: "12px", marginLeft: "auto" }}>
                      {(att.size / 1024).toFixed(1)} KB
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {canShowCorrectionForm() && (
            <div style={{ marginTop: "32px", paddingTop: "24px", borderTop: "1px solid #e5e7eb" }}>
              <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "16px", color: "#1f2937" }}>
                补正动作
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                    补正原因 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <textarea
                    value={correctionReason}
                    onInput={(e) => setCorrectionReason((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入补正原因说明"
                    style={{ minHeight: "80px" }}
                  />
                </div>
                <div>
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
                <div style={{ display: "flex", gap: "12px" }}>
                  <button
                    onClick={handleSaveCorrection}
                    disabled={submitting}
                    className="secondary"
                    style={{ opacity: submitting ? 0.6 : 1 }}
                  >
                    补正保存
                  </button>
                  <button
                    onClick={handleResubmit}
                    disabled={submitting}
                    style={{ opacity: submitting ? 0.6 : 1 }}
                  >
                    重新提交
                  </button>
                </div>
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
            过程核验
          </h3>

          {order.verifyRecord ? (
            <div style={{ backgroundColor: "#f9fafb", borderRadius: "8px", padding: "16px", marginBottom: "20px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px", flexWrap: "wrap" }}>
                <span
                  style={{
                    padding: "4px 12px",
                    fontSize: "13px",
                    fontWeight: 500,
                    borderRadius: "20px",
                    backgroundColor: order.verifyRecord.result === "通过" ? "#dcfce7" : "#fee2e2",
                    color: order.verifyRecord.result === "通过" ? "#166534" : "#991b1b",
                    border: `1px solid ${order.verifyRecord.result === "通过" ? "#86efac" : "#fca5a5"}`,
                  }}
                >
                  {order.verifyRecord.result}
                </span>
                <span style={{ fontSize: "14px", fontWeight: 500 }}>
                  {order.verifyRecord.operator?.realName || order.verifyRecord.operator?.username || "未知"}
                </span>
                {order.verifyRecord.operator?.roleName && (
                  <span style={{ fontSize: "12px", color: "#6b7280" }}>
                    （{order.verifyRecord.operator.roleName}）
                  </span>
                )}
                <span style={{ fontSize: "12px", color: "#9ca3af", marginLeft: "auto" }}>
                  {order.verifyRecord.createdAt}
                </span>
              </div>
              {order.verifyRecord.comment && (
                <div style={{ fontSize: "13px", color: "#4b5563", marginBottom: "8px" }}>
                  <span style={{ color: "#6b7280" }}>核验意见：</span>
                  {order.verifyRecord.comment}
                </div>
              )}
              {order.verifyRecord.rejectReason && (
                <div style={{ fontSize: "13px", color: "#991b1b", marginBottom: "8px" }}>
                  <span style={{ color: "#6b7280" }}>退回原因：</span>
                  {order.verifyRecord.rejectReason}
                </div>
              )}
              {order.verifyRecord.evidence && order.verifyRecord.evidence.length > 0 && (
                <div>
                  <span style={{ fontSize: "12px", color: "#6b7280" }}>核验证据：</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "4px" }}>
                    {order.verifyRecord.evidence.map((url, i) => (
                      <a
                        key={i}
                        href={url}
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
                        证据 {i + 1}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: "24px", textAlign: "center", color: "#6b7280", backgroundColor: "#f9fafb", borderRadius: "8px", marginBottom: "20px" }}>
              暂无核验记录
            </div>
          )}

          {canShowVerifyButtons() && (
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
                        name="verifyResult"
                        checked={verifyResult === "通过"}
                        onChange={() => setVerifyResult("通过")}
                        style={{ width: "auto" }}
                      />
                      <span>通过</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="radio"
                        name="verifyResult"
                        checked={verifyResult === "退回"}
                        onChange={() => setVerifyResult("退回")}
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
                    value={verifyComment}
                    onInput={(e) => setVerifyComment((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入核验意见（选填）"
                    style={{ minHeight: "80px" }}
                  />
                </div>
                {verifyResult === "退回" && (
                  <div>
                    <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                      退回意见 <span style={{ color: "#ef4444" }}>*</span>
                    </label>
                    <textarea
                      value={verifyRejectReason}
                      onInput={(e) => setVerifyRejectReason((e.target as HTMLTextAreaElement).value)}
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
                    value={verifyEvidence}
                    onInput={(e) => setVerifyEvidence((e.target as HTMLInputElement).value)}
                    placeholder="https://example.com/evidence.jpg"
                  />
                </div>
                <div>
                  <button
                    onClick={handleVerify}
                    disabled={submitting}
                    className={verifyResult === "通过" ? "success" : "danger"}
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

      {activeTab === "archive" && (
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "8px",
            border: "1px solid #e5e7eb",
            padding: "24px",
          }}
        >
          <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "20px", color: "#1f2937" }}>
            复核归档
          </h3>

          {order.archiveRecord ? (
            <div style={{ backgroundColor: "#f9fafb", borderRadius: "8px", padding: "16px", marginBottom: "20px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px", flexWrap: "wrap" }}>
                <span
                  style={{
                    padding: "4px 12px",
                    fontSize: "13px",
                    fontWeight: 500,
                    borderRadius: "20px",
                    backgroundColor: order.archiveRecord.result === "通过归档" ? "#dcfce7" : "#fee2e2",
                    color: order.archiveRecord.result === "通过归档" ? "#166534" : "#991b1b",
                    border: `1px solid ${order.archiveRecord.result === "通过归档" ? "#86efac" : "#fca5a5"}`,
                  }}
                >
                  {order.archiveRecord.result}
                </span>
                <span style={{ fontSize: "14px", fontWeight: 500 }}>
                  {order.archiveRecord.operator?.realName || order.archiveRecord.operator?.username || "未知"}
                </span>
                {order.archiveRecord.operator?.roleName && (
                  <span style={{ fontSize: "12px", color: "#6b7280" }}>
                    （{order.archiveRecord.operator.roleName}）
                  </span>
                )}
                <span style={{ fontSize: "12px", color: "#9ca3af", marginLeft: "auto" }}>
                  {order.archiveRecord.createdAt}
                </span>
              </div>
              {order.archiveRecord.comment && (
                <div style={{ fontSize: "13px", color: "#4b5563", marginBottom: "8px" }}>
                  <span style={{ color: "#6b7280" }}>复核意见：</span>
                  {order.archiveRecord.comment}
                </div>
              )}
              {order.archiveRecord.rejectReason && (
                <div style={{ fontSize: "13px", color: "#991b1b", marginBottom: "8px" }}>
                  <span style={{ color: "#6b7280" }}>退回原因：</span>
                  {order.archiveRecord.rejectReason}
                </div>
              )}
              {order.archiveRecord.evidence && order.archiveRecord.evidence.length > 0 && (
                <div>
                  <span style={{ fontSize: "12px", color: "#6b7280" }}>复核证据：</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "4px" }}>
                    {order.archiveRecord.evidence.map((url, i) => (
                      <a
                        key={i}
                        href={url}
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
                        证据 {i + 1}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: "24px", textAlign: "center", color: "#6b7280", backgroundColor: "#f9fafb", borderRadius: "8px", marginBottom: "20px" }}>
              暂无复核记录
            </div>
          )}

          {canShowArchiveButtons() && (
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
                        name="archiveResult"
                        checked={archiveResult === "通过归档"}
                        onChange={() => setArchiveResult("通过归档")}
                        style={{ width: "auto" }}
                      />
                      <span>通过归档</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                      <input
                        type="radio"
                        name="archiveResult"
                        checked={archiveResult === "退回"}
                        onChange={() => setArchiveResult("退回")}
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
                    value={archiveComment}
                    onInput={(e) => setArchiveComment((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入复核意见（选填）"
                    style={{ minHeight: "80px" }}
                  />
                </div>
                {archiveResult === "退回" && (
                  <div>
                    <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 500 }}>
                      退回意见 <span style={{ color: "#ef4444" }}>*</span>
                    </label>
                    <textarea
                      value={archiveRejectReason}
                      onInput={(e) => setArchiveRejectReason((e.target as HTMLTextAreaElement).value)}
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
                    value={archiveEvidence}
                    onInput={(e) => setArchiveEvidence((e.target as HTMLInputElement).value)}
                    placeholder="https://example.com/evidence.jpg"
                  />
                </div>
                <div>
                  <button
                    onClick={handleArchive}
                    disabled={submitting}
                    className={archiveResult === "通过归档" ? "success" : "danger"}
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
            处理记录和审计轨迹
          </h3>
          <Timeline records={order.processRecords || []} />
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
          {!order.abnormalRecords || order.abnormalRecords.length === 0 ? (
            <div style={{ padding: "24px", textAlign: "center", color: "#6b7280" }}>
              暂无异常记录
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {order.abnormalRecords.map((record) => {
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
                        {record.operator && (
                          <span style={{ fontSize: "12px", color: colors.color, opacity: 0.8 }}>
                            {record.operator.realName || record.operator.username}
                            {record.operator.roleName && `（${record.operator.roleName}）`}
                          </span>
                        )}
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
    </div>
  );
}
