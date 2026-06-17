import dayjs from 'dayjs';
import { URGENCY_LEVEL, UrgencyLevel, APPROVAL_STATUS, ROLES, SYSTEM_ACTOR } from './constants.js';

export const calcUrgency = (deadline: string): UrgencyLevel => {
  const now = dayjs();
  const dl = dayjs(deadline);
  const diffDays = dl.diff(now, 'day');
  if (diffDays < 0) return URGENCY_LEVEL.OVERDUE;
  if (diffDays <= 2) return URGENCY_LEVEL.WARNING;
  return URGENCY_LEVEL.NORMAL;
};

export const generateFormNo = (): string => {
  const date = dayjs().format('YYYYMMDD');
  const rand = Math.floor(Math.random() * 9000 + 1000);
  return `DJSP-${date}-${rand}`;
};

export const nowStr = (): string => {
  return dayjs().format('YYYY-MM-DD HH:mm:ss');
};

export const validateDeadline = (deadline: string): { valid: boolean; message?: string } => {
  if (!deadline) return { valid: false, message: '截止日期不能为空' };
  const dl = dayjs(deadline);
  if (!dl.isValid()) return { valid: false, message: '截止日期格式不正确' };
  return { valid: true };
};

export const calcResponsible = (status: string, createdBy: string, currentHandler?: string): string => {
  switch (status) {
    case APPROVAL_STATUS.DRAFT:
    case APPROVAL_STATUS.SUPPLEMENT:
      return createdBy;
    case APPROVAL_STATUS.PENDING_REVIEW:
      return currentHandler || ROLES.REVIEWER;
    case APPROVAL_STATUS.ARCHIVED:
      return SYSTEM_ACTOR;
    default:
      return createdBy;
  }
};
