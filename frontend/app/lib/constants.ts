export const ROLES = {
  REGISTRAR: 'registrar',
  SUPERVISOR: 'supervisor',
  REVIEWER: 'reviewer'
} as const;

export type RoleType = typeof ROLES[keyof typeof ROLES];

export const ROLE_NAMES: Record<RoleType, string> = {
  [ROLES.REGISTRAR]: '搭建审批登记员',
  [ROLES.SUPERVISOR]: '搭建审批审核主管',
  [ROLES.REVIEWER]: '展会主办方复核负责人'
};

export const ROLE_DESC: Record<RoleType, string> = {
  [ROLES.REGISTRAR]: '展商服务 · 维护入口数据',
  [ROLES.SUPERVISOR]: '搭建审核 · 核对过程办理',
  [ROLES.REVIEWER]: '项目负责人 · 确认结果归档'
};

export const APPROVAL_STATUS = {
  DRAFT: 'draft',
  SUPPLEMENT: 'supplement',
  PENDING_REVIEW: 'pending_review',
  ARCHIVED: 'archived'
} as const;

export type ApprovalStatus = typeof APPROVAL_STATUS[keyof typeof APPROVAL_STATUS];

export const APPROVAL_STATUS_NAMES: Record<ApprovalStatus, string> = {
  [APPROVAL_STATUS.DRAFT]: '草稿',
  [APPROVAL_STATUS.SUPPLEMENT]: '退回补正',
  [APPROVAL_STATUS.PENDING_REVIEW]: '待复核',
  [APPROVAL_STATUS.ARCHIVED]: '已归档'
};

export const APPROVAL_STATUS_COLORS: Record<ApprovalStatus, string> = {
  [APPROVAL_STATUS.DRAFT]: 'bg-gray-100 text-gray-700 border-gray-200',
  [APPROVAL_STATUS.SUPPLEMENT]: 'bg-amber-100 text-amber-700 border-amber-200',
  [APPROVAL_STATUS.PENDING_REVIEW]: 'bg-blue-100 text-blue-700 border-blue-200',
  [APPROVAL_STATUS.ARCHIVED]: 'bg-emerald-100 text-emerald-700 border-emerald-200'
};

export const REVIEW_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected'
} as const;

export type ReviewStatus = typeof REVIEW_STATUS[keyof typeof REVIEW_STATUS];

export const REVIEW_STATUS_NAMES: Record<ReviewStatus, string> = {
  [REVIEW_STATUS.PENDING]: '待处理',
  [REVIEW_STATUS.APPROVED]: '已通过',
  [REVIEW_STATUS.REJECTED]: '已驳回'
};

export const REVIEW_STATUS_COLORS: Record<ReviewStatus, string> = {
  [REVIEW_STATUS.PENDING]: 'bg-gray-100 text-gray-600',
  [REVIEW_STATUS.APPROVED]: 'bg-emerald-100 text-emerald-700',
  [REVIEW_STATUS.REJECTED]: 'bg-red-100 text-red-700'
};

export const URGENCY_LEVEL = {
  NORMAL: 'normal',
  WARNING: 'warning',
  OVERDUE: 'overdue'
} as const;

export type UrgencyLevel = typeof URGENCY_LEVEL[keyof typeof URGENCY_LEVEL];

export const URGENCY_NAMES: Record<UrgencyLevel, string> = {
  [URGENCY_LEVEL.NORMAL]: '正常',
  [URGENCY_LEVEL.WARNING]: '临期',
  [URGENCY_LEVEL.OVERDUE]: '逾期'
};

export const URGENCY_COLORS: Record<UrgencyLevel, string> = {
  [URGENCY_LEVEL.NORMAL]: 'bg-emerald-500',
  [URGENCY_LEVEL.WARNING]: 'bg-amber-500',
  [URGENCY_LEVEL.OVERDUE]: 'bg-red-500'
};

export const URGENCY_TEXT_COLORS: Record<UrgencyLevel, string> = {
  [URGENCY_LEVEL.NORMAL]: 'text-emerald-600',
  [URGENCY_LEVEL.WARNING]: 'text-amber-600',
  [URGENCY_LEVEL.OVERDUE]: 'text-red-600'
};

export const MODULE_NAMES: Record<string, string> = {
  'build_application': '搭建申请',
  'drawing_review': '图纸审核',
  'entry_release': '进场放行'
};

export const MODULE_KEYS = {
  BUILD: 'build_application',
  DRAWING: 'drawing_review',
  ENTRY: 'entry_release'
} as const;

export type ModuleKey = typeof MODULE_KEYS[keyof typeof MODULE_KEYS];

export const ALLOWED_ACTIONS = {
  EDIT: 'edit',
  DELETE: 'delete',
  SUBMIT: 'submit',
  SAVE_DRAFT: 'save_draft',
  RESUBMIT: 'resubmit',
  SUPPLEMENT: 'supplement',
  PROCESS: 'process',
  ARCHIVE: 'archive',
  RETURN: 'return'
} as const;

export type AllowedAction = typeof ALLOWED_ACTIONS[keyof typeof ALLOWED_ACTIONS];

export const ACTION_LABELS: Record<AllowedAction, string> = {
  [ALLOWED_ACTIONS.EDIT]: '编辑',
  [ALLOWED_ACTIONS.DELETE]: '删除',
  [ALLOWED_ACTIONS.SUBMIT]: '提交',
  [ALLOWED_ACTIONS.SAVE_DRAFT]: '暂存',
  [ALLOWED_ACTIONS.RESUBMIT]: '补正提交',
  [ALLOWED_ACTIONS.SUPPLEMENT]: '退回补正',
  [ALLOWED_ACTIONS.PROCESS]: '办理送审',
  [ALLOWED_ACTIONS.ARCHIVE]: '归档',
  [ALLOWED_ACTIONS.RETURN]: '退回'
};

export const API_BASE = '/api';
