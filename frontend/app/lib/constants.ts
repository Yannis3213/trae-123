export type RoleType = 'registrar' | 'supervisor' | 'reviewer';

export const ROLE_NAMES: Record<RoleType, string> = {
  registrar: '搭建审批登记员',
  supervisor: '搭建审批审核主管',
  reviewer: '展会主办方复核负责人'
};

export const ROLE_DESC: Record<RoleType, string> = {
  registrar: '展商服务 · 维护入口数据',
  supervisor: '搭建审核 · 核对过程办理',
  reviewer: '项目负责人 · 确认结果归档'
};

export type ApprovalStatus = 'draft' | 'supplement' | 'pending_review' | 'archived';

export const APPROVAL_STATUS_NAMES: Record<ApprovalStatus, string> = {
  draft: '草稿',
  supplement: '退回补正',
  pending_review: '待复核',
  archived: '已归档'
};

export const APPROVAL_STATUS_COLORS: Record<ApprovalStatus, string> = {
  draft: 'bg-gray-100 text-gray-700 border-gray-200',
  supplement: 'bg-amber-100 text-amber-700 border-amber-200',
  pending_review: 'bg-blue-100 text-blue-700 border-blue-200',
  archived: 'bg-emerald-100 text-emerald-700 border-emerald-200'
};

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export const REVIEW_STATUS_NAMES: Record<ReviewStatus, string> = {
  pending: '待处理',
  approved: '已通过',
  rejected: '已驳回'
};

export const REVIEW_STATUS_COLORS: Record<ReviewStatus, string> = {
  pending: 'bg-gray-100 text-gray-600',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700'
};

export type UrgencyLevel = 'normal' | 'warning' | 'overdue';

export const URGENCY_NAMES: Record<UrgencyLevel, string> = {
  normal: '正常',
  warning: '临期',
  overdue: '逾期'
};

export const URGENCY_COLORS: Record<UrgencyLevel, string> = {
  normal: 'bg-emerald-500',
  warning: 'bg-amber-500',
  overdue: 'bg-red-500'
};

export const URGENCY_TEXT_COLORS: Record<UrgencyLevel, string> = {
  normal: 'text-emerald-600',
  warning: 'text-amber-600',
  overdue: 'text-red-600'
};

export const MODULE_NAMES: Record<string, string> = {
  'build_application': '搭建申请',
  'drawing_review': '图纸审核',
  'entry_release': '进场放行'
};

export const API_BASE = '/api';
