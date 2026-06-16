import { h } from 'preact';
import type { CalibrationStatus } from '@shared/types';
import { STATUS_COLORS } from '@shared/types';

interface StatusBadgeProps {
  status: CalibrationStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span class={`status-badge ${STATUS_COLORS[status]}`}>
      {status}
    </span>
  );
}
