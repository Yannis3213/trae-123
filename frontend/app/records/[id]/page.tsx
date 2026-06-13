"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/lib/auth-context";
import {
  getRecord,
  submitForQC,
  qcReview,
  issueNotice,
  submitRectification,
  reviewRectification,
} from "@/lib/api";
import {
  MedicalRecordDetail,
  STATUS_LABELS,
  STATUS_COLORS,
  WARN_LEVEL_LABELS,
  WARN_LEVEL_COLORS,
  ROLE_LABELS,
} from "@/types";
import dayjs from "dayjs";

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
              <h3 className="section-title">患者信息</h3>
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

              {canDoAction("submit_rectification") && (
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
              )}
            </div>
          )}

          {activeTab === "review" && (
            <div>
              <h3 className="section-title">复核归档</h3>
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
                    异常记录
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
                        <tr key={exc.id}>
                          <td>
                            <span className="tag tag-red">{exc.exception_type}</span>
                          </td>
                          <td>{exc.description}</td>
                          <td>{exc.responsible_person || "-"}</td>
                          <td>
                            {exc.is_resolved ? (
                              <span className="tag tag-green">已解决</span>
                            ) : (
                              <span className="tag tag-red">未解决</span>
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
                        <tr key={log.id}>
                          <td>{dayjs(log.created_at).format("YYYY-MM-DD HH:mm:ss")}</td>
                          <td>{log.operator}</td>
                          <td>{log.operator_role ? ROLE_LABELS[log.operator_role] : "-"}</td>
                          <td>{log.operation}</td>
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
                          <td style={{ color: "#ff4d4f" }}>{log.fail_reason || "-"}</td>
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
    </AppLayout>
  );
}
