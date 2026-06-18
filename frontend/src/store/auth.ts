import { create } from "zustand"
import type { User } from "../types"
import {
  login as apiLogin,
  logout as apiLogout,
  getCurrentUser,
  refreshCurrentUser,
} from "../api"

interface AuthState {
  user: User | null
  isLoading: boolean
  initialized: boolean
  error: string | null
  login: (u: string, p: string) => Promise<void>
  logout: () => void
  refresh: () => Promise<void>
  init: () => void
  setError: (e: string | null) => void
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  isLoading: false,
  initialized: false,
  error: null,
  init: () => {
    if (get().initialized) return
    const user = getCurrentUser()
    set({ user, initialized: true })
    if (user) {
      refreshCurrentUser()
        .then((u) => set({ user: u }))
        .catch(() => apiLogout())
    }
  },
  login: async (username, password) => {
    set({ isLoading: true, error: null })
    try {
      const u = await apiLogin(username, password)
      set({ user: u, isLoading: false })
    } catch (e: any) {
      set({ error: e.message || "登录失败", isLoading: false })
      throw e
    }
  },
  logout: () => {
    apiLogout()
    set({ user: null })
  },
  refresh: async () => {
    try {
      const u = await refreshCurrentUser()
      set({ user: u })
    } catch {
      apiLogout()
      set({ user: null })
    }
  },
  setError: (e) => set({ error: e }),
}))
