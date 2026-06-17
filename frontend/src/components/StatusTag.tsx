import React from 'react';
import { Tag } from 'antd';
import { ComplaintStatus } from '@/types';

export type StatusTagColor = 'default' | 'processing' | 'success' | 'error' | 'warning';

export const STATUS_CONFIG: Record<
  string,
  { label: string; color: StatusTagColor }
> = {
  '待提交': { label: '待提交', color: 'default' },
  '重新提交': { label: '重新提交', color: 'processing' },
  '待质检': { label: '待质检', color: 'warning' },
  '已退回': { label: '已退回', color: 'error' },
  '待复核': { label: '待复核', color: 'warning' },
  '主管退回': { label: '主管退回', color: 'error' },
  '已完成': { label: '已完成', color: 'success' },
};

export const getStatusLabel = (status: ComplaintStatus | string): string => {
  return STATUS_CONFIG[status]?.label || status;
};

export const getStatusColor = (status: ComplaintStatus | string): StatusTagColor => {
  return STATUS_CONFIG[status]?.color || 'default';
};

interface StatusTagProps {
  status: ComplaintStatus | string;
  statusName?: string;
}

const StatusTag: React.FC<StatusTagProps> = ({ status, statusName }) => {
  const config = STATUS_CONFIG[status];
  const label = statusName || config?.label || status;
  const color = config?.color || 'default';
  return <Tag color={color}>{label}</Tag>;
};

export default StatusTag;
