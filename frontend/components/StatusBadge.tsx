'use client';

import type { StatusEnum } from '@/lib/types';
import { statusToText, statusColor } from '@/lib/utils';

interface StatusBadgeProps {
  status: StatusEnum | string;
  size?: 'sm' | 'md';
}

export default function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';
  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium ${sizeClass} ${statusColor(status)}`}
    >
      {statusToText(status)}
    </span>
  );
}
