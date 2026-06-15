export const useApi = () => {
  const config = useRuntimeConfig()
  const baseUrl = config.public.apiBase

  const get = async (path: string, params?: any) => {
    const url = new URL(`${baseUrl}${path}`)
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.append(key, String(value))
        }
      })
    }
    return await $fetch(url.toString())
  }

  const post = async (path: string, body?: any, params?: any) => {
    const url = new URL(`${baseUrl}${path}`)
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.append(key, String(value))
        }
      })
    }
    return await $fetch(url.toString(), {
      method: 'POST',
      body
    })
  }

  const put = async (path: string, body?: any, params?: any) => {
    const url = new URL(`${baseUrl}${path}`)
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.append(key, String(value))
        }
      })
    }
    return await $fetch(url.toString(), {
      method: 'PUT',
      body
    })
  }

  return { get, post, put, baseUrl }
}
