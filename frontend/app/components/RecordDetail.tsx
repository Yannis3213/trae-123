import { useState, useEffect } from "react";
import clsx from "clsx";
import StatusBadge, { AuditBadge } from "./StatusBadge";
import UploadEvidence from "./UploadEvidence";
import {
  api,
  formatDate,
  formatFileSize,
  copyToClipboard,
  showToast,
} from "~/utils/api";
import { useApp } from "~/root";
import { ROLE_LABEL } from "~/utils/auth";
import type {
  ImmuneRecord,
  ProcessLog,
  AuditNote,
  Evidence,
  RecordStatus,
  AuditStatus,
  EvidenceType,
} from "~/utils/types";

type RecordDetailProps = {
  recordId: number | string;
};

type TabType = "info" | "evidence" | "action" | "timeline" | "audit";

export default function RecordDetail({ recordId }: RecordDetailProps) {
  const { currentRole } = useApp();
  const [activeTab, setActiveTab] = useState<TabType>("info");
  const [record, setRecord] = useState<(ImmuneRecord & {
    attachments?: Evidence[];
    processLogs?: ProcessLog[];
    auditNotes?: AuditNote[];
  }) | null>(null);
  const [loading, setLoading] = useState(true);

  const [actionModal, setActionModal] = useState<{
    open: boolean;
    target: RecordStatus | null;
    audit: AuditStatus;
    label: string;
    needRejectReason: boolean;
    needAbnormalReason: boolean;
    comment: string;
    rejectReason: string;
    abnormalReason: string;
    auditStatus: AuditStatus;
    submitting: boolean;
  }>({
    open: false,
    target: null,
    audit: "pending_check",
    label: "",
    needRejectReason: false,
    needAbnormalReason: false,
    comment: "",
    rejectReason: "",
    abnormalReason: "",
    auditStatus: "pending_check",
    submitting: false,
  });

  const [auditModal, setAuditModal] = useState<{
    open: boolean;
    auditStatus: AuditStatus;
    comment: string;
    evidenceChecked: number;
    submitting: boolean;
  }>({
    open: false,
    auditStatus: "pending_check",
    comment: "",
    evidenceChecked: 0,
    submitting: false,
  });

  useEffect(() => {
    fetchData();
  }, [recordId, currentRole]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const data = await api.getRecord(recordId, { role_view: currentRole });
      setRecord(data as any);
    } catch (e: any) {
      showToast(e.message || "加载失败", "error");
    } finally {
      setLoading(false);
    }
  };

  const attachments = record?.attachments || [];
  const processLogs = record?.processLogs || [];
  const auditNotes = record?.auditNotes || [];

  const planEvidences = attachments.filter((e) => e.evidenceType === "plan_evidence" || e.type === "plan");
  const recordEvidences = attachments.filter((e) => e.evidenceType === "inoculate_registry" || e.type === "record");
  const abnormalEvidences = attachments.filter((e) => e.evidenceType === "abnormal_recheck" || e.type === "recheck");

  const openActionModal = (action: {
    label: string;
    target: RecordStatus;
    audit: AuditStatus;
    needRejectReason: boolean;
    needAbnormalReason: boolean;
  }) => {
    setActionModal({
      open: true,
      target: action.target,
      audit: action.audit,
      label: action.label,
      needRejectReason: action.needRejectReason,
      needAbnormalReason: action.needAbnormalReason,
      comment: "",
      rejectReason: "",
      abnormalReason: "",
      auditStatus: action.audit,
      submitting: false,
    });
  };

  const submitAction = async () => {
    if (!record || !actionModal.target) return;
    if (actionModal.needRejectReason && !actionModal.rejectReason.trim()) {
      showToast("请填写退回原因", "error");
      return;
    }
    if (actionModal.needAbnormalReason && !actionModal.abnormalReason.trim()) {
      showToast("请填写异常原因", "error");
      return;
    }

    setActionModal((prev) => ({ ...prev, submitting: true }));
    try {
      await api.updateRecordStatus(record.id, {
        version: record.version,
        target_status: actionModal.target,
        comment: actionModal.comment || undefined,
        audit_status: actionModal.auditStatus,
        reject_reason: actionModal.rejectReason || undefined,
        abnormal_reason: actionModal.abnormalReason || undefined,
      });
      showToast(`${actionModal.label}成功`, "success");
      setActionModal({
        open: false,
        target: null,
        audit: "pending_check",
        label: "",
        needRejectReason: false,
        needAbnormalReason: false,
        comment: "",
        rejectReason: "",
        abnormalReason: "",
        auditStatus: "pending_check",
        submitting: false,
      });
      fetchData();
    } catch (e: any) {
      showToast(e.message || "操作失败", "error");
    } finally {
      setActionModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const submitAuditNote = async () => {
    if (!record) return;
    if (!auditModal.comment.trim()) {
      showToast("请填写审计备注", "error");
      return;
    }

    setAuditModal((prev) => ({ ...prev, submitting: true }));
    try {
      await api.addAuditNote(record.id, {
        audit_status: auditModal.auditStatus,
        comment: auditModal.comment,
        evidence_checked: auditModal.evidenceChecked,
      });
      showToast("添加审计备注成功", "success");
      setAuditModal({
        open: false,
        auditStatus: "pending_check",
        comment: "",
        evidenceChecked: 0,
        submitting: false,
      });
      fetchData();
    } catch (e: any) {
      showToast(e.message || "添加失败", "error");
    } finally {
      setAuditModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await copyToClipboard(text);
      showToast(`${label}已复制`, "success");
    } catch {
      showToast("复制失败", "error");
    }
  };

  const handleDeleteEvidence = async (evidenceId: number | string) => {
    try {
      await api.deleteAttachment(evidenceId);
      showToast("删除成功", "success");
      fetchData();
    } catch (e: any) {
      showToast(e.message || "删除失败", "error");
    }
  };

  if (loading || !record) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="inline-flex items-center gap-2 text-gray-500">
          <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            ></path>
          </svg>
          加载中...
        </div>
      </div>
    );
  }

  const tabs: { key: TabType; label: string }[] = [
    { key: "info", label: "基本信息" },
    { key: "evidence", label: "证据管理" },
    { key: "action", label: "状态办理" },
    { key: "timeline", label: `处理记录 (${processLogs.length})` },
    { key: "audit", label: `审计备注 (${auditNotes.length})` },
  ];

  return (
    <div className="card">
      <div className="p-5 border-b border-gray-100">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2 flex-wrap">
              <h1 className="text-xl font-bold text-gray-800">免疫记录详情</h1>
              <StatusBadge status={record.status} />
              {record.overdueFlag === 1 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-700 border border-red-200">
                  ⚠️ 超期
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500">
              <button
                onClick={() => handleCopy(record.recordNo, "记录编号")}
                className="font-mono hover:text-blue-600 hover:underline"
                title="点击复制"
              >
                编号: {record.recordNo}
              </button>
              <span>|</span>
              <span>
                版本: <span className="font-mono text-gray-700">v{record.version}</span>
              </span>
              <span>|</span>
              <span>创建: {formatDate(record.createdAt)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-lg border bg-blue-50 text-blue-700 border-blue-200">
              <span className="opacity-70">当前处理人:</span>{" "}
              <span className="font-medium">{record.currentHandlerName || "-"}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="border-b border-gray-100 px-5 overflow-x-auto">
        <nav className="flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={clsx(
                "flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors",
                activeTab === tab.key
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="p-5">
        {activeTab === "info" && <InfoSection record={record} onCopy={handleCopy} />}
        {activeTab === "evidence" && (
          <EvidenceSection
            record={record}
            planEvidences={planEvidences}
            recordEvidences={recordEvidences}
            abnormalEvidences={abnormalEvidences}
            onDelete={handleDeleteEvidence}
            onRefresh={fetchData}
          />
        )}
        {activeTab === "action" && (
          <ActionSection
            record={record}
            onOpenModal={openActionModal}
          />
        )}
        {activeTab === "timeline" && <TimelineSection logs={processLogs} />}
        {activeTab === "audit" && (
          <AuditSection
            notes={auditNotes}
            onAddNote={() => setAuditModal((prev) => ({ ...prev, open: true }))}
          />
        )}
      </div>

      {actionModal.open && (
        <div className="modal-overlay" onClick={() => setActionModal((prev) => ({ ...prev, open: false }))}>
          <div className="modal-content w-[90vw] max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-800">{actionModal.label}</h2>
            </div>
            <div className="p-5 space-y-4">
              <div className="p-3 bg-gray-50 rounded-lg flex items-center justify-between text-sm">
                <div>
                  <span className="text-gray-500">当前状态：</span>
                  <StatusBadge status={record.status} />
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                  <StatusBadge status={actionModal.target!} />
                </div>
              </div>

              <div className="hidden">
                <label className="label">版本号</label>
                <input type="text" value={`v${record.version}`} readOnly className="input-field bg-gray-50" />
              </div>

              <div>
                <label className="label">操作备注</label>
                <textarea
                  value={actionModal.comment}
                  onChange={(e) => setActionModal((prev) => ({ ...prev, comment: e.target.value }))}
                  rows={3}
                  className="input-field resize-none"
                  placeholder="请输入操作备注..."
                />
              </div>

              {actionModal.needRejectReason && (
                <div>
                  <label className="label">
                    退回原因 <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={actionModal.rejectReason}
                    onChange={(e) => setActionModal((prev) => ({ ...prev, rejectReason: e.target.value }))}
                    rows={3}
                    className="input-field resize-none"
                    placeholder="请详细说明退回原因..."
                  />
                </div>
              )}

              {actionModal.needAbnormalReason && (
                <div>
                  <label className="label">
                    异常原因 <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={actionModal.abnormalReason}
                    onChange={(e) => setActionModal((prev) => ({ ...prev, abnormalReason: e.target.value }))}
                    rows={3}
                    className="input-field resize-none"
                    placeholder="请详细说明异常原因..."
                  />
                </div>
              )}

              <div>
                <label className="label">审计状态</label>
                <select
                  value={actionModal.auditStatus}
                  onChange={(e) =>
                    setActionModal((prev) => ({ ...prev, auditStatus: e.target.value as AuditStatus }))
                  }
                  className="select-field"
                >
                  <option value="pending_check">待核验</option>
                  <option value="check_failed">核验失败</option>
                  <option value="check_completed">核验完成</option>
                </select>
              </div>
            </div>
            <div className="p-5 border-t border-gray-100 flex justify-end gap-2">
              <button
                onClick={() => setActionModal((prev) => ({ ...prev, open: false }))}
                className="btn btn-secondary"
                disabled={actionModal.submitting}
              >
                取消
              </button>
              <button
                onClick={submitAction}
                disabled={actionModal.submitting}
                className={clsx(
                  "btn",
                  actionModal.target?.includes("reject") || actionModal.target === "abnormal"
                    ? "btn-danger"
                    : actionModal.target === "confirm_pass" || actionModal.target === "vet_pass"
                    ? "btn-success"
                    : "btn-primary"
                )}
              >
                {actionModal.submitting ? "处理中..." : "确认提交"}
              </button>
            </div>
          </div>
        </div>
      )}

      {auditModal.open && (
        <div className="modal-overlay" onClick={() => setAuditModal((prev) => ({ ...prev, open: false }))}>
          <div className="modal-content w-[90vw] max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-800">添加审计备注</h2>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="label">审计状态</label>
                <select
                  value={auditModal.auditStatus}
                  onChange={(e) =>
                    setAuditModal((prev) => ({ ...prev, auditStatus: e.target.value as AuditStatus }))
                  }
                  className="select-field"
                >
                  <option value="pending_check">待核验</option>
                  <option value="check_failed">核验失败</option>
                  <option value="check_completed">核验完成</option>
                </select>
              </div>

              <div>
                <label className="label">检查证据</label>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={auditModal.evidenceChecked === 1}
                      onChange={(e) =>
                        setAuditModal((prev) => ({
                          ...prev,
                          evidenceChecked: e.target.checked ? 1 : 0,
                        }))
                      }
                      className="checkbox-custom"
                    />
                    <span className="text-sm text-gray-700">已检查证据完整性</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="label">
                  备注内容 <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={auditModal.comment}
                  onChange={(e) => setAuditModal((prev) => ({ ...prev, comment: e.target.value }))}
                  rows={4}
                  className="input-field resize-none"
                  placeholder="请输入审计备注内容..."
                />
              </div>
            </div>
            <div className="p-5 border-t border-gray-100 flex justify-end gap-2">
              <button
                onClick={() => setAuditModal((prev) => ({ ...prev, open: false }))}
                className="btn btn-secondary"
                disabled={auditModal.submitting}
              >
                取消
              </button>
              <button
                onClick={submitAuditNote}
                disabled={auditModal.submitting}
                className="btn btn-primary"
              >
                {auditModal.submitting ? "提交中..." : "确认添加"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoSection({
  record,
  onCopy,
}: {
  record: ImmuneRecord;
  onCopy: (text: string, label: string) => void;
}) {
  const fields = [
    { label: "记录编号", value: record.recordNo, mono: true, copyable: true, copyLabel: "记录编号" },
    { label: "耳号", value: record.earTag, mono: true, copyable: true, copyLabel: "耳号" },
    { label: "畜禽类型", value: record.animalType },
    { label: "疫苗名称", value: record.vaccineName },
    { label: "接种日期", value: formatDate(record.inoculateDate) },
    { label: "接种人", value: record.inoculator || "-" },
    { label: "疫苗批号", value: record.batchNo || "-" },
    { label: "下次接种日期", value: formatDate(record.nextDate) },
    { label: "创建人", value: record.createdByName || "-" },
    { label: "当前处理人", value: record.currentHandlerName || "-" },
    { label: "当前状态", value: null, status: record.status },
    { label: "版本号", value: `v${record.version}`, mono: true },
    { label: "创建时间", value: formatDate(record.createdAt) },
    { label: "截止时间", value: formatDate(record.deadline) },
  ];

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6">
        {fields.map((field, idx) => (
          <div key={idx} className="p-3 bg-gray-50 rounded-lg border border-gray-100">
            <p className="text-xs text-gray-500 mb-1">{field.label}</p>
            {field.status ? (
              <StatusBadge status={field.status as RecordStatus} />
            ) : field.copyable ? (
              <button
                onClick={() => onCopy(field.value!, field.copyLabel!)}
                className={`text-sm font-medium text-gray-800 hover:text-blue-600 hover:underline ${
                  field.mono ? "font-mono" : ""
                }`}
              >
                {field.value}
              </button>
            ) : (
              <p className={`text-sm font-medium text-gray-800 ${field.mono ? "font-mono" : ""}`}>
                {field.value}
              </p>
            )}
          </div>
        ))}
      </div>

      {record.plan && (
        <div className="p-4 bg-blue-50 rounded-lg border border-blue-100 mb-4">
          <p className="text-xs font-semibold text-blue-600 mb-3">关联免疫计划</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div>
              <span className="text-gray-500">计划编号：</span>
              <span className="font-mono font-medium">{(record.plan as any).planNo}</span>
            </div>
            <div>
              <span className="text-gray-500">畜禽类型：</span>
              <span className="font-medium">{(record.plan as any).animalType}</span>
            </div>
            <div>
              <span className="text-gray-500">疫苗名称：</span>
              <span className="font-medium">{(record.plan as any).vaccineName}</span>
            </div>
            <div>
              <span className="text-gray-500">计划日期：</span>
              <span className="font-medium">{formatDate((record.plan as any).planDate)}</span>
            </div>
          </div>
        </div>
      )}

      {(record.rejectReason || record.abnormalReason) && (
        <div className="space-y-3">
          {record.rejectReason && (
            <div className="p-4 bg-red-50 rounded-lg border border-red-100">
              <p className="text-xs font-semibold text-red-600 mb-2">退回原因</p>
              <p className="text-sm text-gray-700">{record.rejectReason}</p>
            </div>
          )}
          {record.abnormalReason && (
            <div className="p-4 bg-orange-50 rounded-lg border border-orange-100">
              <p className="text-xs font-semibold text-orange-600 mb-2">异常原因</p>
              <p className="text-sm text-gray-700">{record.abnormalReason}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EvidenceSection({
  record,
  planEvidences,
  recordEvidences,
  abnormalEvidences,
  onDelete,
  onRefresh,
}: {
  record: ImmuneRecord;
  planEvidences: Evidence[];
  recordEvidences: Evidence[];
  abnormalEvidences: Evidence[];
  onDelete: (id: number | string) => void;
  onRefresh: () => void;
}) {
  const sections = [
    {
      key: "plan_evidence" as EvidenceType,
      type: "plan" as const,
      label: "免疫计划附件",
      items: planEvidences,
      color: "blue",
    },
    {
      key: "inoculate_registry" as EvidenceType,
      type: "record" as const,
      label: "接种登记附件",
      items: recordEvidences,
      color: "green",
    },
    {
      key: "abnormal_recheck" as EvidenceType,
      type: "recheck" as const,
      label: "异常复查附件",
      items: abnormalEvidences,
      color: "red",
    },
  ];

  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <div key={section.key} className="border border-gray-100 rounded-xl overflow-hidden">
          <div
            className={clsx(
              "px-4 py-3 flex items-center justify-between",
              section.color === "blue"
                ? "bg-blue-50"
                : section.color === "green"
                ? "bg-green-50"
                : "bg-red-50"
            )}
          >
            <div className="flex items-center gap-2">
              <h3 className="font-medium text-gray-800">{section.label}</h3>
              <span
                className={clsx(
                  "px-2 py-0.5 rounded-full text-xs font-medium",
                  section.color === "blue"
                    ? "bg-blue-100 text-blue-700"
                    : section.color === "green"
                    ? "bg-green-100 text-green-700"
                    : "bg-red-100 text-red-700"
                )}
              >
                {section.items.length}
              </span>
            </div>
            <UploadEvidence
              recordId={record.id}
              evidenceType={section.key}
              type={section.type}
              onSuccess={onRefresh}
            />
          </div>
          <div className="p-4">
            {section.items.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-sm">
                <svg
                  className="w-12 h-12 mx-auto mb-2 opacity-50"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"
                  />
                </svg>
                暂无{section.label}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {section.items.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 bg-gray-50 rounded-lg border border-gray-200 hover:border-blue-300 transition-colors group"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center flex-shrink-0">
                        <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                          />
                        </svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{ev.filename}</p>
                        <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                          <span>{formatFileSize(ev.size || 0)}</span>
                          <span>·</span>
                          <span>{ev.uploadedBy ? `上传者ID:${ev.uploadedBy}` : ""}</span>
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">{formatDate(ev.uploadedAt)}</p>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <a
                          href={`${(api as any).API_BASE_URL || "http://localhost:8007/api"}/attachments/${ev.id}/download`}
                          className="p-1.5 rounded hover:bg-gray-200 text-gray-500 hover:text-blue-600"
                          title="下载"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                            />
                          </svg>
                        </a>
                        <button
                          onClick={() => onDelete(ev.id)}
                          className="p-1.5 rounded hover:bg-red-100 text-gray-500 hover:text-red-600"
                          title="删除"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function ActionSection({
  record,
  onOpenModal,
}: {
  record: ImmuneRecord;
  onOpenModal: (action: any) => void;
}) {
  const backendAllowed = record.allowedActions || [];
  const backendDisallowed = record.disallowedActions || [];
  const allActions = [
    ...backendAllowed.map((a) => ({ ...a, enabled: true })),
    ...backendDisallowed.map((a) => ({ ...a, enabled: false })),
  ];

  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl border border-gray-200 mb-4">
          <div className="flex-1">
            <p className="text-xs text-gray-500 mb-1">当前状态</p>
            <StatusBadge status={record.status} />
          </div>
          <div className="w-10 h-10 flex items-center justify-center text-gray-400">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="text-xs text-gray-500 mb-1">当前版本</p>
            <span className="font-mono text-lg font-bold text-gray-800">v{record.version}</span>
          </div>
        </div>
      </div>

      {allActions.length > 0 ? (
        <div className="space-y-5">
          <div>
            <label className="label mb-3 block">操作列表</label>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {allActions.map((action) => {
                const target = action.targetStatus as RecordStatus;
                const btnClass = target.includes("reject")
                  ? "btn-danger"
                  : target === "abnormal"
                  ? "btn-danger"
                  : target.includes("pass")
                  ? "btn-success"
                  : "btn-primary";
                return (
                  <div key={action.targetStatus} className="relative group">
                    <button
                      onClick={() => {
                        if (action.enabled) {
                          onOpenModal({
                            label: action.label,
                            target,
                            audit: "pending_check",
                            needRejectReason: target.includes("reject"),
                            needAbnormalReason: target === "abnormal",
                          });
                        }
                      }}
                      disabled={!action.enabled}
                      className={`btn ${btnClass} p-4 text-left w-full ${
                        !action.enabled ? "opacity-50 cursor-not-allowed" : ""
                      }`}
                    >
                      <p className="text-sm font-semibold">{action.label}</p>
                      <div className="flex items-center gap-1 mt-1">
                        <span className="text-[10px] opacity-80">目标状态：</span>
                        <StatusBadge status={target} />
                      </div>
                      {target.includes("reject") && (
                        <p className="text-[10px] mt-1 opacity-80">⚠️ 需填写退回原因</p>
                      )}
                      {target === "abnormal" && (
                        <p className="text-[10px] mt-1 opacity-80">⚠️ 需填写异常原因</p>
                      )}
                    </button>
                    {!action.enabled && action.reasons && action.reasons.length > 0 && (
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-gray-800 text-white text-xs rounded-lg z-50 shadow-lg whitespace-nowrap hidden group-hover:block">
                        <p className="font-medium mb-1">❌ 不可操作原因：</p>
                        {action.reasons.map((r, i) => (
                          <p key={i}>• {r}</p>
                        ))}
                        <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-800"></div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {backendDisallowed.length > 0 && (
            <div className="p-3 bg-amber-50 rounded-lg border border-amber-100">
              <p className="text-xs font-medium text-amber-700 mb-1">⚠️ 部分操作受限制</p>
              <ul className="text-xs text-amber-600 space-y-0.5">
                {backendDisallowed.map((d) => (
                  <li key={d.targetStatus}>
                    • {d.label}：{(d.reasons || []).join("；")}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <p className="text-xs font-medium text-blue-700 mb-1">💡 操作说明</p>
            <ul className="text-xs text-blue-600 space-y-0.5">
              <li>• 当前处理人: {record.currentHandlerName || "-"}</li>
              <li>• 所有操作会自动携带当前版本号进行乐观锁校验</li>
              <li>• 退回/异常操作必须填写对应原因，操作将全程留痕</li>
            </ul>
          </div>
        </div>
      ) : (
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-green-50 flex items-center justify-center">
            <svg className="w-8 h-8 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="text-gray-600 font-medium mb-1">当前状态无需操作</p>
          <p className="text-sm text-gray-400">该记录已完成全部流程或当前角色无可执行操作</p>
        </div>
      )}
    </div>
  );
}

function TimelineSection({ logs }: { logs: ProcessLog[] }) {
  const sortedLogs = [...logs].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  const dotColors: Record<string, string> = {
    breeder: "bg-blue-500",
    vet: "bg-purple-500",
    manager: "bg-orange-500",
  };

  return (
    <div className="max-w-3xl">
      {sortedLogs.length === 0 ? (
        <div className="text-center py-12 text-gray-400">暂无处理记录</div>
      ) : (
        <div className="relative pl-6">
          {sortedLogs.map((log, idx) => (
            <div key={log.id || idx} className="timeline-item">
              <div
                className={`timeline-dot ${dotColors[log.operatorRole || ""] || "bg-gray-400"}`}
              ></div>
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-800">{log.operatorName || "-"}</span>
                    <span
                      className={`badge ${
                        log.operatorRole === "breeder"
                          ? "bg-blue-100 text-blue-700"
                          : log.operatorRole === "vet"
                          ? "bg-purple-100 text-purple-700"
                          : log.operatorRole === "manager"
                          ? "bg-orange-100 text-orange-700"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {ROLE_LABEL[log.operatorRole as keyof typeof ROLE_LABEL] || log.operatorRole || "-"}
                    </span>
                    <span className="text-gray-400">·</span>
                    <span className="text-sm font-medium text-gray-700">{log.action}</span>
                  </div>
                  <span className="text-xs text-gray-400">{formatDate(log.createdAt)}</span>
                </div>

                {(log.fromStatus || log.toStatus) && (
                  <div className="flex items-center gap-2 mb-2 text-xs">
                    {log.fromStatus && <StatusBadge status={log.fromStatus as RecordStatus} />}
                    {log.fromStatus && log.toStatus && (
                      <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                      </svg>
                    )}
                    {log.toStatus && <StatusBadge status={log.toStatus as RecordStatus} />}
                  </div>
                )}

                {log.comment && (
                  <p className="text-sm text-gray-600 bg-white p-2 rounded border border-gray-100 mb-2">
                    💬 {log.comment}
                  </p>
                )}

                <div className="flex items-center gap-3 text-xs text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
                      />
                    </svg>
                    IP: {log.ip || "-"}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AuditSection({
  notes,
  onAddNote,
}: {
  notes: AuditNote[];
  onAddNote: () => void;
}) {
  const sortedNotes = [...notes].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-800">审计备注列表</h3>
        <button onClick={onAddNote} className="btn btn-primary">
          + 添加审计备注
        </button>
      </div>

      {sortedNotes.length === 0 ? (
        <div className="text-center py-12 text-gray-400 border border-dashed border-gray-200 rounded-xl">
          暂无审计备注
        </div>
      ) : (
        <div className="space-y-3">
          {sortedNotes.map((note, idx) => (
            <div
              key={note.id || idx}
              className="p-4 bg-gray-50 rounded-lg border border-gray-100"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-800">{note.auditorName || "-"}</span>
                  <AuditBadge status={note.auditStatus || "pending_check"} />
                  {note.evidenceChecked === 1 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700">
                      ✓ 已检查证据
                    </span>
                  )}
                </div>
                <span className="text-xs text-gray-400">{formatDate(note.createdAt)}</span>
              </div>
              <p className="text-sm text-gray-700 bg-white p-3 rounded border border-gray-100">
                {note.comment || "-"}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
