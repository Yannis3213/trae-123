import type { UserInfo, UserRole } from '@/types'

const TOKEN_KEY = 'token'
const USER_KEY = 'user'

export function setToken(token: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(TOKEN_KEY, token)
  }
}

export function getToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem(TOKEN_KEY)
  }
  return null
}

export function removeToken(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY)
  }
}

export function setUser(user: UserInfo): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  }
}

export function getUser(): UserInfo | null {
  if (typeof window !== 'undefined') {
    const userStr = localStorage.getItem(USER_KEY)
    if (userStr) {
      try {
        return JSON.parse(userStr) as UserInfo
      } catch {
        return null
      }
    }
  }
  return null
}

export function removeUser(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(USER_KEY)
  }
}

export function isAuthenticated(): boolean {
  return getToken() !== null
}

export function hasRole(role: UserRole): boolean {
  const user = getUser()
  return user?.role === role
}

export function hasAnyRole(roles: UserRole[]): boolean {
  const user = getUser()
  return user !== null && roles.includes(user.role)
}

export function logout(): void {
  removeToken()
  removeUser()
}
