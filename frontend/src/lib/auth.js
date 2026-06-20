'use client'

export const ROLES = {
  registrar: '年费缴纳登记员',
  supervisor: '年费缴纳审核主管',
  reviewer: '知识产权代理所复核负责人',
}

export const TOKEN_KEY = 'token'
export const USER_KEY = 'user'

export const STATUS_MAP = {
  pending_signoff: '待签收',
  exception_return: '异常回传',
  signoff_completed: '签收完成',
}

export const SCENARIO_MAP = {
  smooth: '顺利',
  missing_evidence: '缺证据',
  overdue: '逾期',
  return_correction: '退回补正',
  status_conflict: '状态冲突',
}

export const ACTION_MAP = {
  create: '创建',
  import: '导入',
  signoff: '办理签收',
  return: '退回补正',
  correct: '提交补正',
  review: '复核',
  archive: '归档',
  reject: '驳回',
}

export function getToken() {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  if (typeof window === 'undefined') return
  localStorage.setItem(TOKEN_KEY, token)
}

export function getUser() {
  if (typeof window === 'undefined') return null
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function setUser(user) {
  if (typeof window === 'undefined') return
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearAuth() {
  if (typeof window === 'undefined') return
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export function isAuthenticated() {
  return !!getToken()
}

export function getUserRole() {
  const user = getUser()
  return user?.role || null
}

export function hasRole(role) {
  return getUserRole() === role
}

export const DEMO_ACCOUNTS = [
  {
    username: 'registrar',
    password: 'password',
    role: 'registrar',
    real_name: '张登记',
    name: '张登记',
  },
  {
    username: 'supervisor',
    password: 'password',
    role: 'supervisor',
    real_name: '李审核',
    name: '李审核',
  },
  {
    username: 'reviewer',
    password: 'password',
    role: 'reviewer',
    real_name: '王复核',
    name: '王复核',
  },
]
