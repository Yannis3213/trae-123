import dayjs from 'dayjs';
import { LeaseStatus, ProcessStage, UserRole, ExceptionType } from '@/types';

export const formatDate = (date?: string | Date, format = 'YYYY-MM-DD HH:mm:ss') => {
  if (!date) return '-';
  return dayjs(date).format(format);
};

export const formatFileSize = (bytes?: number) => {
  if (!bytes) return '-';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
};

export const statusColorMap: Record<LeaseStatus, string> = {
  [LeaseStatus.PENDING]: 'orange',
  [LeaseStatus.APPROVED]: 'blue',
  [LeaseStatus.SYNCED]: 'green',
};

export const statusTextMap: Record<LeaseStatus, string> = {
  [LeaseStatus.PENDING]: '待审核',
  [LeaseStatus.APPROVED]: '审核通过',
  [LeaseStatus.SYNCED]: '已同步',
};

export const stageColorMap: Record<ProcessStage, string> = {
  [ProcessStage.TENANT_SIGNING]: 'purple',
  [ProcessStage.ROOM_STATUS_CONFIRM]: 'cyan',
  [ProcessStage.CHECKIN_HANDOVER]: 'geekblue',
};

export const stageTextMap: Record<ProcessStage, string> = {
  [ProcessStage.TENANT_SIGNING]: '租客签约',
  [ProcessStage.ROOM_STATUS_CONFIRM]: '房态确认',
  [ProcessStage.CHECKIN_HANDOVER]: '入住交接',
};

export const roleTextMap: Record<UserRole, string> = {
  [UserRole.RENTAL_CLERK]: '租务专员',
  [UserRole.MAINTENANCE_COORDINATOR]: '维修协调员',
  [UserRole.STORE_MANAGER]: '门店经理',
  [UserRole.ADMIN]: '系统管理员',
};

export const roleColorMap: Record<UserRole, string> = {
  [UserRole.RENTAL_CLERK]: 'purple',
  [UserRole.MAINTENANCE_COORDINATOR]: 'cyan',
  [UserRole.STORE_MANAGER]: 'gold',
  [UserRole.ADMIN]: 'red',
};

export const exceptionTypeTextMap: Record<ExceptionType, string> = {
  [ExceptionType.MATERIAL]: '材料问题',
  [ExceptionType.PERMISSION]: '权限问题',
  [ExceptionType.TIMELIMIT]: '时限问题',
  [ExceptionType.STATUS]: '状态问题',
};

export const exceptionTypeColorMap: Record<ExceptionType, string> = {
  [ExceptionType.MATERIAL]: 'orange',
  [ExceptionType.PERMISSION]: 'red',
  [ExceptionType.TIMELIMIT]: 'magenta',
  [ExceptionType.STATUS]: 'volcano',
};

export const roomStatusColorMap: Record<string, string> = {
  空房: 'green',
  已租: 'blue',
  维修中: 'red',
};

export const maskIdCard = (idCard?: string) => {
  if (!idCard) return '-';
  if (idCard.length <= 10) return idCard;
  return idCard.slice(0, 6) + '********' + idCard.slice(-4);
};

export const maskPhone = (phone?: string) => {
  if (!phone) return '-';
  if (phone.length <= 7) return phone;
  return phone.slice(0, 3) + '****' + phone.slice(-4);
};
