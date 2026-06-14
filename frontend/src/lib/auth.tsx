import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react'
import type { UserInfo } from './types'
import { BACKEND_URL } from './config'

export type UserRole = '服务顾问' | '维修技师' | '售后经理'

interface AuthContextType {
  user: UserInfo | null
  token: string | null
  login: (username: string, password: string) => Promise<void>
  logout: () => void
  switchRole: (role: UserRole) => Promise<void>
  isAuthenticated: boolean
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null)
  const [token, setToken] = useState<string | null>(null)

  useEffect(() => {
    const stored = localStorage.getItem('token')
    const storedUser = localStorage.getItem('user')
    if (stored && storedUser) {
      setToken(stored)
      try {
        setUser(JSON.parse(storedUser))
      } catch {
        localStorage.removeItem('user')
        localStorage.removeItem('token')
      }
    }
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })

    if (!res.ok) {
      let msg = '登录失败'
      try {
        const body = await res.json()
        if (body.message) msg = body.message
      } catch {}
      throw new Error(msg)
    }

    const data = await res.json()
    const u: UserInfo = {
      id: data.user.id,
      username: data.user.username,
      role: data.user.role,
      display_name: data.user.display_name,
    }
    const t = data.token
    setToken(t)
    setUser(u)
    localStorage.setItem('token', t)
    localStorage.setItem('user', JSON.stringify(u))
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    setToken(null)
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }, [])

  const switchRole = useCallback(async (role: UserRole) => {
    const res = await fetch(`${BACKEND_URL}/api/auth/switch-role`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    })

    if (!res.ok) {
      let msg = '角色切换失败'
      try {
        const body = await res.json()
        if (body.message) msg = body.message
      } catch {}
      throw new Error(msg)
    }

    const data = await res.json()
    const u: UserInfo = {
      id: data.user.id,
      username: data.user.username,
      role: data.user.role,
      display_name: data.user.display_name,
    }
    const t = data.token
    setToken(t)
    setUser(u)
    localStorage.setItem('token', t)
    localStorage.setItem('user', JSON.stringify(u))
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        login,
        logout,
        switchRole,
        isAuthenticated: !!token && !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
