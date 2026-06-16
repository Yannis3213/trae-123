import { h } from 'preact';
import type { AlertLevel } from '@shared/types';

interface AlertBadgeProps {
  level: AlertLevel;
}

export function AlertBadge({ level }: AlertBadgeProps) {
  return (
    <span class={`alert-dot alert-dot-${level}`}>
      {level}
    </span>
  );
}
