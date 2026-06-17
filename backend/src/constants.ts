import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

export const JWT_SECRET = 'exhibition-approval-secret-key-2024';
export const TOKEN_EXPIRES_IN = '24h';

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

export const hashPassword = (password: string): string => {
  return bcrypt.hashSync(password, 10);
};

export const comparePassword = (password: string, hash: string): boolean => {
  return bcrypt.compareSync(password, hash);
};

export const generateToken = (payload: { userId: number; username: string; role: RoleType; name: string }) => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_EXPIRES_IN });
};

export const verifyToken = (token: string) => {
  return jwt.verify(token, JWT_SECRET);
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
