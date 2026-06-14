import { useState, useEffect } from "react";
import { useParams, useNavigate, json, type LoaderFunction, type MetaFunction } from "@remix-run/react";
import { useLoaderData } from "@remix-run/react";
import { StatusFlowChart } from "~/components/StatusFlowChart";
import { ProcessingTimeline } from "~/components/ProcessingTimeline";
import { AuditRemarkPanel } from "~/components/AuditRemarkPanel";
import { EvidenceUploader } from "~/components/EvidenceUploader";
import { ConfirmModal } from "~/components/ConfirmModal";
import { useAuth } from "~/utils/hooks/useAuth";
import { Status, Action, Role, EvidenceType } from "~/utils/constants";
import {
  formatDateTime,
  formatDate,
  formatTime,
  getStatusName,
  getStatusColor,
  getActionName,
  getEvidenceTypeName,
  maskPhone,
  maskIdCard,
  getRoleName,
  getExceptionResolveStatusName,
  getRequiredEvidenceByStatus,
} from "~/utils/helpers";
import { getAppointmentDetail, processAppointment, addAuditRemark, handleApiError } from "~/utils/api";
import type {
  VisitorAppointment,
  EvidenceTypeConfig,
  StateTransitionRequest,
  ProcessingRecord,
} from "~/utils/types";

export const meta: MetaFunction = () => {
  return [{ title: "访客预约详情" }];
};

export const loader: LoaderFunction = async ({ params }) => {
  return json({ appointmentId: params.id });
};

const EVIDENCE_TYPE_CONFIG: EvidenceTypeConfig[] = [
  { type: EvidenceType.ID_CARD, name: "身份证", required: true },
  { type: EvidenceType.VISITOR_FORM, name: "访客登记表", required: true },
  { type: EvidenceType.APPROVAL_LETTER, name: "审批单", required: false },
  { type: EvidenceType.HEALTH_CERT, name: "健康证明", required: false },
  { type: EvidenceType.VEHICLE_PERMIT, name: "车辆通行证", required: false },
  { type: EvidenceType.OTHER, name: "其他材料", required: false },
];

const TAB_CONFIG = [
  { key: "evidence", label: "证据材料", icon: "📎" },
  { key: "records", label: "处理记录", icon: "📝" },
  { key: "audit", label: "审计备注", icon: "📋" },
  { key: "exception", label: "异常原因", icon: "⚠️" },
];

interface ActionConfig {
  action: string;
  label: string;
  type: "primary" | "success" | "warning" | "danger" | "default";
  roles: string[];
  statuses: string[];
  target_status: string;
}

const ACTION_CONFIGS: ActionConfig[] = [
  {
    action: Action.SUBMIT,
    label: "提交审核",
    type: "primary",
    roles: [Role.REGISTRAR],
    statuses: [Status.DRAFT],
    target_status: Status.PENDING_REVIEW,
  },
  {
    action: Action.CORRECT,
    label: "补正后提交",
    type: "primary",
    roles: [Role.REGISTRAR],
    statuses: [Status.RETURNED_FOR_CORRECTION],
    target_status: Status.PENDING_REVIEW,
  },
  {
    action: Action.REVIEW,
    label: "开始审核",
    type: "primary",
    roles: [Role.SUPERVISOR],
    statuses: [Status.PENDING_REVIEW],
    target_status: Status.UNDER_REVIEW,
  },
  {
    action: Action.APPROVE,
    label: "审核通过",
    type: "success",
    roles: [Role.SUPERVISOR],
    statuses: [Status.UNDER_REVIEW],
    target_status: Status.PENDING_FINAL_REVIEW,
  },
  {
    action: Action.RETURN,
    label: "退回补正",
    type: "warning",
    roles: [Role.SUPERVISOR, Role.REVIEWER],
    statuses: [Status.PENDING_REVIEW, Status.UNDER_REVIEW, Status.PENDING_FINAL_REVIEW],
    target_status: Status.RETURNED_FOR_CORRECTION,
  },
  {
    action: Action.REJECT,
    label: "拒绝",
    type: "danger",
    roles: [Role.SUPERVISOR, Role.REVIEWER],
    statuses: [Status.PENDING_REVIEW, Status.UNDER_REVIEW, Status.PENDING_FINAL_REVIEW],
    target_status: Status.REJECTED,
  },
  {
    action: Action.FINAL_APPROVE,
    label: "复核通过",
    type: "success",
    roles: [Role.REVIEWER],
    statuses: [Status.PENDING_FINAL_REVIEW],
    target_status: Status.APPROVED,
  },
  {
    action: Action.CONFIRM_RECEPTION,
    label: "接待确认",
    type: "primary",
    roles: [Role.REVIEWER],
    statuses: [Status.APPROVED],
    target_status: Status.RECEPTION_CONFIRMED,
  },
  {
    action: Action.ARCHIVE_DEPARTURE,
    label: "离场归档",
    type: "success",
    roles: [Role.REVIEWER],
    statuses: [Status.RECEPTION_CONFIRMED],
    target_status: Status.DEPARTURE_ARCHIVED,
  },
  {
    action: Action.CANCEL,
    label: "取消",
    type: "danger",
    roles: [Role.REVIEWER],
    statuses: [Status.DRAFT, Status.RETURNED_FOR_CORRECTION, Status.APPROVED],
    target_status: Status.CANCELLED,
  },
];

