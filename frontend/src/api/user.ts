import request from '@/utils/request'
import { Role } from '@/utils/constants'

export interface LoginParams {
  username: string
  password: string
}

export function loginApi(params: LoginParams) {
  return request<any, { data: { accessToken: string; user: any } }>({
    url: '/auth/login',
    method: 'post',
    data: params
  })
}

export function getProfile() {
  return request<any, { data: any }>({
    url: '/auth/profile',
    method: 'get'
  })
}

export function switchRoleApi(role: Role) {
  return request<any, { data: any }>({
    url: '/auth/switch-role',
    method: 'post',
    data: { targetRole: role }
  })
}

export function getUserListApi(role?: Role) {
  return request<any, { data: any[] }>({
    url: '/users',
    method: 'get',
    params: role ? { role } : {}
  })
}
