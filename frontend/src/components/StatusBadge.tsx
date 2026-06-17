import { ApplicationStatus, STATUS_LABELS } from '../types';

interface StatusBadgeProps {
  status: ApplicationStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const styles: Record<ApplicationStatus, string> = {
    pending_review: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    review_passed: 'bg-green-100 text-green-800 border-green-300',
    synced: 'bg-blue-100 text-blue-800 border-blue-300',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
