import { useAuthStore } from '~/stores/auth'

const baseURL = '/api'

export interface ApiResponse<T = any> {
  data: T
  error?: string
  success?: boolean
}

export async function useApi<T = any>(url: string, options: any = {}): Promise<T> {
  const authStore = useAuthStore()

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  }

  if (authStore.token) {
    (headers as any)['Authorization'] = `Bearer ${authStore.token}`
  }

  const config = useRuntimeConfig()

  try {
    const response = await $fetch<T>(url, {
      baseURL: config.public.apiBase || '/api',
      method: options.method || 'GET',
      headers,
      body: options.body,
      params: options.params,
      ...options
    })

    return response as T
  } catch (error: any) {
    if (error.status === 401) {
      authStore.logout()
      if (typeof window !== 'undefined') {
        window.location.href = '/login'
      }
    }
    throw error
  }
}

export function apiGet<T = any>(url: string, params?: any): Promise<T> {
  return useApi<T>(url, { method: 'GET', params })
}

export function apiPost<T = any>(url: string, body?: any): Promise<T> {
  return useApi<T>(url, { method: 'POST', body })
}

export function apiPut<T = any>(url: string, body?: any): Promise<T> {
  return useApi<T>(url, { method: 'PUT', body })
}

export function apiDelete<T = any>(url: string): Promise<T> {
  return useApi<T>(url, { method: 'DELETE' })
}
