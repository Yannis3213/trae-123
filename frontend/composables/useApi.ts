import type { GroupOrder, GroupOrderDetail } from '~/types'

export const useApi = () => {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase
  const { getAuthHeaders } = useAuth()

  const fetchOrders = async (params?: { status?: string; keyword?: string }) => {
    const query = new URLSearchParams()
    if (params?.status) query.set('status', params.status)
    if (params?.keyword) query.set('keyword', params.keyword)
    const url = `${apiBase}/api/orders${query.toString() ? '?' + query.toString() : ''}`
    const { data, error } = await useFetch<{ orders: GroupOrder[]; total: number }>(url, {
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value!
  }

  const fetchOrder = async (id: string): Promise<GroupOrderDetail> => {
    const { data, error } = await useFetch<GroupOrderDetail>(`${apiBase}/api/orders/${id}`, {
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value!
  }

  const createOrder = async (orderData: Record<string, any>) => {
    const { data, error } = await useFetch(`${apiBase}/api/orders`, {
      method: 'POST',
      body: orderData,
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value
  }

  const correctOrder = async (id: string, corrections: Array<{ field_name: string; corrected_value: any; reason: string }>) => {
    const { data, error } = await useFetch(`${apiBase}/api/orders/${id}/correct`, {
      method: 'PUT',
      body: { corrections },
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value
  }

  const auditOrder = async (id: string, action: string, remark?: string, reason_type?: string, description?: string) => {
    const body: Record<string, string> = { action, remark: remark || '' }
    if (reason_type) body.reason_type = reason_type
    if (description) body.description = description
    const { data, error } = await useFetch(`${apiBase}/api/orders/${id}/audit`, {
      method: 'PUT',
      body,
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value
  }

  const reviewOrder = async (id: string, action: string, remark?: string, reason_type?: string, description?: string) => {
    const body: Record<string, string> = { action, remark: remark || '' }
    if (reason_type) body.reason_type = reason_type
    if (description) body.description = description
    const { data, error } = await useFetch(`${apiBase}/api/orders/${id}/review`, {
      method: 'PUT',
      body,
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value
  }

  const addAuditNote = async (id: string, content: string) => {
    const { data, error } = await useFetch(`${apiBase}/api/orders/${id}/audit-notes`, {
      method: 'POST',
      body: { content },
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value
  }

  const markException = async (id: string, reason_type: string, description: string) => {
    const { data, error } = await useFetch(`${apiBase}/api/orders/${id}/exceptions`, {
      method: 'POST',
      body: { reason_type, description },
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value
  }

  const uploadAttachment = async (id: string, file_name: string, file_path: string) => {
    const { data, error } = await useFetch(`${apiBase}/api/orders/${id}/attachments`, {
      method: 'POST',
      body: { file_name, file_path },
      headers: getAuthHeaders(),
    })
    if (error.value) throw new Error(error.value.message)
    return data.value
  }

  return {
    fetchOrders,
    fetchOrder,
    createOrder,
    correctOrder,
    auditOrder,
    reviewOrder,
    addAuditNote,
    markException,
    uploadAttachment,
  }
}
