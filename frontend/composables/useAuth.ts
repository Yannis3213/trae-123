export const useAuth = () => {
  const currentUser = useState<any>('currentUser', () => null)

  const setCurrentUser = (user: any) => {
    currentUser.value = user
    if (process.client && user) {
      localStorage.setItem('currentUser', JSON.stringify(user))
    }
  }

  const logout = () => {
    currentUser.value = null
    if (process.client) {
      localStorage.removeItem('currentUser')
    }
  }

  const loadUserFromStorage = () => {
    if (process.client) {
      const stored = localStorage.getItem('currentUser')
      if (stored) {
        try {
          currentUser.value = JSON.parse(stored)
        } catch (e) {
          console.error('Failed to parse stored user', e)
        }
      }
    }
  }

  const getAuthHeaders = () => {
    const headers: Record<string, string> = {}
    if (currentUser.value) {
      headers['X-User-Username'] = currentUser.value.username
    }
    return headers
  }

  return {
    currentUser,
    setCurrentUser,
    logout,
    loadUserFromStorage,
    getAuthHeaders
  }
}
