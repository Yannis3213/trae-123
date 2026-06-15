export const ROLES = {
  REGISTRAR: 'registrar',
  SUPERVISOR: 'supervisor',
  REVIEWER: 'reviewer',
  CREDIT_OFFICER: 'credit_officer',
  RISK_AUDITOR: 'risk_auditor',
};

export const ROLE_NAMES = {
  registrar: '贷后跟进登记员',
  supervisor: '贷后跟进审核主管',
  reviewer: '小贷公司复核负责人',
  credit_officer: '信贷员',
  risk_auditor: '风控审核员',
};

export const STATUS = {
  DRAFT: 'draft',
  PENDING_AUDIT: 'pending_audit',
  PENDING_CORRECTION: 'pending_correction',
  UNDER_REVIEW: 'under_review',
  COMPLETED: 'completed',
};

export const STATUS_NAMES = {
  draft: '草稿',
  pending_audit: '待审核',
  pending_correction: '待补正',
  under_review: '复核中',
  completed: '办结',
};

export const FOLLOWUP_TYPES = {
  RETURN_VISIT: 'return_visit',
  RISK_WARNING: 'risk_warning',
  COLLECTION: 'collection',
};

export const FOLLOWUP_TYPE_NAMES = {
  return_visit: '贷后回访',
  risk_warning: '风险预警',
  collection: '催收跟进',
};

export const URGENCY = {
  NORMAL: 'normal',
  APPROACHING: 'approaching',
  OVERDUE: 'overdue',
};

export const URGENCY_NAMES = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};
