import { get } from '@/utils/request'

export const getOverview = () => get('/statistics/overview')
export const getStatusDistribution = () => get('/statistics/distribution/status')
export const getCourseTypeDistribution = () => get('/statistics/distribution/course-type')
export const getGradeDistribution = () => get('/statistics/distribution/grade')
export const getPriorityDistribution = () => get('/statistics/distribution/priority')
export const getTrend = (params) => get('/statistics/trend', params)
export const getHandlerEfficiencyRanking = () => get('/statistics/handler-efficiency')

export const getTrendData = (params) => {
  return get('/statistics/trend', params)
}

export const getCourseDistribution = () => {
  return get('/statistics/course-distribution')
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
