'use client';

import type { WarningStatus } from '@/lib/types';
import { warningToText, warningColor } from '@/lib/utils';
import { AlertCircle, Clock, CheckCircle2 } from 'lucide-react';

interface WarningBadgeProps {
  warning: WarningStatus | string;
  size?: 'sm' | 'md';
}

export default function WarningBadge({ warning, size = 'md' }: WarningBadgeProps) {
  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';
  const Icon =
    warning === 'overdue' ? AlertCircle : warning === 'expiring_soon' ? Clock : CheckCircle2;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-medium ${sizeClass} ${warningColor(warning)}`}
    >
      <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      {warningToText(warning)}
    </span>
  );
}
