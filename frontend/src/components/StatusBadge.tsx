import { AppointmentStatus, STATUS_LABELS } from '@/lib/types';

const statusColors: Record<AppointmentStatus, string> = {
  pending_sign: 'bg-yellow-100 text-yellow-800',
  signed: 'bg-blue-100 text-blue-800',
  confirmed: 'bg-green-100 text-green-800',
  exception_return: 'bg-red-100 text-red-800',
};

interface StatusBadgeProps {
  status: AppointmentStatus;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-medium rounded ${statusColors[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
