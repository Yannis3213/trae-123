export const useApi = () => {
  const config = useRuntimeConfig()
  const { getAuthHeaders } = useAuth()

  const apiBase = config.public.apiBase

  const request = async (
    endpoint: string,
    options: any = {},
    { expectedVersion = null }: any = {}
  ) => {
    const headers = {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
      ...options.headers
    }

    if (expectedVersion !== null) {
      headers['X-Expected-Version'] = String(expectedVersion)
    }

    const response = await fetch(`${apiBase}${endpoint}`, {
      ...options,
      headers
    })

    if (response.headers.get('Content-Type')?.includes('application/vnd.openxmlformats')) {
      return response
    }

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.error || `请求失败: ${response.status}`)
    }

    return data
  }

  const get = (endpoint: string, params?: Record<string, any>) => {
    let url = endpoint
    if (params) {
      const searchParams = new URLSearchParams()
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          searchParams.append(key, String(value))
        }
      })
      const queryString = searchParams.toString()
      if (queryString) {
        url += `?${queryString}`
      }
    }
    return request(url, { method: 'GET' })
  }

  const post = (endpoint: string, body?: any, options?: any) => {
    return request(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
      ...options
    }, options)
  }

  const put = (endpoint: string, body?: any, options?: any) => {
    return request(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
      ...options
    }, options)
  }

  const upload = (endpoint: string, formData: FormData) => {
    const headers = getAuthHeaders()
    return fetch(`${apiBase}${endpoint}`, {
      method: 'POST',
      headers,
      body: formData
    }).then(res => res.json())
  }

  return {
    request,
    get,
    post,
    put,
    upload
  }
}
