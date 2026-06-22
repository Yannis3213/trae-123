import { create } from 'zustand'
import type { PurchaseOrder, OrderDetail, OrderListRequest, OrderAction, BatchAction, FailureType, OrderItem } from '@/types'
import { api } from '@/api/client'

interface OrderFilters {
  status: string
  supplier: string
  date_from: string
  date_to: string
  created_by: number | undefined
  failure_type: string
}

interface OrderState {
  orders: PurchaseOrder[]
  total: number
  page: number
  size: number
  currentOrder: OrderDetail | null
  filters: OrderFilters
  pageSize: number
  selectedIds: Set<number>
  loading: boolean
  detailLoading: boolean

  fetchOrders: () => Promise<void>
  fetchOrderDetail: (id: number) => Promise<void>
  createOrder: (data: { supplier_name: string; items: Array<{ product_name: string; quantity: number; unit: string; unit_price: number }>; remark?: string }) => Promise<number>
  orderAction: (id: number, action: OrderAction, reason?: string, items?: OrderItem[], remark?: string) => Promise<void>
  batchAction: (action: BatchAction, reason?: string, failureType?: FailureType) => Promise<void>
  setFilter: (key: keyof OrderFilters, value: string | number | undefined) => void
  resetFilters: () => void
  setPage: (page: number) => void
  toggleSelect: (id: number) => void
  toggleSelectAll: () => void
  clearSelection: () => void
}

const defaultFilters: OrderFilters = {
  status: '',
  supplier: '',
  date_from: '',
  date_to: '',
  created_by: undefined,
  failure_type: '',
}

export const useOrderStore = create<OrderState>((set, get) => ({
  orders: [],
  total: 0,
  page: 1,
  size: 20,
  currentOrder: null,
  filters: { ...defaultFilters },
  pageSize: 20,
  selectedIds: new Set(),
  loading: false,
  detailLoading: false,

  fetchOrders: async () => {
    set({ loading: true })
    try {
      const { filters, page, pageSize } = get()
      const params: OrderListRequest = {
        page,
        page_size: pageSize,
      }
      if (filters.status) params.status = filters.status
      if (filters.supplier) params.supplier = filters.supplier
      if (filters.date_from) params.date_from = filters.date_from
      if (filters.date_to) params.date_to = filters.date_to
      if (filters.created_by) params.created_by = filters.created_by
      if (filters.failure_type) params.failure_type = filters.failure_type as FailureType
      const res = await api.getOrders(params)
      set({ orders: res.items, total: res.total, page: res.page, size: res.size, loading: false })
    } catch {
      set({ loading: false })
    }
  },

  fetchOrderDetail: async (id: number) => {
    set({ detailLoading: true })
    try {
      const res = await api.getOrder(id)
      set({ currentOrder: res, detailLoading: false })
    } catch {
      set({ detailLoading: false })
    }
  },

  createOrder: async (data) => {
    const res = await api.createOrder(data)
    return res.order.id
  },

  orderAction: async (id, action, reason, items, remark) => {
    const requestData: any = {
      action,
      detail: reason,
      description: reason,
      items,
      remark,
    }
    if (action === 'verify_fail' || action === 'reject') {
      const reasonLower = (reason || '').toLowerCase()
      let failure_type: FailureType = 'missing_material'
      if (reasonLower.includes('退回') || reasonLower.includes('return') || reasonLower.includes('退货')) {
        failure_type = 'returned'
      }
      requestData.failure_type = failure_type
    }
    await api.orderAction(id, requestData)
    const { fetchOrders, fetchOrderDetail } = get()
    await fetchOrders()
    await fetchOrderDetail(id)
  },

  batchAction: async (action, reason, failureType) => {
    const { selectedIds, fetchOrders } = get()
    if (selectedIds.size === 0) return
    const requestData: any = {
      order_ids: Array.from(selectedIds),
      action,
      detail: reason,
    }
    if ((action.includes('verify_fail') || action.includes('reject')) && failureType) {
      requestData.failure_type = failureType
    }
    await api.batchAction(requestData)
    set({ selectedIds: new Set() })
    await fetchOrders()
  },

  setFilter: (key, value) => {
    set((state) => ({
      filters: { ...state.filters, [key]: value },
      page: 1,
    }))
  },

  resetFilters: () => {
    set({ filters: { ...defaultFilters }, page: 1 })
  },

  setPage: (page) => {
    set({ page })
  },

  toggleSelect: (id) => {
    set((state) => {
      const order = state.orders.find(o => o.id === id)
      if (order?.is_demo) return state
      const next = new Set(state.selectedIds)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return { selectedIds: next }
    })
  },

  toggleSelectAll: () => {
    const { orders, selectedIds } = get()
    const selectableIds = orders.filter(o => !o.is_demo).map(o => o.id)
    const allSelected = selectableIds.length > 0 && selectableIds.every(id => selectedIds.has(id))
    if (allSelected) {
      const next = new Set(selectedIds)
      selectableIds.forEach(id => next.delete(id))
      set({ selectedIds: next })
    } else {
      const next = new Set(selectedIds)
      selectableIds.forEach(id => next.add(id))
      set({ selectedIds: next })
    }
  },

  clearSelection: () => {
    set({ selectedIds: new Set() })
  },
}))
