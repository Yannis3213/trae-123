import { BACKEND_URL } from './config'

const BASE_URL = BACKEND_URL

export interface ApiError {
  message: string
  code?: string
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token =
    typeof window !== 'undefined' ? localStorage.getItem('token') : null

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  })

  if (!res.ok) {
    let errorMsg = '操作失败'
    try {
      const body = await res.json()
      if (body.message) errorMsg = body.message
      if (body.error) errorMsg = body.error
      if (body.detail) errorMsg = body.detail
      if (body.msg) errorMsg = body.msg
    } catch {
      errorMsg = `请求失败 (${res.status})`
    }
    const err: ApiError = { message: errorMsg }
    throw err
  }

  if (res.status === 204) return undefined as T

  return res.json()
}

export const api = {
  get<T>(path: string) {
    return request<T>(path, { method: 'GET' })
  },
  post<T>(path: string, body?: unknown) {
    return request<T>(path, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    })
  },
  put<T>(path: string, body?: unknown) {
    return request<T>(path, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    })
  },
  patch<T>(path: string, body?: unknown) {
    return request<T>(path, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    })
  },
  delete<T>(path: string) {
    return request<T>(path, { method: 'DELETE' })
  },

  upload<T>(path: string, formData: FormData) {
    const token =
      typeof window !== 'undefined' ? localStorage.getItem('token') : null
    const headers: Record<string, string> = {}
    if (token) headers['Authorization'] = `Bearer ${token}`

    return fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers,
      body: formData,
    }).then(async (res) => {
      if (!res.ok) {
        let errorMsg = '上传失败'
        try {
          const body = await res.json()
          if (body.message) errorMsg = body.message
        } catch {}
        throw { message: errorMsg } as ApiError
      }
      return res.json() as T
    })
  },
}
