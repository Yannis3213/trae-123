import { get, post, put } from '@/utils/request'

export const getWarningSummary = () => {
  return get('/warnings/summary')
}

export const getOverdueWarnings = (params = {}) => {
  return get('/warnings/overdue', params)
}

export const getApproachingWarnings = (params = { days: 3 }) => {
  return get('/warnings/approaching', params)
}

export const getHighPriorityWarnings = (params = {}) => {
  return get('/warnings/high-priority', params)
}

export const getUnresolvedExceptions = (params = {}) => {
  return get('/warnings/exceptions', params)
}

export const getMissingAttachmentWarnings = (params = {}) => {
  return get('/warnings/missing-attachments', params)
}

export const getIncompleteMaterialWarnings = (params = {}) => {
  return get('/warnings/incomplete-materials', params)
}

export const getAllWarnings = async () => {
  try {
    const [overdueRes, approachingRes, summaryRes] = await Promise.all([
      getOverdueWarnings({ page: 1, pageSize: 100 }),
      getApproachingWarnings({ days: 3 }),
      getWarningSummary()
    ])
    const overdue = overdueRes.list || overdueRes.data || []
    const approaching = approachingRes.list || approachingRes.data || approachingRes || []
    const summary = summaryRes.data || summaryRes || {}
    return {
      overdue,
      approaching,
      summary
    }
  } catch (e) {
    console.error('获取预警数据失败', e)
    return { overdue: [], approaching: [], summary: {} }
  }
}

export const getWarningList = (params) => {
  return get('/warnings/summary', params)
}

export const getWarningDetail = (id) => {
  return get(`/warnings/${id}`)
}

export const handleWarning = (id, data) => {
  return put(`/warnings/${id}/handle`, data)
}

export const batchHandleWarnings = (ids, data) => {
  return post('/warnings/batch-handle', { ids, ...data })
}

export const ignoreWarning = (id, remark = '') => {
  return put(`/warnings/${id}/ignore`, { remark })
}

export const remindWarning = (id, data) => {
  return post(`/warnings/${id}/remind`, data)
}

export const getWarningStatistics = () => {
  return get('/warnings/summary')
}

export const getWarningRules = () => {
  return get('/warnings/rules')
}

export const updateWarningRule = (id, data) => {
  return put(`/warnings/rules/${id}`, data)
}

export const exportWarnings = (params) => {
  return get('/warnings/export', params, { responseType: 'blob' })
}
