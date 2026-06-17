import React from 'react';
import { WarningLevel, WARNING_LABELS } from '@/types';

interface WarningDotProps {
  level: WarningLevel;
  showLabel?: boolean;
}

const WARNING_COLORS: Record<WarningLevel, string> = {
  normal: 'bg-warning-normal',
  approaching: 'bg-warning-approaching',
  overdue: 'bg-warning-overdue',
};

export const WarningDot: React.FC<WarningDotProps> = ({ level, showLabel = false }) => {
  return (
    <div className="flex items-center gap-2">
      <div className={`warning-dot ${WARNING_COLORS[level]} animate-pulse`} />
      {showLabel && (
        <span className="text-xs text-gray-500">{WARNING_LABELS[level]}</span>
      )}
    </div>
  );
};
