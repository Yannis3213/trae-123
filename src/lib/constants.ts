export const STATUS_MAP: Record<string, string> = {
  pending: '待分派',
  transferred: '已转办',
  processing: '处理中',
  reviewed: '已复核',
  archived: '已归档',
  returned: '已退回',
};

export const OVERDUE_MAP: Record<string, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};

export const ROLE_MAP: Record<string, string> = {
  customer_manager: '客户经理',
  transaction_specialist: '交易专员',
  risk_manager: '风控经理',
};

export const STATUS_LIST = [
  { key: '', label: '全部' },
  { key: 'pending', label: '待分派' },
  { key: 'transferred', label: '已转办' },
  { key: 'processing', label: '处理中' },
  { key: 'reviewed', label: '已复核' },
  { key: 'archived', label: '已归档' },
  { key: 'returned', label: '已退回' },
];

export const OVERDUE_LIST = [
  { key: '', label: '全部' },
  { key: 'normal', label: '正常' },
  { key: 'approaching', label: '临期' },
  { key: 'overdue', label: '逾期' },
];

export function getStatusColor(status: string): string {
  const m: Record<string, string> = {
    pending: 'bg-status-pending/20 text-status-pending',
    transferred: 'bg-status-transferred/20 text-status-transferred',
    processing: 'bg-status-processing/20 text-status-processing',
    reviewed: 'bg-status-reviewed/20 text-status-reviewed',
    archived: 'bg-status-archived/20 text-status-archived',
    returned: 'bg-status-returned/20 text-status-returned',
  };
  return m[status] || 'bg-gray-100 text-gray-600';
}

export function getOverdueColor(level: string): string {
  const m: Record<string, string> = {
    normal: 'bg-overdue-normal/20 text-overdue-normal',
    approaching: 'bg-overdue-approaching/20 text-overdue-approaching',
    overdue: 'bg-overdue-overdue/20 text-overdue-overdue',
  };
  return m[level] || 'bg-gray-100 text-gray-600';
}

export function getStatusBorderColor(status: string): string {
  const m: Record<string, string> = {
    pending: 'border-l-status-pending',
    transferred: 'border-l-status-transferred',
    processing: 'border-l-status-processing',
    reviewed: 'border-l-status-reviewed',
    archived: 'border-l-status-archived',
    returned: 'border-l-status-returned',
  };
  return m[status] || 'border-l-gray-400';
}

export function getDeadlineText(deadline: string, overdueLevel: string): string {
  const now = new Date();
  const dl = new Date(deadline);
  const diff = Math.ceil((dl.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (overdueLevel === 'overdue') return `已逾期${Math.abs(diff)}天`;
  if (overdueLevel === 'approaching') return `${diff}天剩余`;
  return `${diff}天剩余`;
}