export default function AppointmentDetail() {
  const { appointmentId } = useLoaderData<typeof loader>();
  const { user, currentRole } = useAuth();
  const navigate = useNavigate();
  const params = useParams();

  const [appointment, setAppointment] = useState<VisitorAppointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("evidence");
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    actionConfig: ActionConfig | null;
    type: "danger" | "warning" | "info";
  }>({
    isOpen: false,
    actionConfig: null,
    type: "warning",
  });
  const [actionRemark, setActionRemark] = useState("");
  const [processing, setProcessing] = useState(false);
  const [toast, setToast] = useState<{ show: boolean; type: "success" | "error"; message: string }>({
    show: false,
    type: "success",
    message: "",
  });

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ show: true, type, message });
    setTimeout(() => setToast({ show: false, type: "success", message: "" }), 3000);
  };

  const fetchDetail = async () => {
    if (!appointmentId) return;
    setLoading(true);
    try {
      const data = await getAppointmentDetail(Number(appointmentId));
      setAppointment(data);
    } catch (error: any) {
      showToast("error", handleApiError(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [appointmentId]);

  const getAvailableActions = () => {
    if (!appointment || !currentRole) return [];

    return ACTION_CONFIGS.filter(
      (config) =>
        config.roles.includes(currentRole) &&
        config.statuses.includes(appointment.status)
    );
  };

  const handleActionClick = (actionConfig: ActionConfig) => {
    const typeMap: Record<string, "danger" | "warning" | "info"> = {
      primary: "info",
      success: "info",
      warning: "warning",
      danger: "danger",
      default: "warning",
    };

    setConfirmModal({
      isOpen: true,
      actionConfig,
      type: typeMap[actionConfig.type],
    });
    setActionRemark("");
  };

  const handleConfirmAction = async () => {
    if (!appointment || !confirmModal.actionConfig) return;
    const config = confirmModal.actionConfig;

    setProcessing(true);
    try {
      const evidenceTypes = [...new Set(appointment.attachments.map((a) => a.evidence_type))];

      const requestData: StateTransitionRequest = {
        operation: config.action,
        target_status: config.target_status,
        remark: actionRemark.trim() || undefined,
        version: appointment.version,
        evidence_types: evidenceTypes.length > 0 ? evidenceTypes : undefined,
      };

      const data = await processAppointment(appointment.id, requestData);
      setAppointment(data);
      setConfirmModal({ isOpen: false, actionConfig: null, type: "warning" });
      showToast("success", "操作成功");
    } catch (error: any) {
      showToast("error", handleApiError(error));
    } finally {
      setProcessing(false);
    }
  };

  const handleAddAuditRemark = async (remark: string, status: string) => {
    if (!appointment) return;

    try {
      const data = await addAuditRemark(appointment.id, { remark, status_label: status });
      setAppointment((prev) =>
        prev
          ? {
              ...prev,
              audit_remarks: [data, ...(prev.audit_remarks || [])],
            }
          : null
      );
      showToast("success", "备注添加成功");
    } catch (error: any) {
      showToast("error", handleApiError(error));
    }
  };

  const getEvidenceStats = () => {
    if (!appointment) return { uploaded: 0, required: 0, total: 0 };

    const requiredTypes = getRequiredEvidenceByStatus(appointment.status);
    const uploadedTypes = new Set(
      appointment.attachments.map((a) => a.evidence_type)
    );
    const uploadedRequiredCount = requiredTypes.filter((t) =>
      uploadedTypes.has(t)
    ).length;

    return {
      uploaded: appointment.attachments.length,
      required: uploadedRequiredCount,
      total: requiredTypes.length,
    };
  };

  const getButtonClass = (type: ActionConfig["type"]) => {
    const classes: Record<string, string> = {
      primary: "bg-primary-600 hover:bg-primary-700 text-white",
      success: "bg-green-600 hover:bg-green-700 text-white",
      warning: "bg-yellow-600 hover:bg-yellow-700 text-white",
      danger: "bg-red-600 hover:bg-red-700 text-white",
      default: "bg-gray-600 hover:bg-gray-700 text-white",
    };
    return classes[type] || classes.default;
  };

  const availableActions = getAvailableActions();
  const evidenceStats = getEvidenceStats();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">加载中...</p>
        </div>
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-gray-600 mb-4">未找到该预约记录</p>
          <button
            onClick={() => navigate("/appointments")}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
          >
            返回列表
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate("/appointments")}
                className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-lg font-semibold text-gray-900">
                    预约单号：{appointment.appointment_no}
                  </h1>
                  <span className={`px-2.5 py-0.5 rounded-full text-sm font-medium ${getStatusColor(appointment.status)}`}>
                    {getStatusName(appointment.status)}
                  </span>
                  {appointment.is_overdue && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                      已超期
                    </span>
                  )}
                  <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                    v{appointment.version}
                  </span>
                </div>
                <p className="text-xs text-gray-500">
                  创建时间：{formatDateTime(appointment.created_at)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                    <span className="text-blue-600 text-sm">👤</span>
                  </div>
                  <h3 className="font-semibold text-gray-900">访客信息</h3>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">姓名</span>
                    <span className="text-gray-900 font-medium">{appointment.visitor_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">电话</span>
                    <span className="text-gray-900">{maskPhone(appointment.visitor_phone)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">身份证</span>
                    <span className="text-gray-900">{maskIdCard(appointment.visitor_id_card || "")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">单位</span>
                    <span className="text-gray-900">{appointment.visitor_company || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">人数</span>
                    <span className="text-gray-900">{appointment.visitor_count} 人</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">车辆</span>
                    <span className="text-gray-900">{appointment.vehicle_info || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">携带物品</span>
                    <span className="text-gray-900">{appointment.carry_items || "-"}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                    <span className="text-green-600 text-sm">🏢</span>
                  </div>
                  <h3 className="font-semibold text-gray-900">被访信息</h3>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">部门</span>
                    <span className="text-gray-900 font-medium">{appointment.host_department}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">被访人</span>
                    <span className="text-gray-900">{appointment.host_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">电话</span>
                    <span className="text-gray-900">{maskPhone(appointment.host_phone)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">访问区域</span>
                    <span className="text-gray-900">{appointment.visit_area || "-"}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center">
                    <span className="text-purple-600 text-sm">📅</span>
                  </div>
                  <h3 className="font-semibold text-gray-900">访问信息</h3>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">访问日期</span>
                    <span className="text-gray-900 font-medium">{formatDate(appointment.visit_date)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">开始时间</span>
                    <span className="text-gray-900">{formatTime(appointment.visit_start_time)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">结束时间</span>
                    <span className="text-gray-900">{formatTime(appointment.visit_end_time)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">事由</span>
                    <span className="text-gray-900">{appointment.visit_reason || "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">当前处理人</span>
                    <span className="text-gray-900">
                      {appointment.current_handler_role_name || "-"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">截止时间</span>
                    <span className={`text-gray-900 ${appointment.is_overdue ? 'text-red-600 font-medium' : ''}`}>
                      {appointment.deadline ? formatDateTime(appointment.deadline) : "-"}
                    </span>
                  </div>
                  {appointment.batch_no && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">批次号</span>
                      <span className="text-gray-900 font-mono text-xs">{appointment.batch_no}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="flex border-b border-gray-200">
                {TAB_CONFIG.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
                      activeTab === tab.key
                        ? "text-primary-600 border-b-2 border-primary-600 bg-primary-50"
                        : "text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <span className="mr-1.5">{tab.icon}</span>
                    {tab.label}
                    {tab.key === "evidence" && evidenceStats.uploaded > 0 && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-xs bg-primary-100 text-primary-700 rounded-full">
                        {evidenceStats.uploaded}
                      </span>
                    )}
                    {tab.key === "records" && (appointment.processing_records?.length || 0) > 0 && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-xs bg-gray-100 text-gray-600 rounded-full">
                        {appointment.processing_records?.length || 0}
                      </span>
                    )}
                    {tab.key === "audit" && (appointment.audit_remarks?.length || 0) > 0 && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-xs bg-gray-100 text-gray-600 rounded-full">
                        {appointment.audit_remarks?.length || 0}
                      </span>
                    )}
                    {tab.key === "exception" && (appointment.exception_reasons?.length || 0) > 0 && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-xs bg-red-100 text-red-600 rounded-full">
                        {appointment.exception_reasons?.length || 0}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="p-5">
                {activeTab === "evidence" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <span className="text-sm text-gray-500">
                          已上传：
                          <span className="font-medium text-gray-900">{evidenceStats.uploaded}</span> 个
                        </span>
                        {evidenceStats.total > 0 && (
                          <span className="text-sm text-gray-500">
                            必填材料：
                            <span className={`font-medium ${evidenceStats.required === evidenceStats.total ? 'text-green-600' : 'text-orange-600'}`}>
                              {evidenceStats.required}/{evidenceStats.total}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    {(appointment.attachments?.length || 0) === 0 ? (
                      <div className="text-center py-12 text-gray-500">
                        <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                        </svg>
                        <p>暂无证据材料</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {appointment.attachments?.map((attachment) => {
                          const typeConfig = EVIDENCE_TYPE_CONFIG.find(
                            (t) => t.type === attachment.evidence_type
                          );
                          const requiredTypes = getRequiredEvidenceByStatus(appointment.status);
                          const isRequired = requiredTypes.includes(attachment.evidence_type);
                          return (
                            <div
                              key={attachment.id}
                              className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors"
                            >
                              <div className="w-12 h-12 bg-white rounded-lg border border-gray-200 flex items-center justify-center">
                                <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                  <p className="text-sm font-medium text-gray-900 truncate">{attachment.file_name}</p>
                                  {isRequired && (
                                    <span className="text-red-500 text-xs">*</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-xs text-gray-500">
                                  <span>{attachment.file_size} B</span>
                                  <span className="text-gray-300">|</span>
                                  <span>上传者：{attachment.evidence_type_name}</span>
                                  <span className="text-gray-300">|</span>
                                  <span>{formatDateTime(attachment.uploaded_at || attachment.created_at)}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="inline-flex items-center px-2.5 py-1 bg-blue-100 text-blue-700 text-xs font-medium rounded-full">
                                  {getEvidenceTypeName(attachment.evidence_type)}
                                </span>
                                {attachment.is_valid ? (
                                  <span className="inline-flex items-center px-2.5 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">
                                    ✓ 有效
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-1 bg-red-100 text-red-700 text-xs font-medium rounded-full">
                                    ✗ 无效
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {(appointment.status === Status.DRAFT || appointment.status === Status.RETURNED_FOR_CORRECTION) && (
                      <div className="mt-6 pt-6 border-t border-gray-200">
                        <h4 className="text-sm font-semibold text-gray-900 mb-4">上传新证据</h4>
                        <EvidenceUploader
                          evidenceTypes={EVIDENCE_TYPE_CONFIG}
                          maxFiles={10}
                          maxSize={10 * 1024 * 1024}
                          appointmentId={appointment.id}
                          onUploadComplete={fetchDetail}
                        />
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "records" && (
                  <ProcessingTimeline
                    records={(appointment.processing_records || []) as ProcessingRecord[]}
                    attachments={appointment.attachments || []}
                    currentRole={currentRole || undefined}
                  />
                )}

                {activeTab === "audit" && (
                  <AuditRemarkPanel
                    remarks={appointment.audit_remarks || []}
                    onAddRemark={handleAddAuditRemark}
                    showAddForm={true}
                  />
                )}

                {activeTab === "exception" && (
                  <div className="space-y-4">
                    {(appointment.exception_reasons?.length || 0) === 0 ? (
                      <div className="text-center py-12 text-gray-500">
                        <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p>暂无异常记录</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {appointment.exception_reasons?.map((reason) => (
                          <div
                            key={reason.id}
                            className={`rounded-xl border p-5 ${
                              reason.is_resolved
                                ? "bg-green-50 border-green-200"
                                : "bg-red-50 border-red-200"
                            }`}
                          >
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <span className="text-lg">{reason.is_resolved ? "✅" : "⚠️"}</span>
                                <span className="font-semibold text-gray-900">
                                  {reason.exception_type_name}
                                </span>
                              </div>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                  reason.is_resolved
                                    ? "bg-green-100 text-green-700"
                                    : "bg-red-100 text-red-700"
                                }`}
                              >
                                {getExceptionResolveStatusName(
                                  reason.is_resolved ? "RESOLVED" : "PENDING"
                                )}
                              </span>
                            </div>

                            <div className="space-y-3">
                              <div>
                                <p className="text-xs text-gray-500 mb-1">原因描述</p>
                                <p className="text-sm text-gray-700">{reason.reason}</p>
                              </div>
                              {reason.correction_advice && (
                                <div>
                                  <p className="text-xs text-gray-500 mb-1">补正建议</p>
                                  <p className="text-sm text-gray-700">{reason.correction_advice}</p>
                                </div>
                              )}
                              <div className="flex items-center gap-4 text-xs text-gray-500">
                                <span>报告人：{reason.reporter_name || "-"}</span>
                                <span>报告时间：{formatDateTime(reason.created_at)}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <StatusFlowChart
              currentStatus={appointment.status}
              records={(appointment.processing_records || []) as ProcessingRecord[]}
            />

            {availableActions.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <h3 className="text-base font-semibold text-gray-900 mb-4">可用操作</h3>
                <div className="grid grid-cols-2 gap-3">
                  {availableActions.map((actionConfig) => (
                    <button
                      key={actionConfig.action}
                      onClick={() => handleActionClick(actionConfig)}
                      className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${getButtonClass(
                        actionConfig.type
                      )}`}
                    >
                      {actionConfig.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.actionConfig ? `确认${confirmModal.actionConfig.label}` : "请确认"}
        message={confirmModal.actionConfig ? `您确定要对该预约执行"${confirmModal.actionConfig.label}"操作吗？` : ""}
        confirmText={confirmModal.actionConfig ? getActionName(confirmModal.actionConfig.action) : "确认"}
        cancelText="取消"
        type={confirmModal.type}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmModal({ isOpen: false, actionConfig: null, type: "warning" })}
      />

      {confirmModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 mt-48 pointer-events-auto">
            <div className="p-6 border-t border-gray-100">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                处理备注（选填）
              </label>
              <textarea
                value={actionRemark}
                onChange={(e) => setActionRemark(e.target.value)}
                placeholder="请输入处理备注..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                rows={3}
                disabled={processing}
              />
            </div>
          </div>
        </div>
      )}

      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${
            toast.type === "success" ? "bg-green-500 text-white" : "bg-red-500 text-white"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
