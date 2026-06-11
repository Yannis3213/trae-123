import dayjs from 'dayjs';
import type { InspectionStatus, UserRole, WarningStatus } from '../types';

export const formatDate = (date: string | Date, format: string = 'YYYY-MM-DD HH:mm:ss'): string => {
  if (!date) return '-';
  return dayjs(date).format(format);
};

export const formatDateOnly = (date: string | Date): string => {
  return formatDate(date, 'YYYY-MM-DD');
};

export const formatDateTime = (date: string | Date): string => {
  return formatDate(date, 'YYYY-MM-DD HH:mm');
};

export const formatStatus = (status: InspectionStatus): string => {
  return status || '-';
};

export const formatRole = (role: UserRole): string => {
  return role || '-';
};

export const formatWarning = (warning: WarningStatus): string => {
  return warning || '-';
};

export const getStatusColor = (status: InspectionStatus): string => {
  const colorMap: Record<InspectionStatus, string> = {
    '草稿': '#909399',
    '待核验': '#E6A23C',
    '核验中': '#409EFF',
    '待复核': '#F56C6C',
    '已归档': '#67C23A',
    '已退回': '#F56C6C',
  };
  return colorMap[status] || '#909399';
};

export const getWarningColor = (warning: WarningStatus): string => {
  const colorMap: Record<WarningStatus, string> = {
    '正常': '#67C23A',
    '临期': '#E6A23C',
    '逾期': '#F56C6C',
  };
  return colorMap[warning] || '#909399';
};

export const getRoleColor = (role: UserRole): string => {
  const colorMap: Record<UserRole, string> = {
    '饲养员': '#409EFF',
    '兽医主管': '#909399',
    '场长': '#67C23A',
  };
  return colorMap[role] || '#909399';
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
};
