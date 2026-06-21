import { create } from 'zustand'
import type { User, Role } from '@/types'
import { api } from '@/api/client'

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
  hasRole: (roles: Role[]) => boolean
  canAction: (action: string) => boolean
}

const ROLE_LABELS: Record<Role, string> = {
  registrar: '采购登记员',
  audit_supervisor: '审核主管',
  review_manager: '复核负责人',
  purchaser: '采购员',
  store_manager: '门店主管',
  area_supervisor: '区域督导',
}

export { ROLE_LABELS }

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem('token'),
  isAuthenticated: !!localStorage.getItem('token'),

  login: async (username: string, password: string) => {
    const res = await api.login({ username, password })
    localStorage.setItem('token', res.token)
    set({
      user: res.user,
      token: res.token,
      isAuthenticated: true,
    })
  },

  logout: () => {
    localStorage.removeItem('token')
    set({
      user: null,
      token: null,
      isAuthenticated: false,
    })
  },

  hasRole: (roles: Role[]) => {
    const { user } = get()
    if (!user) return false
    return roles.includes(user.role)
  },

  canAction: (action: string) => {
    const { user } = get()
    if (!user) return false
    const role = user.role
    const permissionMap: Record<string, Role[]> = {
      create_order: ['registrar'],
      correct: ['registrar'],
      verify: ['audit_supervisor'],
      review: ['review_manager'],
      archive: ['review_manager'],
      batch_verify: ['audit_supervisor'],
      batch_archive: ['review_manager'],
    }
    return permissionMap[action]?.includes(role) ?? false
  },
}))
