import type { OrderStatus } from '@/types'

const statusConfig: Record<OrderStatus, { label: string; className: string }> = {
  pending_review: { label: '待审核', className: 'bg-amber-100 text-amber-700' },
  approved: { label: '审核通过', className: 'bg-emerald-100 text-emerald-700' },
  synced: { label: '已同步', className: 'bg-blue-100 text-blue-700' },
  returned: { label: '已退回', className: 'bg-red-100 text-red-700' },
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  const cfg = statusConfig[status] || { label: status, className: 'bg-slate-100 text-slate-600' }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${cfg.className}`}>
      {cfg.label}
    </span>
  )
}
