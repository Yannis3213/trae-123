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

export const ACTION_BTN_CLASS: Record<AllowedAction, string> = {
  [ALLOWED_ACTIONS.EDIT]: 'btn-default',
  [ALLOWED_ACTIONS.SAVE_DRAFT]: 'btn-default',
  [ALLOWED_ACTIONS.DELETE]: 'btn-danger',
  [ALLOWED_ACTIONS.ARCHIVE]: 'btn-success',
  [ALLOWED_ACTIONS.SUBMIT]: 'btn-primary',
  [ALLOWED_ACTIONS.RESUBMIT]: 'btn-primary',
  [ALLOWED_ACTIONS.PROCESS]: 'btn-warning',
  [ALLOWED_ACTIONS.SUPPLEMENT]: 'btn-warning',
  [ALLOWED_ACTIONS.RETURN]: 'btn-danger'
};

export const ACTION_VARIANTS: Record<AllowedAction, string> = {
  [ALLOWED_ACTIONS.EDIT]: 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100',
  [ALLOWED_ACTIONS.SAVE_DRAFT]: 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100',
  [ALLOWED_ACTIONS.DELETE]: 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100',
  [ALLOWED_ACTIONS.ARCHIVE]: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
  [ALLOWED_ACTIONS.SUBMIT]: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
  [ALLOWED_ACTIONS.RESUBMIT]: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
  [ALLOWED_ACTIONS.PROCESS]: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100',
  [ALLOWED_ACTIONS.SUPPLEMENT]: 'bg-orange-50 text-orange-600 border-orange-200 hover:bg-orange-100',
  [ALLOWED_ACTIONS.RETURN]: 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
};

export const ACTION_CONFIRM: Partial<Record<AllowedAction, { title: string; content?: string; type: 'default' | 'danger' }>> = {
  [ALLOWED_ACTIONS.DELETE]: { title: '⚠ 删除确认', type: 'danger' },
  [ALLOWED_ACTIONS.SUPPLEMENT]: { title: '退回补正确认', type: 'default' },
  [ALLOWED_ACTIONS.RETURN]: { title: '退回确认', type: 'danger' },
  [ALLOWED_ACTIONS.ARCHIVE]: { title: '确认归档', type: 'default' },
  [ALLOWED_ACTIONS.PROCESS]: { title: '确认办理送审', type: 'default' },
  [ALLOWED_ACTIONS.SUBMIT]: { title: '确认提交', type: 'default' },
  [ALLOWED_ACTIONS.RESUBMIT]: { title: '确认补正提交', type: 'default' },
};

export const ACTION_DETAIL_LABELS: Record<AllowedAction, string> = {
  [ALLOWED_ACTIONS.EDIT]: '编辑',
  [ALLOWED_ACTIONS.DELETE]: '删除',
  [ALLOWED_ACTIONS.SUBMIT]: '提交审批',
  [ALLOWED_ACTIONS.SAVE_DRAFT]: '暂存草稿',
  [ALLOWED_ACTIONS.RESUBMIT]: '补正后重新提交',
  [ALLOWED_ACTIONS.SUPPLEMENT]: '退回补正',
  [ALLOWED_ACTIONS.PROCESS]: '办理送复核',
  [ALLOWED_ACTIONS.ARCHIVE]: '确认归档',
  [ALLOWED_ACTIONS.RETURN]: '复核退回'
};

export const API_BASE = '/api';
