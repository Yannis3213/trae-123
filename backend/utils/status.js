const STATUS_MAP = {
  DRAFT: '待提交',
  PENDING_CONFIRMATION: '待确认',
  ACCOUNT_PERIOD_PROCESSING: '账期授信中',
  LIMIT_REVIEW_PROCESSING: '额度审核中',
  EFFECTIVE_CONFIRMATION: '生效确认中',
  PENDING_REVIEW: '待复核',
  ABNORMAL: '异常',
  PENDING_CORRECTION: '待补正',
  RECHECKED: '已复查',
  EFFECTIVE: '已生效',
  REJECTED: '已驳回'
};

const ROLE_MAP = {
  credit_clerk: '授信登记员',
  credit_supervisor: '授信审核主管',
  platform_reviewer: 'B2B平台复核负责人',
  merchant_operations: '商家运营',
  platform_investment: '平台招商'
};

const MODULE_MAP = {
  account_period: '放账期授信',
  limit_review: '额度审核',
  effective_confirmation: '生效确认'
};

const EXCEPTION_TYPE_MAP = {
  MISSING_MATERIAL: '材料缺失',
  OVERTIME: '超时未处理',
  EXPIRED: '逾期',
  STATUS_CONFLICT: '状态冲突',
  VERSION_CONFLICT: '版本冲突',
  DUPLICATE_SUBMIT: '重复提交',
  EVIDENCE_MISSING: '证据缺失',
  DUPLICATE_BACKFILL: '重复回填',
  ONLINE_OFFLINE_CONFLICT: '线上线下冲突',
  OVERWRITE_REQUEST: '覆盖请求'
};

function getStatusText(status) {
  return STATUS_MAP[status] || status;
}

function getRoleText(role) {
  return ROLE_MAP[role] || role;
}

function getModuleText(moduleType) {
  return MODULE_MAP[moduleType] || moduleType;
}

function getExceptionTypeText(type) {
  return EXCEPTION_TYPE_MAP[type] || type;
}

const STATUS_COLORS = {
  DRAFT: '#9ca3af',
  PENDING_CONFIRMATION: '#3b82f6',
  ACCOUNT_PERIOD_PROCESSING: '#f97316',
  LIMIT_REVIEW_PROCESSING: '#f97316',
  EFFECTIVE_CONFIRMATION: '#8b5cf6',
  PENDING_REVIEW: '#eab308',
  ABNORMAL: '#ef4444',
  PENDING_CORRECTION: '#92400e',
  RECHECKED: '#22c55e',
  EFFECTIVE: '#22c55e',
  REJECTED: '#6b7280'
};

module.exports = {
  STATUS_MAP,
  ROLE_MAP,
  MODULE_MAP,
  EXCEPTION_TYPE_MAP,
  getStatusText,
  getRoleText,
  getModuleText,
  getExceptionTypeText,
  STATUS_COLORS
};
