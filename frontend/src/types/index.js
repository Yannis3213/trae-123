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
  COMPLETED: 'completed',
  REJECTED: 'rejected',
};

export const OrderStatusLabels = {
  [OrderStatus.PENDING_CORRECTION]: '待补正',
  [OrderStatus.UNDER_REVIEW]: '复核中',
  [OrderStatus.COMPLETED]: '办结',
  [OrderStatus.REJECTED]: '已退回',
};

export const OrderStatusColors = {
  [OrderStatus.PENDING_CORRECTION]: 'orange',
  [OrderStatus.UNDER_REVIEW]: 'blue',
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
