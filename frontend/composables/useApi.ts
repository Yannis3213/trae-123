import type { ApiError } from '~/types'

const BASE_URL = 'http://localhost:8007'

export function useApi() {
  const getAuthHeaders = (): Record<string, string> => {
    if (import.meta.client) {
      const token = localStorage.getItem('auth_token')
      if (token) {
        return { Authorization: `Bearer ${token}` }
      }
    }
    return {}
  }

  const request = async <T>(
    path: string,
    options: {
      method?: string
      body?: any
      params?: Record<string, string | number | undefined>
    } = {}
  ): Promise<T> => {
    const { method = 'GET', body, params } = options

    let url = `${BASE_URL}${path}`
    if (params) {
      const searchParams = new URLSearchParams()
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== '') {
          searchParams.append(key, String(value))
        }
      })
      const qs = searchParams.toString()
      if (qs) url += `?${qs}`
    }

    const headers: Record<string, string> = {
      ...getAuthHeaders()
    }

    if (body) {
      headers['Content-Type'] = 'application/json'
    }

    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    })

    if (response.status === 401) {
      if (import.meta.client) {
        localStorage.removeItem('auth_token')
        localStorage.removeItem('auth_user')
        navigateTo('/')
      }
      throw new Error('未登录或登录已过期')
    }

    const contentType = response.headers.get('content-type') || ''
    if (contentType.includes('text/csv') || contentType.includes('application/octet-stream')) {
      return response as unknown as T
    }

    const data = await response.json()

    if (!response.ok) {
      const apiErr = data as ApiError
      const message = apiErr.error || '请求失败'
      const err = new Error(message) as Error & { code?: string }
      err.code = apiErr.code
      throw err
    }

    return data as T
  }

  return { request }
}
