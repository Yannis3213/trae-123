import { get, post, put, patch, del } from '@/utils/request'

export const getApplicationList = (params) => {
  return get('/applications', params)
}

export const getApplicationDetail = (id) => {
  return get(`/applications/${id}`)
}

export const createApplication = (data) => {
  return post('/applications', data)
}

export const updateApplication = (id, data) => {
  return patch(`/applications/${id}`, data)
}

export const deleteApplication = (id, operatorId) => {
  return del(`/applications/${id}`, { operatorId })
}

export const batchDeleteApplications = (ids, operatorId) => {
  return post('/applications/batch-delete', { ids, operatorId })
}

export const updateApplicationStatus = (id, data) => {
  return post(`/applications/${id}/status`, data)
}

export const batchUpdateStatus = (ids, status) => {
  return post('/applications/batch-status', { ids, status })
}

export const exportApplications = (params) => {
  return get('/applications/export', params, { responseType: 'blob' })
}

export const getApplicationStatistics = () => {
  return get('/applications/statistics')
}

export const batchProcess = (data) => {
  return post('/applications/batch-process', data)
}

export const batchAdvanceOverdue = (data) => {
  return post('/applications/batch-advance-overdue', data)
}

export const resubmitApplication = (id, data) => {
  return post(`/applications/${id}/resubmit`, data)
}

export const getTodoCount = (operatorId) => {
  return get(`/applications/todo/count/${operatorId}`)
}

export const getApplicationExceptions = (id) => {
  return get(`/applications/${id}/exceptions`)
}

export const addApplicationException = (id, data) => {
  return post(`/applications/${id}/exceptions`, data)
}

export const resolveException = (exceptionId, operatorId) => {
  return patch(`/applications/exceptions/${exceptionId}/resolve`, { operatorId })
}

export const getApplicationAttachments = (id) => {
  return get(`/applications/${id}/attachments`)
}

export const addApplicationAttachment = (id, data) => {
  return post(`/applications/${id}/attachments`, data)
}

export const removeApplicationAttachment = (id, attachmentId) => {
  return del(`/applications/${id}/attachments/${attachmentId}`)
}
