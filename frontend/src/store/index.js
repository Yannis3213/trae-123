import { createSignal } from 'solid-js'
import { auth as authApi } from '../api'

const getUserFromStorage = () => {
  const userStr = localStorage.getItem('user')
  if (userStr) {
    try {
      return JSON.parse(userStr)
    } catch {
      return null
    }
  }
  return null
}

export const [user, setUser] = createSignal(getUserFromStorage())
export const [token, setToken] = createSignal(localStorage.getItem('token') || '')
export const [loading, setLoading] = createSignal(false)
export const [filters, setFilters] = createSignal({
  status: '',
  data_type: '',
  current_group: ''
})

export const login = async (data) => {
  setLoading(true)
  try {
    const response = await authApi.login(data)
    if (response.code === 200) {
      const { token: newToken, user: newUser } = response.data
      setToken(newToken)
      setUser(newUser)
      localStorage.setItem('token', newToken)
      localStorage.setItem('user', JSON.stringify(newUser))
    }
    return response
  } finally {
    setLoading(false)
  }
}

export const logout = () => {
  authApi.logout()
  setToken('')
  setUser(null)
}

export const updateUser = (userData) => {
  setUser(userData)
  localStorage.setItem('user', JSON.stringify(userData))
}

export const fetchCurrentUser = async () => {
  if (!token()) {
    return null
  }
  try {
    const response = await authApi.getCurrentUser()
    if (response.code === 200) {
      updateUser(response.data)
      return response.data
    }
    return null
  } catch {
    logout()
    return null
  }
}

export const setFilter = (key, value) => {
  setFilters(prev => ({ ...prev, [key]: value }))
}

export const setFiltersBatch = (newFilters) => {
  setFilters(prev => ({ ...prev, ...newFilters }))
}

export const resetFilters = () => {
  setFilters({
    status: '',
    data_type: '',
    current_group: ''
  })
}
