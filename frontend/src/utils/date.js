import dayjs from 'dayjs'

export const isOverdue = (dueDate) => {
  if (!dueDate) return false
  return dayjs(dueDate).isBefore(dayjs(), 'day')
}

export const isNearDue = (dueDate, days = 3) => {
  if (!dueDate) return false
  if (isOverdue(dueDate)) return false
  const diff = dayjs(dueDate).startOf('day').diff(dayjs().startOf('day'), 'day')
  return diff >= 0 && diff <= days
}

export const isUrgent = (dueDate, days = 3) => {
  return isNearDue(dueDate, days)
}

export const isNormal = (dueDate, days = 3) => {
  if (!dueDate) return true
  return !isOverdue(dueDate) && !isUrgent(dueDate, days)
}

export const getDueStatus = (dueDate, days = 3) => {
  if (isOverdue(dueDate)) return 'overdue'
  if (isUrgent(dueDate, days)) return 'urgent'
  return 'normal'
}

export const formatDate = (date, format = 'YYYY-MM-DD HH:mm:ss') => {
  if (!date) return '-'
  return dayjs(date).format(format)
}

export const formatDateShort = (date) => {
  if (!date) return '-'
  return dayjs(date).format('YYYY-MM-DD')
}
