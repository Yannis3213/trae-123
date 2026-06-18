export interface User {
  id: string
  username: string
  name: string
  role: string
  site_id?: string
  site_name?: string
}

export const useAuth = () => {
  const currentUser = useState<User | null>('currentUser', () => null)
  const isLoggedIn = computed(() => !!currentUser.value)

  const login = async (username: string, password: string) => {
    const config = useRuntimeConfig()
    try {
      const res = await $fetch<{ user: User; token: string }>('/api/auth/login', {
        baseURL: config.public.apiBase,
        method: 'POST',
        body: { username, password }
      })
      currentUser.value = res.user
      if (import.meta.client) {
        localStorage.setItem('pv_om_user', JSON.stringify(res.user))
        localStorage.setItem('pv_om_token', res.token)
      }
      return { success: true }
    } catch (e: any) {
      return { success: false, message: e?.data?.detail || '登录失败，请检查用户名和密码' }
    }
  }

  const logout = () => {
    currentUser.value = null
    if (import.meta.client) {
      localStorage.removeItem('pv_om_user')
      localStorage.removeItem('pv_om_token')
      navigateTo('/login')
    }
  }

  const checkAuth = () => {
    if (import.meta.client && !currentUser.value) {
      const saved = localStorage.getItem('pv_om_user')
      if (saved) {
        try {
          currentUser.value = JSON.parse(saved)
        } catch {
          localStorage.removeItem('pv_om_user')
          localStorage.removeItem('pv_om_token')
        }
      }
    }
  }

  const isInspector = computed(() => currentUser.value?.role === '站点巡检员')
  const isEngineer = computed(() => currentUser.value?.role === '运维工程师')
  const isManager = computed(() => currentUser.value?.role === '区域负责人')

  return {
    currentUser,
    isLoggedIn,
    login,
    logout,
    checkAuth,
    isInspector,
    isEngineer,
    isManager
  }
}
