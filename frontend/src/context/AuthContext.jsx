import { createContext, useContext, useState, useEffect } from 'react'
import { authApi } from '../api'

const AuthContext = createContext(null)

const ROLES = [
  { key: 'complaint_registrar', name: '投诉登记员', username: 'registrar' },
  { key: 'complaint_supervisor', name: '投诉审核主管', username: 'supervisor' },
  { key: 'platform_reviewer', name: '平台复核负责人', username: 'reviewer' },
  { key: 'dispatch_customer_service', name: '派单客服', username: 'dispatch' },
  { key: 'service_inspector', name: '服务督导', username: 'inspector' },
  { key: 'city_manager', name: '城市经理', username: 'citymanager' },
]

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const savedToken = localStorage.getItem('token')
    const savedUser = localStorage.getItem('user')
    if (savedToken && savedUser) {
      setToken(savedToken)
      setUser(JSON.parse(savedUser))
    }
    setLoading(false)
  }, [])

  const login = async (username, password) => {
    const data = await authApi.login(username, password)
    setToken(data.token)
    setUser(data.user)
    localStorage.setItem('token', data.token)
    localStorage.setItem('user', JSON.stringify(data.user))
    return data
  }

  const switchRole = async (targetRole) => {
    const roleConfig = ROLES.find(r => r.key === targetRole)
    if (roleConfig) {
      const data = await authApi.login(roleConfig.username, '123456')
      setToken(data.token)
      setUser(data.user)
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user))
      return data
    }
    throw new Error('角色不存在')
  }

  const logout = () => {
    setToken(null)
    setUser(null)
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }

  const hasRole = (roles) => {
    if (!user) return false
    if (Array.isArray(roles)) {
      return roles.includes(user.role)
    }
    return user.role === roles
  }

  const value = {
    user,
    token,
    loading,
    login,
    logout,
    switchRole,
    hasRole,
    ROLES,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
