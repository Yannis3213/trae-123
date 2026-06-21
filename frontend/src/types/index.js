import dayjs from 'dayjs';

export const UserRole = {
  OPTOMETRIST: 'optometrist',
  OPHTHALMOLOGIST: 'ophthalmologist',
  OPERATIONS_MANAGER: 'operations_manager',
};

export const UserRoleLabels = {
  [UserRole.OPTOMETRIST]: '验光师',
  [UserRole.OPHTHALMOLOGIST]: '眼科医生',
  [UserRole.OPERATIONS_MANAGER]: '运营主管',
};

export const OrderStatus = {
  PENDING_CORRECTION: 'pending_correction',
  UNDER_REVIEW: 'under_review',
  DOCTOR_APPROVED: 'doctor_approved',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
};

export const OrderStatusLabels = {
  [OrderStatus.PENDING_CORRECTION]: '待补正',
  [OrderStatus.UNDER_REVIEW]: '医生复核中',
  [OrderStatus.DOCTOR_APPROVED]: '待主管办结',
  [OrderStatus.COMPLETED]: '已办结',
  [OrderStatus.REJECTED]: '已退回',
};

export const OrderStatusColors = {
  [OrderStatus.PENDING_CORRECTION]: 'orange',
  [OrderStatus.UNDER_REVIEW]: 'blue',
  [OrderStatus.DOCTOR_APPROVED]: 'cyan',
  [OrderStatus.COMPLETED]: 'green',
  [OrderStatus.REJECTED]: 'red',
};

export const ProcessAction = {
  SUBMIT_FOR_REVIEW: 'submit_for_review',
  APPROVE: 'approve',
  REJECT: 'reject',
  COMPLETE: 'complete',
  SEND_BACK_FOR_CORRECTION: 'send_back_for_correction',
};

export const ProcessActionLabels = {
  [ProcessAction.SUBMIT_FOR_REVIEW]: '提交复核',
  [ProcessAction.APPROVE]: '通过处理',
  [ProcessAction.REJECT]: '拒绝处理',
  [ProcessAction.COMPLETE]: '办结',
  [ProcessAction.SEND_BACK_FOR_CORRECTION]: '退回补正',
};

export const ExceptionType = {
  MISSING_EVIDENCE: 'missing_evidence',
  PERMISSION_DENIED: 'permission_denied',
  VERSION_CONFLICT: 'version_conflict',
  STATUS_CONFLICT: 'status_conflict',
  DUPLICATE_RECORD: 'duplicate_record',
  OVERWRITE_ATTEMPT: 'overwrite_attempt',
  DEADLINE_EXCEEDED: 'deadline_exceeded',
};

export const ExceptionTypeLabels = {
  [ExceptionType.MISSING_EVIDENCE]: '缺证据',
  [ExceptionType.PERMISSION_DENIED]: '越权',
  [ExceptionType.VERSION_CONFLICT]: '旧版本',
  [ExceptionType.STATUS_CONFLICT]: '状态冲突',
  [ExceptionType.DUPLICATE_RECORD]: '重复补录',
  [ExceptionType.OVERWRITE_ATTEMPT]: '覆盖写入',
  [ExceptionType.DEADLINE_EXCEEDED]: '超时',
};

export const ExceptionTypeColors = {
  [ExceptionType.MISSING_EVIDENCE]: 'orange',
  [ExceptionType.PERMISSION_DENIED]: 'red',
  [ExceptionType.VERSION_CONFLICT]: 'purple',
  [ExceptionType.STATUS_CONFLICT]: 'blue',
  [ExceptionType.DUPLICATE_RECORD]: 'orange',
  [ExceptionType.OVERWRITE_ATTEMPT]: 'red',
  [ExceptionType.DEADLINE_EXCEEDED]: 'red',
};

export const getExceptionTypeColor = (type) => ExceptionTypeColors[type] || 'default';
export const getExceptionTypeLabel = (type) => ExceptionTypeLabels[type] || type;

export const ModuleStatus = {
  COMPLETE: 'complete',
  INCOMPLETE: 'incomplete',
  OVERDUE: 'overdue',
  NOT_STARTED: 'not_started',
};

export const renderExamTag = (exam) => exam
  ? { color: 'green', text: '已完善' }
  : { color: 'orange', text: '待补充' };

export const renderLensTag = (lens) => {
  if (!lens) return { color: 'red', text: '缺失' };
  try {
    const l = typeof lens === 'string' ? JSON.parse(lens) : lens;
    if (l.order_deadline && dayjs(l.order_deadline).isBefore(dayjs())) {
      return { color: 'red', text: '已超时' };
    }
  } catch (_) {}
  return { color: 'green', text: '已完善' };
};

export const renderPickupTag = (pickup) => pickup
  ? { color: 'green', text: '已通知' }
  : { color: 'default', text: '未发起' };

const renderEvidenceCount = (atts) => {
  const n = Array.isArray(atts) ? atts.length : 0;
  if (n === 0) return { color: 'orange', text: '缺证据', count: 0 };
  return { color: 'green', text: `${n} 份`, count: n };
};

export const renderExamEvidenceTag = (atts) => renderEvidenceCount(atts);
export const renderLensEvidenceTag = (atts) => renderEvidenceCount(atts);
export const renderPickupEvidenceTag = (atts) => renderEvidenceCount(atts);

export const AttachmentCategory = {
  EXAM_EVIDENCE: 'exam_evidence',
  LENS_ORDER_EVIDENCE: 'lens_order_evidence',
  PICKUP_EVIDENCE: 'pickup_evidence',
};

export const AttachmentCategoryLabels = {
  [AttachmentCategory.EXAM_EVIDENCE]: '验光档案证据',
  [AttachmentCategory.LENS_ORDER_EVIDENCE]: '镜片订购证据',
  [AttachmentCategory.PICKUP_EVIDENCE]: '取镜签收回执',
};

export const AttachmentCategoryUploadHint = {
  [AttachmentCategory.EXAM_EVIDENCE]: '支持上传：验光单、验光原始记录、眼轴长测量报告、瞳距记录单等',
  [AttachmentCategory.LENS_ORDER_EVIDENCE]: '支持上传：镜片订购确认单、定制合同、供应商发货单、品牌授权书等',
  [AttachmentCategory.PICKUP_EVIDENCE]: '支持上传：取镜签收回执、短信回执截图、通话录音转录件、取镜照片等',
};
