"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/lib/auth-context";
import {
  getRecord,
  updateRecord,
  submitForQC,
  qcReview,
  issueNotice,
  submitRectification,
  reviewRectification,
  uploadAttachment,
  deleteAttachment,
} from "@/lib/api";
import {
  MedicalRecordDetail,
  Attachment,
  STATUS_LABELS,
  STATUS_COLORS,
  WARN_LEVEL_LABELS,
  WARN_LEVEL_COLORS,
  ROLE_LABELS,
} from "@/types";
import dayjs from "dayjs";

const ATTACHMENT_CATEGORIES = [
  { value: "病史材料", label: "病史材料" },
  { value: "检查报告", label: "检查报告" },
  { value: "手术记录", label: "手术记录" },
  { value: "整改材料", label: "整改材料" },
  { value: "其他", label: "其他" },
];

export default function RecordDetailPage() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useParams();
  const recordId = Number(params.id);

  const [record, setRecord] = useState<MedicalRecordDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("basic");

  const [qcPassed, setQcPassed] = useState<boolean | null>(null);
  const [qcOpinion, setQcOpinion] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const [noticeDeadline, setNoticeDeadline] = useState("");
  const [rectificationContent, setRectificationContent] = useState("");
  const [reviewPassed, setReviewPassed] = useState<boolean | null>(null);
  const [reviewOpinion, setReviewOpinion] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    record_no: "",
    patient_name: "",
    gender: "",
    age: "",
    department: "",
    admitting_diagnosis: "",
    discharge_diagnosis: "",
    admission_date: "",
    discharge_date: "",
    attending_doctor: "",
    qc_deadline: "",
  });
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState("");

  const [uploadCategory, setUploadCategory] = useState("病史材料");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [supplementContent, setSupplementContent] = useState("");
  const [supplementCategory, setSupplementCategory] = useState("整改材料");

  const fetchRecord = useCallback(async () => {
    if (!recordId || !user) return;
    setLoading(true);
    try {
      const data = await getRecord(recordId);
      setRecord(data as MedicalRecordDetail);
    } catch (err: any) {
      alert(err.message || "获取详情失败");
    } finally {
      setLoading(false);
    }
  }, [recordId, user]);

  useEffect(() => {
    if (user) {
      fetchRecord();
    }
  }, [user, fetchRecord]);

  const handleSubmitQC = async () => {
    if (!record) return;
    if (!confirm("确定要提交质控吗？")) return;
    setSubmitting(true);
    try {
      await submitForQC(record.id, record.version);
      alert("提交成功");
      fetchRecord();
    } catch (err: any) {
      alert(err.message || "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQCReview = async () => {
    if (!record || qcPassed === null) return;
    if (qcOpinion.trim().length < 5) {
      alert("质控意见至少5个字符");
      return;
    }
    setSubmitting(true);
    try {
      await qcReview(record.id, qcPassed, qcOpinion, record.version);
      alert("质控审核完成");
      setQcPassed(null);
      setQcOpinion("");
      fetchRecord();
    } catch (err: any) {
      alert(err.message || "质控审核失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleIssueNotice = async () => {
    if (!record) return;
    if (!noticeContent.trim() || noticeContent.trim().length < 10) {
      alert("整改通知内容至少10个字符");
      return;
    }
    if (!noticeDeadline) {
      alert("请设置整改期限");
      return;
    }
    setSubmitting(true);
    try {
      await issueNotice(record.id, noticeContent, noticeDeadline, record.version);
      alert("整改通知已下发");
      setNoticeContent("");
      setNoticeDeadline("");
      fetchRecord();
    } catch (err: any) {
      alert(err.message || "下发失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRectification = async () => {
    if (!record) return;
    if (!rectificationContent.trim() || rectificationContent.trim().length < 10) {
      alert("整改内容至少10个字符");
      return;
    }
    setSubmitting(true);
    try {
      await submitRectification(record.id, rectificationContent, record.version);
      alert("整改提交成功");
      setRectificationContent("");
      fetchRecord();
    } catch (err: any) {
      alert(err.message || "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async () => {
    if (!record || reviewPassed === null) return;
    if (reviewOpinion.trim().length < 5) {
      alert("复核意见至少5个字符");
      return;
    }
    setSubmitting(true);
    try {
      await reviewRectification(record.id, reviewPassed, reviewOpinion, record.version);
      alert("复核完成");
      setReviewPassed(null);
      setReviewOpinion("");
      fetchRecord();
    } catch (err: any) {
      alert(err.message || "复核失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = () => {
    if (!record) return;
    setEditForm({
      record_no: record.record_no,
      patient_name: record.patient_name,
      gender: record.gender || "",
      age: record.age != null ? String(record.age) : "",
      department: record.department,
      admitting_diagnosis: record.admitting_diagnosis || "",
      discharge_diagnosis: record.discharge_diagnosis || "",
      admission_date: record.admission_date ? dayjs(record.admission_date).format("YYYY-MM-DD") : "",
      discharge_date: record.discharge_date ? dayjs(record.discharge_date).format("YYYY-MM-DD") : "",
      attending_doctor: record.attending_doctor || "",
      qc_deadline: record.qc_deadline ? dayjs(record.qc_deadline).format("YYYY-MM-DD") : "",
    });
    setEditError("");
    setShowEditModal(true);
  };

  const handleSaveEdit = async () => {
    if (!record) return;
    if (!editForm.record_no.trim()) {
      setEditError("请输入病历号");
      return;
    }
    if (!editForm.patient_name.trim()) {
      setEditError("请输入患者姓名");
      return;
    }
    setEditSubmitting(true);
    setEditError("");
    try {
      const payload: Record<string, any> = {
        record_no: editForm.record_no.trim(),
        patient_name: editForm.patient_name.trim(),
        gender: editForm.gender || null,
        age: editForm.age ? Number(editForm.age) : null,
        department: editForm.department.trim(),
        admitting_diagnosis: editForm.admitting_diagnosis.trim() || null,
        discharge_diagnosis: editForm.discharge_diagnosis.trim() || null,
        admission_date: editForm.admission_date || null,
        discharge_date: editForm.discharge_date || null,
        attending_doctor: editForm.attending_doctor.trim() || null,
        qc_deadline: editForm.qc_deadline || null,
      };
      await updateRecord(record.id, payload);
      setShowEditModal(false);
      fetchRecord();
    } catch (err: any) {
      setEditError(err.message || "保存失败");
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleUploadAttachment = async () => {
    if (!record || !fileInputRef.current?.files?.length) return;
    setUploading(true);
    try {
      await uploadAttachment(record.id, fileInputRef.current.files[0], uploadCategory);
      fileInputRef.current.value = "";
      fetchRecord();
    } catch (err: any) {
      alert(err.message || "上传失败");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: number) => {
    if (!record) return;
    if (!confirm("确定要删除此附件吗？")) return;
    try {
      await deleteAttachment(record.id, attachmentId);
      fetchRecord();
    } catch (err: any) {
      alert(err.message || "删除失败");
    }
  };

  const handleSupplementSubmit = async () => {
    if (!record) return;
    if (!supplementContent.trim() || supplementContent.trim().length < 5) {
      alert("补正内容至少5个字符");
      return;
    }
    setSubmitting(true);
    try {
      await submitRectification(record.id, `${record.rectification_content || ""}\n\n【补正】${supplementContent.trim()}`, record.version);
      setSupplementContent("");
      fetchRecord();
    } catch (err: any) {
      alert(err.message || "补正提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusTagClass = (status: string) => {
    const colorMap: Record<string, string> = {
      DRAFT: "tag-gray",
      PENDING_QC: "tag-blue",
      QC_PASSED: "tag-green",
      QC_REJECTED: "tag-red",
      PENDING_RECTIFICATION: "tag-orange",
      RECTIFICATION_SUBMITTED: "tag-cyan",
      RECTIFICATION_REJECTED: "tag-red",
      FILED: "tag-gray",
    };
    return colorMap[status] || "tag-default";
  };

  const getFlowSteps = () => {
    const steps = [
      { key: "DRAFT", label: "创建病历", done: true },
      { key: "PENDING_QC", label: "提交质控", done: record && record.status !== "DRAFT" },
      { key: "QC_REVIEW", label: "质控审核", done: record && ["QC_PASSED", "PENDING_RECTIFICATION", "RECTIFICATION_SUBMITTED", "RECTIFICATION_REJECTED", "FILED"].includes(record.status) },
      { key: "NOTICE", label: "整改通知", done: record && ["PENDING_RECTIFICATION", "RECTIFICATION_SUBMITTED", "RECTIFICATION_REJECTED", "FILED"].includes(record.status) },
      { key: "RECTIFICATION", label: "科室整改", done: record && ["RECTIFICATION_SUBMITTED", "RECTIFICATION_REJECTED", "FILED"].includes(record.status) },
      { key: "REVIEW", label: "复核归档", done: record && record.status === "FILED" },
    ];
    return steps;
  };

  const canDoAction = (action: string) => {
    if (!record || !user) return false;
    const role = user.role;
    const status = record.status;

    switch (action) {
      case "submit_qc":
        return role === "DEPT_SECRETARY" && ["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED"].includes(status);
      case "qc_review":
        return role === "QC_DOCTOR" && status === "PENDING_QC";
      case "issue_notice":
        return role === "QC_DOCTOR" && status === "QC_PASSED";
      case "submit_rectification":
        return role === "DEPT_SECRETARY" && ["PENDING_RECTIFICATION", "RECTIFICATION_REJECTED"].includes(status);
      case "review":
        return role === "MEDICAL_DIRECTOR" && status === "RECTIFICATION_SUBMITTED";
      case "edit_basic":
        return role === "DEPT_SECRETARY" && ["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED"].includes(status);
      case "upload_attachment":
        return role === "DEPT_SECRETARY" && ["DRAFT", "QC_REJECTED", "PENDING_RECTIFICATION", "RECTIFICATION_REJECTED"].includes(status);
      case "delete_attachment":
        return role === "DEPT_SECRETARY" && ["DRAFT", "QC_REJECTED", "PENDING_RECTIFICATION", "RECTIFICATION_REJECTED"].includes(status);
      case "supplement":
        return role === "DEPT_SECRETARY" && status === "RECTIFICATION_REJECTED";
      default:
        return false;
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div style={{ textAlign: "center", padding: 60 }}>加载中...</div>
      </AppLayout>
    );
  }

  if (!record) {
    return (
      <AppLayout>
        <div className="alert alert-error">病历整改单不存在</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="breadcrumb">
        <a onClick={() => router.push("/records")}>病历整改单</a> / 详情
      </div>

      <div className="card">
        <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>
            {record.record_no} - {record.patient_name}
            <span className="version-badge" style={{ marginLeft: 12 }}>
              v{record.version}
            </span>
          </span>
          <span className={`tag ${getStatusTagClass(record.status)}`} style={{ fontSize: 14, padding: "4px 12px" }}>
            {STATUS_LABELS[record.status]}
          </span>
        </div>
        <div className="card-body">
          <div className="record-status-flow">
            {getFlowSteps().map((step, index) => (
              <div key={step.key} className="flow-step">
                <div
                  className={`step-dot ${step.done ? "done" : ""} ${
                    (record.status === step.key ||
                      (step.key === "QC_REVIEW" && record.status === "PENDING_QC") ||
                      (step.key === "NOTICE" && record.status === "QC_PASSED") ||
                      (step.key === "RECTIFICATION" && record.status === "PENDING_RECTIFICATION") ||
                      (step.key === "REVIEW" && record.status === "RECTIFICATION_SUBMITTED"))
                      ? "current"
                      : ""
                  }`}
                >
                  {index + 1}
                </div>
                <div className="step-label">{step.label}</div>
              </div>
            )).reduce((acc: any[], step, index, arr) => {
              acc.push(step);
              if (index < arr.length - 1) {
                acc.push(<div key={`arrow-${index}`} className="flow-arrow">→</div>);
              }
              return acc;
            }, [])}
          </div>

          {record.warn_level && record.warn_level !== "NORMAL" && (
            <div className={`alert ${record.warn_level === "OVERDUE" ? "alert-error" : "alert-warning"}`}>
              ⚠️ <strong>{WARN_LEVEL_LABELS[record.warn_level]}</strong>：
              {record.status === "PENDING_QC" && record.qc_deadline
                ? `质控截止日期 ${dayjs(record.qc_deadline).format("YYYY-MM-DD")}`
                : record.rectification_deadline
                ? `整改截止日期 ${dayjs(record.rectification_deadline).format("YYYY-MM-DD")}`
                : ""}
              ，责任人：{record.created_by}
            </div>
          )}

          {record.last_reject_reason && (
            <div className="alert alert-error">
              ❌ 上次退回原因：{record.last_reject_reason}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="tabs" style={{ marginBottom: 0, borderRadius: 0 }}>
          <div className={`tab-item ${activeTab === "basic" ? "active" : ""}`} onClick={() => setActiveTab("basic")}>
            基本信息
          </div>
          <div className={`tab-item ${activeTab === "qc" ? "active" : ""}`} onClick={() => setActiveTab("qc")}>
            病历质控
          </div>
          <div className={`tab-item ${activeTab === "notice" ? "active" : ""}`} onClick={() => setActiveTab("notice")}>
            整改通知
          </div>
          <div className={`tab-item ${activeTab === "review" ? "active" : ""}`} onClick={() => setActiveTab("review")}>
            复核归档
          </div>
          <div className={`tab-item ${activeTab === "attachments" ? "active" : ""}`} onClick={() => setActiveTab("attachments")}>
            附件
          </div>
          <div className={`tab-item ${activeTab === "logs" ? "active" : ""}`} onClick={() => setActiveTab("logs")}>
            处理记录
          </div>
          <div className={`tab-item ${activeTab === "audit" ? "active" : ""}`} onClick={() => setActiveTab("audit")}>
            审计日志
          </div>
        </div>

        <div className="card-body">
          {activeTab === "basic" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <h3 className="section-title" style={{ marginBottom: 0 }}>患者信息</h3>
                {canDoAction("edit_basic") && (
                  <button className="btn btn-default" onClick={handleOpenEdit}>
                    编辑
                  </button>
                )}
              </div>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">病历号：</span>
                  <span className="detail-value">{record.record_no}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">患者姓名：</span>
                  <span className="detail-value">{record.patient_name}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">性别：</span>
                  <span className="detail-value">{record.gender || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">年龄：</span>
                  <span className="detail-value">{record.age || "-"} 岁</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">科室：</span>
                  <span className="detail-value">{record.department}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">主管医生：</span>
                  <span className="detail-value">{record.attending_doctor || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">入院日期：</span>
                  <span className="detail-value">
                    {record.admission_date ? dayjs(record.admission_date).format("YYYY-MM-DD") : "-"}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">出院日期：</span>
                  <span className="detail-value">
                    {record.discharge_date ? dayjs(record.discharge_date).format("YYYY-MM-DD") : "-"}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">入院诊断：</span>
                  <span className="detail-value">{record.admitting_diagnosis || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">出院诊断：</span>
                  <span className="detail-value">{record.discharge_diagnosis || "-"}</span>
                </div>
              </div>

              <h3 className="section-title" style={{ marginTop: 24 }}>
                流程信息
              </h3>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">当前状态：</span>
                  <span className="detail-value">
                    <span className={`tag ${getStatusTagClass(record.status)}`}>
                      {STATUS_LABELS[record.status]}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">预警级别：</span>
                  <span className="detail-value" style={{ color: WARN_LEVEL_COLORS[record.warn_level || "NORMAL"] }}>
                    {WARN_LEVEL_LABELS[record.warn_level || "NORMAL"]}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">版本号：</span>
                  <span className="detail-value">v{record.version}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">退回次数：</span>
                  <span className="detail-value">{record.reject_count} 次</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">质控截止：</span>
                  <span className="detail-value">
                    {record.qc_deadline ? dayjs(record.qc_deadline).format("YYYY-MM-DD") : "-"}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">整改截止：</span>
                  <span className="detail-value">
                    {record.rectification_deadline ? dayjs(record.rectification_deadline).format("YYYY-MM-DD") : "-"}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">创建人：</span>
                  <span className="detail-value">{record.created_by}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">创建时间：</span>
                  <span className="detail-value">{dayjs(record.created_at).format("YYYY-MM-DD HH:mm")}</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === "qc" && (
            <div>
              <h3 className="section-title">质控信息</h3>
              {record.qc_time ? (
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">质控医生：</span>
                    <span className="detail-value">{record.qc_doctor}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">质控时间：</span>
                    <span className="detail-value">{dayjs(record.qc_time).format("YYYY-MM-DD HH:mm")}</span>
                  </div>
                  <div className="detail-item" style={{ gridColumn: "1 / -1" }}>
                    <span className="detail-label">质控意见：</span>
                    <span className="detail-value" style={{ whiteSpace: "pre-wrap" }}>{record.qc_opinion}</span>
                  </div>
                </div>
              ) : (
                <div style={{ color: "#8c8c8c", textAlign: "center", padding: "40px 0" }}>
                  暂未进行质控
                </div>
              )}

              {canDoAction("qc_review") && (
                <div style={{ marginTop: 24, padding: 20, background: "#f9f9f9", borderRadius: 4 }}>
                  <h4 style={{ marginBottom: 16 }}>质控审核</h4>
                  <div style={{ display: "flex", gap: 16, marginBottom: 16 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                      <input
                        type="radio"
                        checked={qcPassed === true}
                        onChange={() => setQcPassed(true)}
                      />
                      <span style={{ color: "#52c41a" }}>质控通过</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                      <input
                        type="radio"
                        checked={qcPassed === false}
                        onChange={() => setQcPassed(false)}
                      />
                      <span style={{ color: "#ff4d4f" }}>质控退回</span>
                    </label>
                  </div>
                  <div className="form-item">
                    <label className="form-label required">质控意见</label>
                    <textarea
                      className="form-textarea"
                      value={qcOpinion}
                      onChange={(e) => setQcOpinion(e.target.value)}
                      placeholder="请输入质控意见（至少5个字符）"
                    />
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={handleQCReview}
                    disabled={submitting || qcPassed === null}
                  >
                    {submitting ? "提交中..." : "确认提交"}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "notice" && (
            <div>
              <h3 className="section-title">整改通知</h3>
              {record.notice_time ? (
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">通知时间：</span>
                    <span className="detail-value">{dayjs(record.notice_time).format("YYYY-MM-DD HH:mm")}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">整改期限：</span>
                    <span className="detail-value">
                      {record.rectification_deadline
                        ? dayjs(record.rectification_deadline).format("YYYY-MM-DD")
                        : "-"}
                    </span>
                  </div>
                  <div className="detail-item" style={{ gridColumn: "1 / -1" }}>
                    <span className="detail-label">通知内容：</span>
                    <span className="detail-value" style={{ whiteSpace: "pre-wrap" }}>
                      {record.rectification_notice}
                    </span>
                  </div>
                </div>
              ) : (
                <div style={{ color: "#8c8c8c", textAlign: "center", padding: "40px 0" }}>
                  暂未下发整改通知
                </div>
              )}

              {record.rectification_submit_time && (
                <div style={{ marginTop: 24 }}>
                  <h3 className="section-title">科室整改</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <span className="detail-label">提交科室：</span>
                      <span className="detail-value">{record.rectification_department}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">提交时间：</span>
                      <span className="detail-value">
                        {dayjs(record.rectification_submit_time).format("YYYY-MM-DD HH:mm")}
                      </span>
                    </div>
                    <div className="detail-item" style={{ gridColumn: "1 / -1" }}>
                      <span className="detail-label">整改内容：</span>
                      <span className="detail-value" style={{ whiteSpace: "pre-wrap" }}>
                        {record.rectification_content}
                      </span>
                    </div>
                  </div>
                  {record.attachments.filter((a) => a.category === "整改材料").length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      <h4 style={{ marginBottom: 8 }}>整改材料附件</h4>
                      {record.attachments
                        .filter((a) => a.category === "整改材料")
                        .map((att) => (
                          <div key={att.id} style={{ padding: "8px 0", borderBottom: "1px solid #f0f0f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span>{att.file_name}</span>
                            <span style={{ color: "#8c8c8c", fontSize: 12 }}>{dayjs(att.created_at).format("YYYY-MM-DD HH:mm")}</span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {canDoAction("issue_notice") && (
                <div style={{ marginTop: 24, padding: 20, background: "#f9f9f9", borderRadius: 4 }}>
                  <h4 style={{ marginBottom: 16 }}>下发整改通知</h4>
                  <div className="form-item">
                    <label className="form-label required">整改期限</label>
                    <input
                      type="date"
                      className="form-input"
                      value={noticeDeadline}
                      onChange={(e) => setNoticeDeadline(e.target.value)}
                    />
                  </div>
                  <div className="form-item">
                    <label className="form-label required">整改通知内容</label>
                    <textarea
                      className="form-textarea"
                      value={noticeContent}
                      onChange={(e) => setNoticeContent(e.target.value)}
                      placeholder="请输入整改通知内容（至少10个字符）"
                      rows={4}
                    />
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={handleIssueNotice}
                    disabled={submitting}
                  >
                    {submitting ? "下发中..." : "下发整改通知"}
                  </button>
                </div>
              )}

              {canDoAction("submit_rectification") && record.status === "RECTIFICATION_REJECTED" ? (
                <div style={{ marginTop: 24, padding: 20, background: "#fff7e6", borderRadius: 4, border: "1px solid #ffe58f" }}>
                  <h4 style={{ marginBottom: 16, color: "#fa8c16" }}>复核退回 - 补正</h4>
                  {record.review_opinion && (
                    <div className="alert alert-error" style={{ marginBottom: 16 }}>
                      退回原因：{record.review_opinion}
                    </div>
                  )}
                  <div className="form-item">
                    <label className="form-label required">补正内容</label>
                    <textarea
                      className="form-textarea"
                      value={supplementContent}
                      onChange={(e) => setSupplementContent(e.target.value)}
                      placeholder="请输入补正内容（至少5个字符）"
                      rows={5}
                    />
                  </div>
                  <div className="form-item">
                    <label className="form-label">上传补正材料</label>
                    <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                      <div style={{ flex: 1 }}>
                        <select
                          className="form-select"
                          value={supplementCategory}
                          onChange={(e) => setSupplementCategory(e.target.value)}
                        >
                          {ATTACHMENT_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>{cat.label}</option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="file"
                        ref={fileInputRef}
                        className="form-input"
                        style={{ flex: 2 }}
                      />
                      <button
                        className="btn btn-default"
                        onClick={async () => {
                          if (!record || !fileInputRef.current?.files?.length) {
                            alert("请选择文件");
                            return;
                          }
                          setUploading(true);
                          try {
                            await uploadAttachment(record.id, fileInputRef.current.files[0], supplementCategory);
                            fileInputRef.current.value = "";
                            fetchRecord();
                          } catch (err: any) {
                            alert(err.message || "上传失败");
                          } finally {
                            setUploading(false);
                          }
                        }}
                        disabled={uploading}
                      >
                        {uploading ? "上传中..." : "上传"}
                      </button>
                    </div>
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={handleSupplementSubmit}
                    disabled={submitting}
                  >
                    {submitting ? "提交中..." : "提交补正"}
                  </button>
                </div>
              ) : canDoAction("submit_rectification") && record.status === "PENDING_RECTIFICATION" ? (
                <div style={{ marginTop: 24, padding: 20, background: "#f9f9f9", borderRadius: 4 }}>
                  <h4 style={{ marginBottom: 16 }}>提交整改</h4>
                  <div className="form-item">
                    <label className="form-label required">整改内容</label>
                    <textarea
                      className="form-textarea"
                      value={rectificationContent}
                      onChange={(e) => setRectificationContent(e.target.value)}
                      placeholder="请输入整改内容（至少10个字符）"
                      rows={5}
                    />
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={handleSubmitRectification}
                    disabled={submitting}
                  >
                    {submitting ? "提交中..." : "提交整改"}
                  </button>
                </div>
              ) : null}
            </div>
          )}

          {activeTab === "review" && (
            <div>
              <h3 className="section-title">复核归档</h3>

              {record.rectification_content && (
                <div style={{ marginBottom: 24 }}>
                  <h4 style={{ marginBottom: 12 }}>整改内容</h4>
                  <div style={{ padding: 16, background: "#fafafa", borderRadius: 4, whiteSpace: "pre-wrap" }}>
                    {record.rectification_content}
                  </div>
                  {record.attachments.filter((a) => a.category === "整改材料").length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <h4 style={{ marginBottom: 8 }}>整改材料附件</h4>
                      {record.attachments
                        .filter((a) => a.category === "整改材料")
                        .map((att) => (
                          <div key={att.id} style={{ padding: "8px 0", borderBottom: "1px solid #f0f0f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span>
                              <span className="tag tag-blue" style={{ marginRight: 8 }}>{att.category}</span>
                              {att.file_name}
                            </span>
                            <span style={{ color: "#8c8c8c", fontSize: 12 }}>{dayjs(att.created_at).format("YYYY-MM-DD HH:mm")}</span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {record.review_time ? (
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">复核人：</span>
                    <span className="detail-value">{record.reviewer}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">复核时间：</span>
                    <span className="detail-value">{dayjs(record.review_time).format("YYYY-MM-DD HH:mm")}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">是否归档：</span>
                    <span className="detail-value">{record.is_filed ? "已归档" : "未归档"}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">归档时间：</span>
                    <span className="detail-value">
                      {record.filed_time ? dayjs(record.filed_time).format("YYYY-MM-DD HH:mm") : "-"}
                    </span>
                  </div>
                  <div className="detail-item" style={{ gridColumn: "1 / -1" }}>
                    <span className="detail-label">复核意见：</span>
                    <span className="detail-value" style={{ whiteSpace: "pre-wrap" }}>
                      {record.review_opinion}
                    </span>
                  </div>
                </div>
              ) : (
                <div style={{ color: "#8c8c8c", textAlign: "center", padding: "40px 0" }}>
                  暂未进行复核
                </div>
              )}

              {canDoAction("review") && (
                <div style={{ marginTop: 24, padding: 20, background: "#f9f9f9", borderRadius: 4 }}>
                  <h4 style={{ marginBottom: 16 }}>复核归档</h4>
                  <div style={{ display: "flex", gap: 16, marginBottom: 16 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                      <input
                        type="radio"
                        checked={reviewPassed === true}
                        onChange={() => setReviewPassed(true)}
                      />
                      <span style={{ color: "#52c41a" }}>复核通过（归档）</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                      <input
                        type="radio"
                        checked={reviewPassed === false}
                        onChange={() => setReviewPassed(false)}
                      />
                      <span style={{ color: "#ff4d4f" }}>复核退回</span>
                    </label>
                  </div>
                  <div className="form-item">
                    <label className="form-label required">复核意见</label>
                    <textarea
                      className="form-textarea"
                      value={reviewOpinion}
                      onChange={(e) => setReviewOpinion(e.target.value)}
                      placeholder="请输入复核意见（至少5个字符）"
                    />
                  </div>
                  <button
                    className="btn btn-primary"
                    onClick={handleReview}
                    disabled={submitting || reviewPassed === null}
                  >
                    {submitting ? "提交中..." : "确认复核"}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "attachments" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <h3 className="section-title" style={{ marginBottom: 0 }}>附件管理</h3>
                {canDoAction("upload_attachment") && (
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                    <div>
                      <label className="form-label" style={{ fontSize: 12 }}>分类</label>
                      <select
                        className="form-select"
                        value={uploadCategory}
                        onChange={(e) => setUploadCategory(e.target.value)}
                        style={{ width: 140 }}
                      >
                        {ATTACHMENT_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>{cat.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: 12 }}>选择文件</label>
                      <input type="file" ref={fileInputRef} className="form-input" style={{ width: 260 }} />
                    </div>
                    <button
                      className="btn btn-primary"
                      onClick={handleUploadAttachment}
                      disabled={uploading}
                    >
                      {uploading ? "上传中..." : "上传"}
                    </button>
                  </div>
                )}
              </div>

              {record.attachments.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">📎</div>
                  <div>暂无附件</div>
                </div>
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>文件名</th>
                        <th>分类</th>
                        <th>类型</th>
                        <th>上传人</th>
                        <th>上传时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {record.attachments.map((att: Attachment) => (
                        <tr key={att.id}>
                          <td>{att.file_name}</td>
                          <td>
                            <span className="tag tag-blue">{att.category || "未分类"}</span>
                          </td>
                          <td>{att.file_type || "-"}</td>
                          <td>{att.uploaded_by || "-"}</td>
                          <td>{dayjs(att.created_at).format("YYYY-MM-DD HH:mm")}</td>
                          <td>
                            <div className="action-links">
                              {canDoAction("delete_attachment") && (
                                <a
                                  style={{ color: "#ff4d4f" }}
                                  onClick={() => handleDeleteAttachment(att.id)}
                                >
                                  删除
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "logs" && (
            <div>
              <h3 className="section-title">处理记录</h3>
              <div className="timeline">
                {record.process_logs.length === 0 ? (
                  <div style={{ color: "#8c8c8c" }}>暂无处理记录</div>
                ) : (
                  record.process_logs.map((log) => (
                    <div key={log.id} className="timeline-item">
                      <div className="timeline-time">
                        {dayjs(log.created_at).format("YYYY-MM-DD HH:mm:ss")}
                      </div>
                      <div className="timeline-action">
                        {log.action} - {log.operator}
                        {log.operator_role && `（${ROLE_LABELS[log.operator_role]}）`}
                      </div>
                      {log.remark && (
                        <div className="timeline-remark">{log.remark}</div>
                      )}
                      {(log.from_status || log.to_status) && (
                        <div className="timeline-remark">
                          状态：{log.from_status ? STATUS_LABELS[log.from_status] : "-"} →{" "}
                          {log.to_status ? STATUS_LABELS[log.to_status] : "-"}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {record.exceptions.length > 0 && (
                <>
                  <h3 className="section-title" style={{ marginTop: 32 }}>
                    异常与补正记录
                    <span
                      className="tag tag-red"
                      style={{ marginLeft: 12 }}
                    >
                      {record.exceptions.filter((e) => !e.is_resolved).length} 条未解决
                    </span>
                  </h3>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>异常类型</th>
                        <th>异常描述</th>
                        <th>责任人</th>
                        <th>状态</th>
                        <th>发生时间</th>
                      </tr>
                    </thead>
                    <tbody>
                      {record.exceptions.map((exc) => (
                        <tr key={exc.id} style={!exc.is_resolved ? { backgroundColor: "#fff7e6" } : {}}>
                          <td>
                            <span
                              className={`tag ${
                                exc.exception_type.includes("逾期")
                                  ? "tag-red"
                                  : exc.exception_type.includes("退回")
                                  ? "tag-orange"
                                  : exc.exception_type.includes("批量")
                                  ? "tag-blue"
                                  : "tag-gray"
                              }`}
                            >
                              {exc.exception_type}
                            </span>
                          </td>
                          <td style={{ fontWeight: !exc.is_resolved ? 500 : 400 }}>
                            {exc.description}
                          </td>
                          <td>{exc.responsible_person || "-"}</td>
                          <td>
                            {exc.is_resolved ? (
                              <span className="tag tag-green">已解决</span>
                            ) : (
                              <span className="tag tag-red">待补正</span>
                            )}
                          </td>
                          <td>{dayjs(exc.created_at).format("YYYY-MM-DD HH:mm")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          )}

          {activeTab === "audit" && (
            <div>
              <h3 className="section-title">审计日志</h3>
              <div className="table-wrapper">
                <table className="data-table audit-table">
                  <thead>
                    <tr>
                      <th>操作时间</th>
                      <th>操作人</th>
                      <th>角色</th>
                      <th>操作</th>
                      <th>状态变化</th>
                      <th>版本变化</th>
                      <th>失败原因</th>
                    </tr>
                  </thead>
                  <tbody>
                    {record.audit_logs.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: "center", padding: 20 }}>
                          暂无审计日志
                        </td>
                      </tr>
                    ) : (
                      record.audit_logs.map((log) => (
                        <tr key={log.id} style={log.fail_reason ? { backgroundColor: "#fff2f0" } : {}}>
                          <td>{dayjs(log.created_at).format("YYYY-MM-DD HH:mm:ss")}</td>
                          <td>{log.operator}</td>
                          <td>{log.operator_role ? ROLE_LABELS[log.operator_role] : "-"}</td>
                          <td>
                            {log.operation}
                            {log.fail_reason && (
                              <span className="tag tag-red" style={{ marginLeft: 6 }}>失败</span>
                            )}
                          </td>
                          <td>
                            {log.before_status
                              ? `${STATUS_LABELS[log.before_status]} → ${
                                  log.after_status ? STATUS_LABELS[log.after_status] : "-"
                                }`
                              : "-"}
                          </td>
                          <td>
                            {log.before_version !== null
                              ? `v${log.before_version} → v${log.after_version}`
                              : "-"}
                          </td>
                          <td style={{ color: "#ff4d4f", fontWeight: log.fail_reason ? 500 : 400 }}>
                            {log.fail_reason || "-"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          {canDoAction("submit_qc") && (
            <button
              className="btn btn-primary"
              onClick={handleSubmitQC}
              disabled={submitting}
            >
              {submitting ? "提交中..." : "提交质控"}
            </button>
          )}
          <button className="btn btn-default" style={{ marginLeft: 8 }} onClick={() => router.back()}>
            返回列表
          </button>
        </div>
      </div>

      {showEditModal && (
        <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="modal" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              编辑基本信息
              <button className="modal-close" onClick={() => setShowEditModal(false)}>×</button>
            </div>
            <div className="modal-body">
              {editError && <div className="alert alert-error">{editError}</div>}
              <div className="detail-grid">
                <div className="form-item">
                  <label className="form-label required">病历号</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editForm.record_no}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, record_no: e.target.value }))}
                  />
                </div>
                <div className="form-item">
                  <label className="form-label required">患者姓名</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editForm.patient_name}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, patient_name: e.target.value }))}
                  />
                </div>
                <div className="form-item">
                  <label className="form-label">性别</label>
                  <select
                    className="form-select"
                    value={editForm.gender}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, gender: e.target.value }))}
                  >
                    <option value="">请选择</option>
                    <option value="男">男</option>
                    <option value="女">女</option>
                  </select>
                </div>
                <div className="form-item">
                  <label className="form-label">年龄</label>
                  <input
                    type="number"
                    className="form-input"
                    value={editForm.age}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, age: e.target.value }))}
                    min="0"
                    max="200"
                  />
                </div>
                <div className="form-item">
                  <label className="form-label required">科室</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editForm.department}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, department: e.target.value }))}
                    disabled={user?.role === "DEPT_SECRETARY"}
                  />
                </div>
                <div className="form-item">
                  <label className="form-label">主管医生</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editForm.attending_doctor}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, attending_doctor: e.target.value }))}
                  />
                </div>
                <div className="form-item">
                  <label className="form-label">入院日期</label>
                  <input
                    type="date"
                    className="form-input"
                    value={editForm.admission_date}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, admission_date: e.target.value }))}
                  />
                </div>
                <div className="form-item">
                  <label className="form-label">出院日期</label>
                  <input
                    type="date"
                    className="form-input"
                    value={editForm.discharge_date}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, discharge_date: e.target.value }))}
                  />
                </div>
              </div>
              <div className="form-item">
                <label className="form-label">入院诊断</label>
                <textarea
                  className="form-textarea"
                  value={editForm.admitting_diagnosis}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, admitting_diagnosis: e.target.value }))}
                  rows={3}
                />
              </div>
              <div className="form-item">
                <label className="form-label">出院诊断</label>
                <textarea
                  className="form-textarea"
                  value={editForm.discharge_diagnosis}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, discharge_diagnosis: e.target.value }))}
                  rows={3}
                />
              </div>
              <div className="form-item">
                <label className="form-label">质控截止日期</label>
                <input
                  type="date"
                  className="form-input"
                  value={editForm.qc_deadline}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, qc_deadline: e.target.value }))}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowEditModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleSaveEdit} disabled={editSubmitting}>
                {editSubmitting ? "保存中..." : "保存"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
