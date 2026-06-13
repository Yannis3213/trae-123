import { get, post, put } from '@/utils/request'

export const getProcessRecords = (params) => {
  return get('/process/records', params)
}

export const getProcessRecordsByApplicationId = (applicationId) => {
  return get(`/process/records/application/${applicationId}`)
}

export const getProcessRecord = (id) => {
  return get(`/process/records/${id}`)
}

export const createProcessRecord = (data) => {
  return post('/process/records', data)
}

export const getAuditLogs = (params) => {
  return get('/process/audit-logs', params)
}

export const getAuditLogsByApplication = (applicationId) => {
  return get(`/process/audit-logs/application/${applicationId}`)
}

export const verifyProcess = (id, data) => {
  return put(`/process/records/${id}/verify`, data)
}

export const confirmParent = (id, data) => {
  return put(`/process/records/${id}/parent-confirm`, data)
}

export const reviewProcess = (id, data) => {
  return put(`/process/records/${id}/review`, data)
}

export const archiveApplication = (id, data) => {
  return post(`/process/records/${id}/archive`, data)
}

export const getPendingTasks = (params) => {
  return get('/process/records/pending', params)
}

export const getMyProcessed = (params) => {
  return get('/process/records/my-processed', params)
}
