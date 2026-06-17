import request from './request'

export function login(username, password) {
  return request.post('/auth/login', { username, password })
}

export function listUsers(role) {
  return request.get('/users', { params: { current_role: role } })
}
