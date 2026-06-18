"use client"

import clsx from 'clsx'
import type { InspectionStatus } from '@/types'
import { statusLabel } from '@/types'

interface StatusBadgeProps {
  status: InspectionStatus
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const baseClasses = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium'
  
  const colorClasses: Record<InspectionStatus, string> = {
    pending_sign: 'bg-blue-100 text-blue-800',
    exception_return: 'bg-red-100 text-red-800',
    sign_completed: 'bg-green-100 text-green-800',
  }

  return (
    <span className={clsx(baseClasses, colorClasses[status])}>
      {statusLabel(status)}
    </span>
  )
}
