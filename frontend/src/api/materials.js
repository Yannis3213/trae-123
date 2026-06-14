import request from '@/utils/request'

export function getMaterialList(params) {
  return request({
    url: '/api/materials',
    method: 'get',
    params
  })
}

export function getMaterialDetail(id) {
  return request({
    url: `/api/materials/${id}`,
    method: 'get'
  })
}

export function createMaterial(data) {
  return request({
    url: '/api/materials',
    method: 'post',
    data
  })
}

export function batchImportMaterial(data) {
  return request({
    url: '/api/materials/batch-import',
    method: 'post',
    data
  })
}

export function batchProcessMaterial(data) {
  return request({
    url: '/api/materials/batch-process',
    method: 'post',
    data
  })
}

export function assignMaterial(id, data) {
  return request({
    url: `/api/materials/${id}/assign`,
    method: 'put',
    data
  })
}

export function transferMaterial(id, data) {
  return request({
    url: `/api/materials/${id}/transfer`,
    method: 'put',
    data
  })
}

export function returnMaterial(id, data) {
  return request({
    url: `/api/materials/${id}/return`,
    method: 'put',
    data
  })
}

export function reviewMaterial(id, data) {
  return request({
    url: `/api/materials/${id}/review`,
    method: 'put',
    data
  })
}

export function supplementMaterial(id, data) {
  return request({
    url: `/api/materials/${id}/supplement`,
    method: 'put',
    data
  })
}

export function updateEvidence(id, data) {
  return request({
    url: `/api/materials/${id}/evidence`,
    method: 'post',
    data
  })
}

export function uploadAttachment(id, data) {
  return request({
    url: `/api/materials/${id}/attachments`,
    method: 'post',
    data,
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  })
}

export function getProcessingRecords(id) {
  return request({
    url: `/api/materials/${id}/processing-records`,
    method: 'get'
  })
}

export function getBatchAuditLogs(params) {
  return request({
    url: '/api/batch/audit-logs',
    method: 'get',
    params
  })
}

export function getFailedAttempts(params) {
  return request({
    url: '/api/failed-attempts',
    method: 'get',
    params
  })
}

export function retryFailedAttempt(id) {
  return request({
    url: `/api/failed-attempts/${id}/retry`,
    method: 'post'
  })
}
