import React from 'react';
import type { DocStatus } from '../lib/types';
import { STATUS_MAP } from '../lib/types';

interface StatusBadgeProps {
  status: DocStatus;
  size?: 'sm' | 'md';
}

const statusStyles: Record<DocStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  accepted: 'bg-blue-100 text-blue-800 border-blue-200',
  verified: 'bg-green-100 text-green-800 border-green-200',
};

export default function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';
  return (
    <span className={`inline-flex items-center font-medium rounded-full border ${statusStyles[status]} ${sizeClass}`}>
      {STATUS_MAP[status]}
    </span>
  );
}
