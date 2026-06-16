import { ExpiryStatus, EXPIRY_STATUS_LABELS } from '@/lib/types';

const expiryColors: Record<ExpiryStatus, string> = {
  normal: 'bg-green-100 text-green-800',
  approaching: 'bg-yellow-100 text-yellow-800',
  overdue: 'bg-red-100 text-red-800',
};

interface ExpiryBadgeProps {
  status: ExpiryStatus;
}

export default function ExpiryBadge({ status }: ExpiryBadgeProps) {
  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-medium rounded ${expiryColors[status]}`}
    >
      {EXPIRY_STATUS_LABELS[status]}
    </span>
  );
}
