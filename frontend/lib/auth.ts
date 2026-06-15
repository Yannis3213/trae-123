import { create } from 'zustand'
import type { User, UserRole } from '@/types'
import { authApi } from './api'

export const ROLE_LABELS: Record<UserRole, string> = {
  registrar: '维修报价登记员',
  auditor: '维修报价审核主管',
  reviewer: '维修服务平台复核负责人',
  cs: '客服专员',
  dispatcher: '师傅调度',
  manager: '服务经理',
}

export const DEMO_ACCOUNTS: { username: string; password: string; role: UserRole; name: string }[] = [
  { username: 'registrar01', password: '123456', role: 'registrar', name: '王登记' },
  { username: 'auditor01', password: '123456', role: 'auditor', name: '李审核' },
  { username: 'reviewer01', password: '123456', role: 'reviewer', name: '张复核' },
  { username: 'cs01', password: '123456', role: 'cs', name: '赵客服' },
  { username: 'dispatcher01', password: '123456', role: 'dispatcher', name: '刘调度' },
  { username: 'manager01', password: '123456', role: 'manager', name: '陈经理' },
]

interface AuthState {
  token: string | null
  user: User | null
  role: UserRole | null
  setAuth: (token: string, user: User, role: UserRole) => void
  clearAuth: () => void
  loadAuth: () => void
  isAuthenticated: () => boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  switchAccount: (username: string, password: string) => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  role: null,

  setAuth: (token: string, user: User, role: UserRole) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(user))
      localStorage.setItem('role', role)
    }
    set({ token, user, role })
  },

  clearAuth: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      localStorage.removeItem('role')
    }
    set({ token: null, user: null, role: null })
  },

  loadAuth: () => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('token')
      const userStr = localStorage.getItem('user')
      const role = localStorage.getItem('role') as UserRole | null
      const user = userStr ? JSON.parse(userStr) : null
      set({ token, user, role })
    }
  },

  isAuthenticated: () => {
    const { token } = get()
    return !!token
  },

  login: async (username: string, password: string) => {
    const response = await authApi.login(username, password)
    const { token, user } = response.data.data
    get().setAuth(token, user, user.role)
  },

  logout: async () => {
    try {
      await authApi.logout()
    } catch (e) {
      // ignore
    }
    get().clearAuth()
  },

  switchAccount: async (username: string, password: string) => {
    get().clearAuth()
    const response = await authApi.login(username, password)
    const { token, user } = response.data.data
    get().setAuth(token, user, user.role)
  },
}))

export function getRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role] || role
}
