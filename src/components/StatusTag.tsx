import React from 'react';
import { AppointmentStatus, STATUS_LABELS } from '@/types';

interface StatusTagProps {
  status: AppointmentStatus;
}

const STATUS_COLORS: Record<AppointmentStatus, string> = {
  pending_assign: 'bg-gray-100 text-gray-600',
  transferred: 'bg-blue-100 text-blue-600',
  followed_up: 'bg-green-100 text-green-600',
};

export const StatusTag: React.FC<StatusTagProps> = ({ status }) => {
  return (
    <span className={`status-tag ${STATUS_COLORS[status]} transition-all duration-300`}>
      {STATUS_LABELS[status]}
    </span>
  );
};
