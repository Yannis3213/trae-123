export type OrderStatus = 'pending' | 'inspecting' | 'completed' | 'failed' | 'archived';
export type WarningLevel = 'normal' | 'approaching' | 'overdue';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: '待核验',
  inspecting: '核验中',
  completed: '核验完成',
  failed: '核验失败',
  archived: '已归档',
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  inspecting: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  archived: 'bg-gray-100 text-gray-600',
};

export const WARNING_LABELS: Record<WarningLevel, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};

export const WARNING_COLORS: Record<WarningLevel, string> = {
  normal: 'bg-green-100 text-green-800 border-green-300',
  approaching: 'bg-orange-100 text-orange-800 border-orange-300',
  overdue: 'bg-red-100 text-red-800 border-red-300',
};

export const WARNING_DOT_COLORS: Record<WarningLevel, string> = {
  normal: 'bg-green-500',
  approaching: 'bg-orange-500',
  overdue: 'bg-red-500',
};
