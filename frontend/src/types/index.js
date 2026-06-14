export const STATUS_MAP = {
  pending: { label: '待分派', value: 'pending', type: 'info', color: '#909399' },
  transferred: { label: '已转办', value: 'transferred', type: 'primary', color: '#409EFF' },
  visited: { label: '已回访', value: 'visited', type: 'success', color: '#67C23A' },
  returned: { label: '退回补正', value: 'returned', type: 'warning', color: '#E6A23C' },
  overdue: { label: '逾期', value: 'overdue', type: 'danger', color: '#F56C6C' }
}

export const ROLE_OPTIONS = [
  { label: '诉讼材料登记员', value: 'clerk' },
  { label: '诉讼材料审核主管', value: 'supervisor' },
  { label: '法务服务中心复核负责人', value: 'reviewer' }
]

export const STATUS_OPTIONS = [
  { label: '待分派', value: 'pending' },
  { label: '已转办', value: 'transferred' },
  { label: '已回访', value: 'visited' },
  { label: '退回补正', value: 'returned' },
  { label: '逾期', value: 'overdue' }
]

export function getStatusLabel(status) {
  return STATUS_MAP[status]?.label || status
}

export function getStatusType(status) {
  return STATUS_MAP[status]?.type || 'info'
}
