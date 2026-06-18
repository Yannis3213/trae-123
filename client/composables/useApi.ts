import { useAuthStore } from '~/stores/auth'
import type { ApiErrorResponse } from '~/types'

type FetchOptions = Parameters<typeof $fetch>[1]

export function extractApiError(e: any): ApiErrorResponse | null {
  const data = e?.response?._data
  if (!data) return null
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as ApiErrorResponse
    } catch {
      return { code: 500, error: 'unknown', type: 'internal_error', message: data }
    }
  }
  if (data.error || data.code || data.type) {
    return data as ApiErrorResponse
  }
  return null
}

export function formatApiError(e: any): string {
  const err = extractApiError(e)
  if (!err) return '操作失败'
  if (err.errors && err.errors.length > 0) {
    return err.errors.map(fe => `${fe.field}: ${fe.message}`).join('；')
  }
  if (err.message) return err.message
  return err.error || '操作失败'
}

export function useApi() {
  const config = useRuntimeConfig()
  const authStore = useAuthStore()

  async function request<T>(url: string, options: FetchOptions = {}): Promise<T> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string> || {})
    }

    if (authStore.token) {
      headers['Authorization'] = `Bearer ${authStore.token}`
    }

    try {
      return await $fetch<T>(`${config.public.apiBase}${url}`, {
        ...options,
        headers
      })
    } catch (error: any) {
      if (error?.response?.status === 401) {
        authStore.logout()
        authStore.showLoginModal = true
      }
      if (error?.response?._data?.errors) {
        error.errors = error.response._data.errors
      }
      throw error
    }
  }

  function get<T>(url: string, params?: Record<string, any>): Promise<T> {
    return request<T>(url, { method: 'GET', params })
  }

  function post<T>(url: string, body?: any): Promise<T> {
    return request<T>(url, { method: 'POST', body })
  }

  function put<T>(url: string, body?: any): Promise<T> {
    return request<T>(url, { method: 'PUT', body })
  }

  function del<T>(url: string): Promise<T> {
    return request<T>(url, { method: 'DELETE' })
  }

  function upload<T>(url: string, formData: FormData): Promise<T> {
    return request<T>(url, {
      method: 'POST',
      body: formData,
      headers: {}
    })
  }

  return { request, get, post, put, del, upload }
}
