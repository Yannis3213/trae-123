import request from './request'

export function listTasks(params) {
  return request.get('/tasks', { params })
}

export function getTask(id) {
  return request.get(`/tasks/${id}`)
}

export function createTask(data) {
  return request.post('/tasks', data)
}

export function assignTask(data) {
  return request.post('/tasks/assign', data)
}

export function processTask(data) {
  return request.post('/tasks/process', data)
}

export function submitReview(data) {
  return request.post('/tasks/submit-review', data)
}

export function returnTask(data) {
  return request.post('/tasks/return', data)
}

export function reviewTask(data) {
  return request.post('/tasks/review', data)
}

export function archiveTask(data) {
  return request.post('/tasks/archive', data)
}

export function batchOperation(data) {
  return request.post('/tasks/batch', data)
}

export function getTaskAuditLogs(taskId) {
  return request.get(`/tasks/${taskId}/audit-logs`)
}

export function getTaskEvidences(taskId) {
  return request.get(`/tasks/${taskId}/evidences`)
}

export function addTaskEvidence(taskId, data) {
  return request.post(`/tasks/${taskId}/evidences`, data)
}

export function listAllAuditLogs(params) {
  return request.get('/audit-logs', { params })
}

export function getTaskStats() {
  return request.get('/tasks/stats')
}

export function listStores() {
  return request.get('/stores')
}
