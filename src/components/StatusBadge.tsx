import type { RecordStatus } from '../../shared/types';

const STATUS_STYLES: Record<RecordStatus, string> = {
  '待提交': 'badge-待提交',
  '审核中': 'badge-审核中',
  '已退回': 'badge-已退回',
  '重新提交': 'badge-重新提交',
  '复核中': 'badge-复核中',
  '已归档': 'badge-已归档',
};

interface StatusBadgeProps {
  status: RecordStatus;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}
