import dayjs from 'dayjs'

export const STATUS_NAMES = {
  draft: '草稿',
  pending_accept: '待接单',
  accepted: '已接单',
  purchasing: '采购中',
  delivered: '已到馆',
  inspection_passed: '验收通过',
  shelved: '已上架',
  archived: '已归档',
  rejected: '已拒绝',
  returned_for_correction: '退回补正'
}

export const STATUS_COLORS = {
  draft: '#9ca3af',
  pending_accept: '#f59e0b',
  accepted: '#3b82f6',
  purchasing: '#8b5cf6',
  delivered: '#06b6d4',
  inspection_passed: '#10b981',
  shelved: '#059669',
  archived: '#6b7280',
  rejected: '#ef4444',
  returned_for_correction: '#f97316'
}

export const PRIORITY_NAMES = {
  low: '低',
  medium: '中',
  high: '高',
  urgent: '紧急'
}

export const PRIORITY_COLORS = {
  low: '#9ca3af',
  medium: '#3b82f6',
  high: '#f59e0b',
  urgent: '#ef4444'
}

export const ROLE_NAMES = {
  registrar: '图书采购登记员',
  reviewer: '图书采购审核主管',
  director: '图书馆复核负责人'
}

export const ACTION_NAMES = {
  submit: '提交采购单',
  accept: '接单',
  return_for_correction: '退回补正',
  reject: '拒绝',
  resubmit: '重新提交',
  start_purchasing: '开始采购',
  mark_delivered: '到馆登记',
  pass_inspection: '验收通过',
  fail_inspection: '验收不通过',
  confirm_shelved: '上架确认',
  archive: '复核归档'
}

export const OVERDUE_STATUS_NAMES = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期'
}

export const OVERDUE_STATUS_COLORS = {
  normal: '#10b981',
  approaching: '#f59e0b',
  overdue: '#ef4444'
}

export const formatDateTime = (date) => {
  if (!date) return '-'
  return dayjs(date).format('YYYY-MM-DD HH:mm')
}

export const formatDate = (date) => {
  if (!date) return '-'
  return dayjs(date).format('YYYY-MM-DD')
}

export const formatCurrency = (amount) => {
  if (amount == null) return '-'
  return `¥${amount.toLocaleString('zh-CN')}`
}

export const getOverdueStatus = (deadline) => {
  if (!deadline) return null
  const now = dayjs()
  const d = dayjs(deadline)
  if (d.isBefore(now)) return 'overdue'
  if (d.diff(now, 'day') <= 3) return 'approaching'
  return 'normal'
}
