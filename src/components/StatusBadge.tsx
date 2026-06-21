import type { Status } from '@/types'

const STATUS_CONFIG: Record<Status, { label: string; bg: string; text: string }> = {
  pending_verify: { label: '待核验', bg: 'bg-amber-500/20', text: 'text-amber-400' },
  verify_failed: { label: '核验失败', bg: 'bg-red-500/20', text: 'text-red-400' },
  verify_passed: { label: '核验完成', bg: 'bg-emerald-500/20', text: 'text-emerald-400' },
  reviewed: { label: '已复核', bg: 'bg-blue-500/20', text: 'text-blue-400' },
  archived: { label: '已归档', bg: 'bg-gray-500/20', text: 'text-gray-400' },
  rejected: { label: '已退回', bg: 'bg-rose-500/20', text: 'text-rose-400' },
}

interface StatusBadgeProps {
  status: Status
  size?: 'sm' | 'md'
}

export default function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status]
  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'
  return (
    <span className={`inline-flex items-center rounded-full font-medium ${config.bg} ${config.text} ${sizeClass}`}>
      {config.label}
    </span>
  )
}

export const STATUS_BORDER_COLORS: Record<Status, string> = {
  pending_verify: 'border-l-amber-500',
  verify_failed: 'border-l-red-500',
  verify_passed: 'border-l-emerald-500',
  reviewed: 'border-l-blue-500',
  archived: 'border-l-gray-500',
  rejected: 'border-l-rose-500',
}
