import { get, post, put, del } from '@/utils/request'

export const getUserList = (params) => {
  return get('/users', params)
}

export const getUserDetail = (id) => {
  return get(`/users/${id}`)
}

export const createUser = (data) => {
  return post('/users', data)
}

export const updateUser = (id, data) => {
  return put(`/users/${id}`, data)
}

export const deleteUser = (id) => {
  return del(`/users/${id}`)
}

export const login = (data) => {
  return post('/users/login', data)
}

export const loginByRole = (role) => {
  return post(`/auth/login/role/${role}`)
}

export const switchRole = (role) => {
  return post(`/auth/login/role/${role}`)
}

export const logout = () => {
  return post('/users/logout')
}

export const getCurrentUser = () => {
  return get('/users/current')
}

export const updatePassword = (data) => {
  return put('/users/password', data)
}

export const getTeacherList = (params) => {
  return get('/users/teachers', params)
}

export const getClassTeacherList = (params = {}) => {
  return get('/users', { role: 'class_teacher', ...params })
}

export const getStudentList = (params) => {
  return get('/users/students', params)
}

export const getParentList = (params) => {
  return get('/users/parents', params)
}
