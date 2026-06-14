import dayjs from "dayjs";
import { Role, Status, Action, EvidenceType, ExceptionType } from "./constants";

export const roleNameMap: Record<string, string> = {
  [Role.REGISTRAR]: "访客预约登记员",
  [Role.SUPERVISOR]: "访客预约审核主管",
  [Role.REVIEWER]: "行政后勤中心复核负责人",
};

export const statusNameMap: Record<string, string> = {
  [Status.DRAFT]: "草稿",
  [Status.PENDING_REVIEW]: "待审核",
  [Status.UNDER_REVIEW]: "审核中",
  [Status.PENDING_FINAL_REVIEW]: "待复核",
  [Status.APPROVED]: "审核通过",
  [Status.REJECTED]: "已拒绝",
  [Status.RETURNED_FOR_CORRECTION]: "退回补正",
  [Status.RECEPTION_CONFIRMED]: "接待确认",
  [Status.DEPARTURE_ARCHIVED]: "离场归档",
  [Status.OVERDUE]: "已超期",
  [Status.CANCELLED]: "已取消",
};

export const actionNameMap: Record<string, string> = {
  [Action.CREATE]: "创建",
  [Action.SUBMIT]: "提交审核",
  [Action.REVIEW]: "开始审核",
  [Action.APPROVE]: "审核通过",
  [Action.REJECT]: "拒绝",
  [Action.RETURN]: "退回补正",
  [Action.CORRECT]: "补正",
  [Action.FINAL_APPROVE]: "复核通过",
  [Action.CONFIRM_RECEPTION]: "接待确认",
  [Action.ARCHIVE_DEPARTURE]: "离场归档",
  [Action.CANCEL]: "取消",
  [Action.BATCH_IMPORT]: "批量导入",
  [Action.BATCH_REVIEW]: "批量审核",
};

export const auditRemarkStatusNameMap: Record<string, string> = {
  "待审核": "待审核",
  "审核通过": "审核通过",
  "已同步": "已同步",
};

export const auditRemarkStatusColorMap: Record<string, string> = {
  "待审核": "bg-yellow-100 text-yellow-800",
  "审核通过": "bg-green-100 text-green-800",
  "已同步": "bg-blue-100 text-blue-800",
};

export const exceptionTypeNameMap: Record<string, string> = {
  [ExceptionType.MISSING_MATERIALS]: "材料缺失",
  [ExceptionType.STATUS_CONFLICT]: "状态冲突",
  [ExceptionType.UNAUTHORIZED_OPERATION]: "越权操作",
  [ExceptionType.OVERDUE]: "超期未处理",
  [ExceptionType.DUPLICATE_SUBMISSION]: "重复提交",
  [ExceptionType.VERSION_CONFLICT]: "版本冲突",
  [ExceptionType.INVALID_DATA]: "数据无效",
  [ExceptionType.BATCH_CONFLICT]: "批次冲突",
  [ExceptionType.ONLINE_OFFLINE_CONFLICT]: "线上线下冲突",
};

export const exceptionResolveStatusNameMap: Record<string, string> = {
  PENDING: "待解决",
  RESOLVED: "已解决",
};

export function getAuditRemarkStatusName(status: string): string {
  return auditRemarkStatusNameMap[status] || status;
}

export function getAuditRemarkStatusColor(status: string): string {
  return auditRemarkStatusColorMap[status] || "bg-gray-100 text-gray-800";
}

export function getExceptionResolveStatusName(status: string): string {
  return exceptionResolveStatusNameMap[status] || status;
}

export const evidenceTypeNameMap: Record<string, string> = {
  [EvidenceType.ID_CARD]: "身份证",
  [EvidenceType.VISITOR_FORM]: "访客登记表",
  [EvidenceType.APPROVAL_LETTER]: "来访审批单",
  [EvidenceType.HEALTH_CERT]: "健康证明",
  [EvidenceType.VEHICLE_PERMIT]: "车辆通行证",
  [EvidenceType.OTHER]: "其他",
};

export const statusColorMap: Record<string, string> = {
  [Status.DRAFT]: "bg-gray-100 text-gray-800",
  [Status.PENDING_REVIEW]: "bg-yellow-100 text-yellow-800",
  [Status.UNDER_REVIEW]: "bg-orange-100 text-orange-800",
  [Status.PENDING_FINAL_REVIEW]: "bg-blue-100 text-blue-800",
  [Status.APPROVED]: "bg-green-100 text-green-800",
  [Status.REJECTED]: "bg-red-100 text-red-800",
  [Status.RETURNED_FOR_CORRECTION]: "bg-purple-100 text-purple-800",
  [Status.RECEPTION_CONFIRMED]: "bg-indigo-100 text-indigo-800",
  [Status.DEPARTURE_ARCHIVED]: "bg-gray-200 text-gray-700",
  [Status.OVERDUE]: "bg-red-200 text-red-900",
  [Status.CANCELLED]: "bg-gray-100 text-gray-600",
};

export function getRoleName(role: string): string {
  return roleNameMap[role] || role;
}

export function getStatusName(status: string): string {
  return statusNameMap[status] || status;
}

export function getActionName(action: string): string {
  return actionNameMap[action] || action;
}

export function getEvidenceTypeName(type: string): string {
  return evidenceTypeNameMap[type] || type;
}

export function getStatusColor(status: string): string {
  return statusColorMap[status] || "bg-gray-100 text-gray-800";
}

export function getExceptionTypeName(type: string): string {
  return exceptionTypeNameMap[type] || type;
}

export function formatDate(date: string | Date, format: string = "YYYY-MM-DD"): string {
  if (!date) return "";
  return dayjs(date).format(format);
}

export function formatDateTime(date: string | Date, format: string = "YYYY-MM-DD HH:mm:ss"): string {
  if (!date) return "";
  return dayjs(date).format(format);
}

export function formatTime(date: string | Date, format: string = "HH:mm:ss"): string {
  if (!date) return "";
  return dayjs(date).format(format);
}

export function formatFileSize(bytes: number): string {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

export function maskPhone(phone: string): string {
  if (!phone || phone.length < 11) return phone;
  return phone.replace(/(\d{3})\d{4}(\d{4})/, "$1****$2");
}

export function maskIdCard(idCard: string): string {
  if (!idCard || idCard.length < 15) return idCard;
  if (idCard.length === 18) {
    return idCard.replace(/(\d{6})\d{8}(\d{4})/, "$1********$2");
  }
  return idCard.replace(/(\d{6})\d{6}(\d{3})/, "$1******$2");
}

export function getRequiredEvidenceByStatus(status: string): string[] {
  const required: Record<string, string[]> = {
    [Status.PENDING_REVIEW]: [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM],
    [Status.PENDING_FINAL_REVIEW]: [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM, EvidenceType.APPROVAL_LETTER],
    [Status.APPROVED]: [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM, EvidenceType.APPROVAL_LETTER],
  };
  return required[status] || [];
}
