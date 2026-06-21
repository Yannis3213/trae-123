import type { StatusEnum, RoleEnum, WarningStatus } from './types';
import { clsx, type ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function statusToText(status: StatusEnum | string): string {
  const map: Record<StatusEnum, string> = {
    draft: '草稿',
    submitted_pending_adjust: '待预算调整',
    adjusted_pending_dept: '待部门确认',
    dept_confirmed_pending_register: '待登记',
    registered_pending_approve: '待审批生效',
    approved: '已生效',
    rejected: '已退回',
    corrected: '已补正',
  };
  return map[status as StatusEnum] || status;
}

export function statusColor(status: StatusEnum | string): string {
  const map: Record<StatusEnum, string> = {
    draft: 'bg-gray-100 text-gray-700 border-gray-200',
    submitted_pending_adjust: 'bg-blue-50 text-blue-700 border-blue-200',
    adjusted_pending_dept: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dept_confirmed_pending_register: 'bg-purple-50 text-purple-700 border-purple-200',
    registered_pending_approve: 'bg-amber-50 text-amber-700 border-amber-200',
    approved: 'bg-green-50 text-green-700 border-green-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
    corrected: 'bg-teal-50 text-teal-700 border-teal-200',
  };
  return map[status as StatusEnum] || 'bg-gray-100 text-gray-700';
}

export function roleToText(role: RoleEnum | string): string {
  const map: Record<RoleEnum, string> = {
    budget_adjuster: '预算调整员',
    dept_confirmer: '部门确认人',
    registrar: '登记员',
    admin: '管理员',
  };
  return map[role as RoleEnum] || role;
}

export function warningToText(warning: WarningStatus | string): string {
  const map: Record<WarningStatus, string> = {
    normal: '正常',
    expiring_soon: '临期',
    overdue: '逾期',
  };
  return map[warning as WarningStatus] || warning;
}

export function warningColor(warning: WarningStatus | string): string {
  const map: Record<WarningStatus, string> = {
    normal: 'bg-green-50 text-green-700 border-green-200',
    expiring_soon: 'bg-orange-50 text-orange-700 border-orange-200',
    overdue: 'bg-red-50 text-red-700 border-red-200',
  };
  return map[warning as WarningStatus] || 'bg-gray-100 text-gray-700';
}

export function formatDate(date?: string | Date | null): string {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '-';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function formatDateShort(date?: string | Date | null): string {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '-';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatMoney(n: number | null | undefined): string {
  if (n === null || n === undefined || isNaN(n)) return '¥ 0.00';
  return (
    '¥ ' +
    n.toLocaleString('zh-CN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function getWarningStatus(dueDate?: string | null): WarningStatus {
  if (!dueDate) return 'normal';
  const due = new Date(dueDate);
  const now = new Date();
  const diffMs = due.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 3) return 'expiring_soon';
  return 'normal';
}

export function currentNodeText(status: StatusEnum | string): string {
  const map: Record<StatusEnum, string> = {
    draft: '创建',
    submitted_pending_adjust: '预算调整',
    adjusted_pending_dept: '部门确认',
    dept_confirmed_pending_register: '登记',
    registered_pending_approve: '审批生效',
    approved: '完成',
    rejected: '退回',
    corrected: '补正完成',
  };
  return map[status as StatusEnum] || '-';
}
