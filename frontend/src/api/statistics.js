import { get } from '@/utils/request'

export const getOverview = () => {
  return get('/statistics/overview')
}

export const getTrendData = (params) => {
  return get('/statistics/trend', params)
}

export const getStatusDistribution = () => {
  return get('/statistics/status-distribution')
}

export const getPriorityDistribution = () => {
  return get('/statistics/priority-distribution')
}

export const getCourseDistribution = () => {
  return get('/statistics/course-distribution')
}

export const getGradeDistribution = () => {
  return get('/statistics/grade-distribution')
}

export const getOwnerRanking = (params) => {
  return get('/statistics/owner-ranking', params)
}

export const getWarningStatistics = () => {
  return get('/statistics/warning')
}

export const getEfficiencyData = (params) => {
  return get('/statistics/efficiency', params)
}

export const getMonthlyReport = (params) => {
  return get('/statistics/monthly-report', params)
}
