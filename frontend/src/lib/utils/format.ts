import dayjs from 'dayjs';

export function formatDate(date: string | Date, format: string = 'YYYY-MM-DD HH:mm'): string {
  return dayjs(date).format(format);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }).format(amount);
}

export function getDaysRemaining(deadline: string): number {
  const now = dayjs().startOf('day');
  const deadlineDate = dayjs(deadline).startOf('day');
  return deadlineDate.diff(now, 'day');
}

export function getWarningLevel(deadline: string, status: string): 'normal' | 'approaching' | 'overdue' {
  if (status === 'COMPLETED') return 'normal';
  
  const days = getDaysRemaining(deadline);
  if (days < 0) return 'overdue';
  if (days <= 3) return 'approaching';
  return 'normal';
}
