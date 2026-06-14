export const ROLES = {
  CUSTOMER_SERVICE: 'customer_service',
  SAFETY_SUPERVISOR: 'safety_supervisor',
  OPERATIONS_MANAGER: 'operations_manager',
};

export const ROLE_LABELS = {
  [ROLES.CUSTOMER_SERVICE]: '客服坐席',
  [ROLES.SAFETY_SUPERVISOR]: '安检主管',
  [ROLES.OPERATIONS_MANAGER]: '运营负责人',
};

export const STATUS_LABELS = {
  pending_dispatch: '待派发',
  material_missing: '缺材料',
  processing: '处理中',
  returned_correction: '退回补正',
  timeout_overdue: '超时逾期',
  closed: '已关闭',
};

export const EVIDENCE_TYPE_LABELS = {
  customer_application: '客户申请单',
  identity_verification: '身份核验',
  site_survey: '现场勘查',
  meter_replacement: '气表更换',
  construction_dispatch: '施工派单',
  acceptance_confirmation: '验收确认',
  pressure_test: '试压检测',
  other: '其他附件',
};

export const STATUS_TRANSITIONS = {
  pending_dispatch: {
    [ROLES.CUSTOMER_SERVICE]: ['material_missing', 'processing'],
    [ROLES.SAFETY_SUPERVISOR]: [],
    [ROLES.OPERATIONS_MANAGER]: [],
  },
  material_missing: {
    [ROLES.CUSTOMER_SERVICE]: ['pending_dispatch', 'processing'],
    [ROLES.SAFETY_SUPERVISOR]: [],
    [ROLES.OPERATIONS_MANAGER]: [],
  },
  processing: {
    [ROLES.CUSTOMER_SERVICE]: ['returned_correction'],
    [ROLES.SAFETY_SUPERVISOR]: ['processing'],
    [ROLES.OPERATIONS_MANAGER]: ['closed', 'returned_correction', 'timeout_overdue'],
  },
  returned_correction: {
    [ROLES.CUSTOMER_SERVICE]: ['processing', 'material_missing'],
    [ROLES.SAFETY_SUPERVISOR]: [],
    [ROLES.OPERATIONS_MANAGER]: [],
  },
  timeout_overdue: {
    [ROLES.CUSTOMER_SERVICE]: [],
    [ROLES.SAFETY_SUPERVISOR]: [],
    [ROLES.OPERATIONS_MANAGER]: ['closed', 'processing'],
  },
  closed: {
    [ROLES.CUSTOMER_SERVICE]: [],
    [ROLES.SAFETY_SUPERVISOR]: [],
    [ROLES.OPERATIONS_MANAGER]: ['processing'],
  },
};

export const ACTION_PERMISSIONS = {
  dispatch: [ROLES.CUSTOMER_SERVICE],
  submit_material: [ROLES.CUSTOMER_SERVICE],
  return_material: [ROLES.CUSTOMER_SERVICE, ROLES.SAFETY_SUPERVISOR],
  start_process: [ROLES.SAFETY_SUPERVISOR],
  verify_meter: [ROLES.SAFETY_SUPERVISOR],
  verify_dispatch: [ROLES.SAFETY_SUPERVISOR],
  confirm_acceptance: [ROLES.OPERATIONS_MANAGER],
  assign_handler: [ROLES.CUSTOMER_SERVICE, ROLES.OPERATIONS_MANAGER],
  return_correction: [ROLES.SAFETY_SUPERVISOR, ROLES.OPERATIONS_MANAGER],
  mark_timeout: [ROLES.OPERATIONS_MANAGER],
  close: [ROLES.OPERATIONS_MANAGER],
  reopen: [ROLES.OPERATIONS_MANAGER],
  batch_verify: [ROLES.CUSTOMER_SERVICE, ROLES.OPERATIONS_MANAGER],
  batch_dispatch: [ROLES.CUSTOMER_SERVICE],
  batch_acceptance: [ROLES.OPERATIONS_MANAGER],
};

export function canTransition(fromStatus, toStatus, role) {
  const allowed = STATUS_TRANSITIONS[fromStatus]?.[role] || [];
  return allowed.includes(toStatus);
}

export function canPerformAction(action, role) {
  const allowed = ACTION_PERMISSIONS[action] || [];
  return allowed.includes(role);
}
