import { signal } from "@preact/signals";
import type { User } from "../utils/api.ts";

export const currentUser = signal<User | null>(null);
export const isAuthenticated = signal(false);

export function setUser(user: User | null) {
  currentUser.value = user;
  isAuthenticated.value = user !== null;
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatDateOnly(dateStr: string): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
}

export function getUrgencyClass(urgency: string): string {
  switch (urgency) {
    case 'overdue':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'expiring':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200';
    default:
      return 'bg-green-100 text-green-800 border-green-200';
  }
}

export function getUrgencyText(urgency: string): string {
  switch (urgency) {
    case 'overdue':
      return '已逾期';
    case 'expiring':
      return '临期';
    default:
      return '正常';
  }
}

export function getStatusClass(status: string): string {
  switch (status) {
    case 'pending':
      return 'bg-blue-100 text-blue-800';
    case 'correction_requested':
      return 'bg-orange-100 text-orange-800';
    case 'corrected':
      return 'bg-purple-100 text-purple-800';
    case 'abnormal':
      return 'bg-red-100 text-red-800';
    case 'reviewed':
      return 'bg-cyan-100 text-cyan-800';
    case 'archived':
      return 'bg-gray-100 text-gray-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

export function getQueueLabelClass(queueLabel: string): string {
  switch (queueLabel) {
    case '待确认':
      return 'bg-blue-100 text-blue-800';
    case '异常':
      return 'bg-red-100 text-red-800';
    case '已复查':
      return 'bg-green-100 text-green-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

export function getRoleBadgeClass(role: string): string {
  switch (role) {
    case 'registrar':
      return 'bg-indigo-100 text-indigo-800';
    case 'supervisor':
      return 'bg-teal-100 text-teal-800';
    case 'principal':
      return 'bg-rose-100 text-rose-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

export function validateForm(data: Record<string, unknown>): string | null {
  const required = ['child_name', 'child_class'];
  for (const field of required) {
    if (!data[field]) {
      return `请填写${field === 'child_name' ? '幼儿姓名' : '班级'}`;
    }
  }
  return null;
}
