export const ROLE_NAMES = {
  registrar: '看车预约登记员',
  auditor: '看车预约审核主管',
  reviewer: '二手车交易平台复核负责人'
};

export const QUEUE_ROLE_NAMES = {
  car_consultant: '车源顾问',
  appraiser: '评估师',
  store_manager: '门店经理'
};

export const STATUS_OPTIONS = [
  { value: '待派发', label: '待派发', color: '#faad14' },
  { value: '处理中', label: '处理中', color: '#1677ff' },
  { value: '已关闭', label: '已关闭', color: '#52c41a' }
];

export const STAGE_OPTIONS = [
  { value: '看车预约', label: '看车预约', color: '#1677ff' },
  { value: '客户确认', label: '客户确认', color: '#722ed1' },
  { value: '成交跟进', label: '成交跟进', color: '#13c2c2' }
];

export const WARNING_OPTIONS = [
  { value: '正常', label: '正常', color: '#52c41a' },
  { value: '临期', label: '临期', color: '#faad14' },
  { value: '逾期', label: '逾期', color: '#ff4d4f' }
];

export const QUEUE_ROLE_OPTIONS = [
  { value: 'car_consultant', label: '车源顾问' },
  { value: 'appraiser', label: '评估师' },
  { value: 'store_manager', label: '门店经理' }
];

export const EXCEPTION_TYPE_OPTIONS = [
  { value: '客户原因', label: '客户原因' },
  { value: '内部原因', label: '内部原因' },
  { value: '资料缺失', label: '资料缺失' },
  { value: '系统问题', label: '系统问题' },
  { value: '复核退回', label: '复核退回' },
  { value: '其他', label: '其他' }
];

export const RESOLVE_STATUS_OPTIONS = [
  { value: '待处理', label: '待处理', color: '#ff4d4f' },
  { value: '处理中', label: '处理中', color: '#faad14' },
  { value: '已解决', label: '已解决', color: '#52c41a' }
];

export const UPLOAD_TYPE_OPTIONS = [
  { value: '预约凭证', label: '预约凭证' },
  { value: '确认凭证', label: '确认凭证' },
  { value: '评估证据', label: '评估证据' },
  { value: '成交证据', label: '成交证据' },
  { value: '付款证据', label: '付款证据' },
  { value: '其他资料', label: '其他资料' }
];

export const DEAL_RESULT_OPTIONS = [
  { value: '已成交', label: '已成交' },
  { value: '未成交-客户另购他车', label: '未成交-客户另购他车' },
  { value: '未成交-价格原因', label: '未成交-价格原因' },
  { value: '未成交-车况原因', label: '未成交-车况原因' },
  { value: '未成交-其他原因', label: '未成交-其他原因' }
];

export const CUSTOMER_CONFIRM_OPTIONS = [
  { value: '未确认', label: '未确认' },
  { value: '确认中', label: '确认中' },
  { value: '已确认', label: '已确认' },
  { value: '已取消', label: '已取消' }
];

export const FOLLOWUP_STATUS_OPTIONS = [
  { value: '未开始', label: '未开始' },
  { value: '进行中', label: '进行中' },
  { value: '已完成', label: '已完成' }
];

export function getUserRoleName(user) {
  if (!user) return '';
  if (user.queue_role) {
    return QUEUE_ROLE_NAMES[user.queue_role] || ROLE_NAMES[user.role] || user.role;
  }
  return ROLE_NAMES[user.role] || user.role;
}

export function getStatusColor(status) {
  const opt = STATUS_OPTIONS.find(o => o.value === status);
  return opt?.color || '#999';
}

export function getStageColor(stage) {
  const opt = STAGE_OPTIONS.find(o => o.value === stage);
  return opt?.color || '#999';
}

export function getWarningColor(level) {
  const opt = WARNING_OPTIONS.find(o => o.value === level);
  return opt?.color || '#999';
}

export function canCreateAppointment(user) {
  return user?.role === 'registrar';
}

export function canCorrectAppointment(user, appointment) {
  if (!user || !appointment) return false;
  return user.role === 'registrar' && appointment.registrar_id === user.id && appointment.status !== '已关闭';
}

export function canAssignAppointment(user, appointment) {
  if (!user || !appointment) return false;
  return user.role === 'auditor' && !user.queue_role && appointment.status === '待派发';
}

export function canAdvanceStage(user, appointment) {
  if (!user || !appointment) return false;
  return user.role === 'auditor' && !user.queue_role && appointment.status === '处理中' && appointment.stage !== '成交跟进';
}

export function canConfirmCustomer(user, appointment) {
  if (!user || !appointment) return false;
  if (appointment.stage !== '客户确认') return false;
  if (user.queue_role === 'appraiser') return appointment.queue_owner_role === 'appraiser';
  if (user.role === 'auditor' && !user.queue_role) return true;
  return false;
}

export function canConfirmDeal(user, appointment) {
  if (!user || !appointment) return false;
  return user.queue_role === 'store_manager' && appointment.stage === '成交跟进' && appointment.queue_owner_role === 'store_manager';
}

export function canArchive(user, appointment) {
  if (!user || !appointment) return false;
  return user.role === 'reviewer' && appointment.status === '处理中' && appointment.stage === '成交跟进';
}

export function canReject(user, appointment) {
  if (!user || !appointment) return false;
  return user.role === 'reviewer' && appointment.status === '处理中';
}

export function canBatchAdvance(user) {
  return user?.role === 'auditor' && !user?.queue_role;
}

export function canViewAppointment(user, appointment) {
  if (!user || !appointment) return false;
  if (user.role === 'reviewer') return true;
  if (user.role === 'auditor' && !user.queue_role) return true;
  if (user.role === 'registrar') {
    return appointment.registrar_id === user.id;
  }
  if (user.queue_role) {
    return appointment.queue_owner_role === user.queue_role
      || appointment.current_handler_id === user.id;
  }
  return false;
}

export function canOperateAppointment(user, appointment) {
  if (!user || !appointment) return false;
  if (appointment.status === '已关闭') return false;
  return canViewAppointment(user, appointment);
}

export function canUploadAttachment(user, appointment) {
  return canOperateAppointment(user, appointment);
}

export function canDeleteAttachment(user, attachment, appointment) {
  if (!user || !attachment) return false;
  if (appointment?.status === '已关闭') return false;
  if (attachment.uploaded_by === user.id) return true;
  if (user.role === 'reviewer') return true;
  if (user.role === 'auditor' && !user.queue_role) return true;
  return false;
}

export function canAddAuditNote(user, appointment) {
  if (!user || !appointment) return false;
  if (appointment.status === '已关闭') return false;
  return canViewAppointment(user, appointment);
}

export function canDeleteAuditNote(user, audit, appointment) {
  if (!user || !audit) return false;
  if (appointment?.status === '已关闭') return false;
  if (audit.created_by === user.id) return true;
  if (user.role === 'reviewer') return true;
  if (user.role === 'auditor' && !user.queue_role) return true;
  return false;
}

export function canAddException(user, appointment) {
  return canOperateAppointment(user, appointment);
}

export function canEditException(user, exception, appointment) {
  if (!user || !exception) return false;
  if (appointment?.status === '已关闭') return false;
  if (user.role === 'reviewer') return true;
  if (user.role === 'auditor' && !user.queue_role) return true;
  if (exception.reported_by === user.id) return true;
  if (exception.handler_id === user.id) return true;
  return false;
}

export function canViewMyQueue(user) {
  return !!user?.queue_role || (user?.role === 'auditor' && !user?.queue_role) || user?.role === 'reviewer';
}
