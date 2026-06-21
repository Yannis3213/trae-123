import { create } from 'zustand'
import type { PurchaseOrder, OrderDetail, OrderListRequest } from '@/types'
import { api } from '@/api/client'

interface OrderFilters {
  status: string
  supplier: string
  date_from: string
  date_to: string
  created_by: number | undefined
}

interface OrderState {
  orders: PurchaseOrder[]
  total: number
  currentOrder: OrderDetail | null
  filters: OrderFilters
  page: number
  pageSize: number
  selectedIds: Set<number>
  loading: boolean
  detailLoading: boolean

  fetchOrders: () => Promise<void>
  fetchOrderDetail: (id: number) => Promise<void>
  createOrder: (data: { supplier_name: string; items: Array<{ product_name: string; quantity: number; unit: string; unit_price: number }>; remark?: string }) => Promise<number>
  orderAction: (id: number, action: string, reason?: string, items?: Array<{ product_name: string; quantity: number; unit: string; unit_price: number }>) => Promise<void>
  batchAction: (action: string, reason?: string) => Promise<void>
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
}

export const useOrderStore = create<OrderState>((set, get) => ({
  orders: [],
  total: 0,
  currentOrder: null,
  filters: { ...defaultFilters },
  page: 1,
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
      const res = await api.getOrders(params)
      set({ orders: res.items, total: res.total, loading: false })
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

  orderAction: async (id, action, reason, items) => {
    await api.orderAction(id, { action: action as any, reason, items })
    const { fetchOrders, fetchOrderDetail } = get()
    await fetchOrders()
    await fetchOrderDetail(id)
  },

  batchAction: async (action, reason) => {
    const { selectedIds, fetchOrders } = get()
    if (selectedIds.size === 0) return
    await api.batchAction({
      order_ids: Array.from(selectedIds),
      action: action as any,
      reason,
    })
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
    const allIds = orders.map(o => o.id)
    const allSelected = allIds.every(id => selectedIds.has(id))
    if (allSelected) {
      set({ selectedIds: new Set() })
    } else {
      set({ selectedIds: new Set(allIds) })
    }
  },

  clearSelection: () => {
    set({ selectedIds: new Set() })
  },
}))
