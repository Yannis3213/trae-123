import dayjs from 'dayjs'

export function formatDate(date, format = 'YYYY-MM-DD HH:mm:ss') {
  if (!date) return ''
  return dayjs(date).format(format)
}

export function formatDateShort(date) {
  return formatDate(date, 'YYYY-MM-DD')
}

export function getDaysRemaining(date) {
  if (!date) return 0
  const target = dayjs(date)
  const now = dayjs()
  return target.diff(now, 'day')
}

export function getDeadlineStatus(date) {
  const days = getDaysRemaining(date)
  if (days < 0) {
    return 'overdue'
  } else if (days <= 3) {
    return 'warning'
  }
  return 'normal'
}

export function getDeadlineStatusText(date) {
  const status = getDeadlineStatus(date)
  const map = {
    normal: '正常',
    warning: '临期',
    overdue: '逾期'
  }
  return map[status]
}

export function getDeadlineStatusType(date) {
  const status = getDeadlineStatus(date)
  const map = {
    normal: 'success',
    warning: 'warning',
    overdue: 'danger'
  }
  return map[status]
}

export function isOverdue(date) {
  return getDeadlineStatus(date) === 'overdue'
}

export function isWarning(date) {
  return getDeadlineStatus(date) === 'warning'
}
