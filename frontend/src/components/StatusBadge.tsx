'use client';

import type { ComplaintStatus } from '@/lib/types';

const statusConfig: Record<ComplaintStatus, { label: string; className: string }> = {
  draft: { label: '草稿', className: 'bg-gray-100 text-gray-600' },
  submitted: { label: '已提交', className: 'bg-blue-100 text-blue-600' },
  under_review: { label: '审核中', className: 'bg-orange-100 text-orange-600' },
  reviewed: { label: '已审核', className: 'bg-green-100 text-green-600' },
  under_archive: { label: '归档中', className: 'bg-purple-100 text-purple-600' },
  archived: { label: '已归档', className: 'bg-green-200 text-green-800' },
  returned: { label: '已退回', className: 'bg-red-100 text-red-600' },
};

interface StatusBadgeProps {
  status: ComplaintStatus;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status] || { label: status, className: 'bg-gray-100 text-gray-600' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  );
}
