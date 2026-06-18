export const useApi = () => {
  const config = useRuntimeConfig()
  const { currentUser, logout } = useAuth()

  const getHeaders = () => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    }
    if (import.meta.client) {
      const userId = currentUser.value?.id
      if (userId) {
        headers['x-user-id'] = userId
      }
    }
    return headers
  }

  const handleError = (e: any) => {
    if (e?.response?.status === 401) {
      logout()
      navigateTo('/login')
      return
    }
    throw e
  }

  const $get = async <T = any>(path: string, params?: Record<string, any>): Promise<T> => {
    try {
      return await $fetch<T>(path, {
        baseURL: config.public.apiBase as string,
        method: 'GET',
        headers: getHeaders(),
        params
      })
    } catch (e) {
      handleError(e)
      throw e
    }
  }

  const $post = async <T = any>(path: string, body?: any): Promise<T> => {
    try {
      return await $fetch<T>(path, {
        baseURL: config.public.apiBase as string,
        method: 'POST',
        headers: getHeaders(),
        body: body !== undefined ? body : {}
      })
    } catch (e) {
      handleError(e)
      throw e
    }
  }

  const $put = async <T = any>(path: string, body?: any): Promise<T> => {
    try {
      return await $fetch<T>(path, {
        baseURL: config.public.apiBase as string,
        method: 'PUT',
        headers: getHeaders(),
        body: body !== undefined ? body : {}
      })
    } catch (e) {
      handleError(e)
      throw e
    }
  }

  return { $get, $post, $put }
}
