import request from '@/utils/request'

export function getStatistics(params) {
  return request({
    url: '/api/statistics',
    method: 'get',
    params
  })
}

export function getStatusStatistics(params) {
  return request({
    url: '/api/statistics/status',
    method: 'get',
    params
  })
}

export function getRoleStatistics(params) {
  return request({
    url: '/api/statistics/role',
    method: 'get',
    params
  })
}

export function getOverdueStatistics(params) {
  return request({
    url: '/api/statistics/overdue',
    method: 'get',
    params
  })
}
