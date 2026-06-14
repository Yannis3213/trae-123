import { defineStore } from 'pinia'
import request from '@/utils/request'
import dayjs from 'dayjs'
import { statusTextMap, roleTextMap, priorityTextMap } from '@/stores/user'

export const getStatusText = (status) => statusTextMap[status] || status
export const getRoleText = (role) => roleTextMap[role] || role
export const getPriorityText = (priority) => priorityTextMap[priority] || priority

export const adaptOrder = (order) => {
  if (!order) return null
  return {
    ...order,
    orderNo: order.order_no,
    customer: order.customer_name,
    product: order.product_name,
    statusText: getStatusText(order.status),
    priorityText: getPriorityText(order.priority),
    deadline: order.due_time,
    handler: order.assignee || getRoleText(order.current_handler),
    currentHandlerRole: order.current_handler,
    currentHandlerText: getRoleText(order.current_handler)
  }
}

export const useOrderStore = defineStore('order', {
  state: () => ({
    orders: [],
    currentOrder: null,
    currentOrderDetail: null,
    filters: {
      status: '',
      priority: '',
      exception: '',
      keyword: ''
    },
    selectedIds: [],
    statistics: {
      by_status: { pending_assign: 0, assigned: 0, visited: 0 },
      by_role: { operations: 0, warehouse: 0, shop_owner: 0 },
      by_warning: { normal: 0, warning: 0, overdue: 0 }
    }
  }),
  getters: {
    adaptedOrders: (state) => state.orders.map((o) => adaptOrder(o)),
    pendingCount: (state) => state.statistics.by_status.pending_assign || 0,
    assignedCount: (state) => state.statistics.by_status.assigned || 0,
    visitedCount: (state) => state.statistics.by_status.visited || 0,
    warningCount: (state) => state.statistics.by_warning.warning || 0,
    overdueCount: (state) => state.statistics.by_warning.overdue || 0
  },
  actions: {
    setFilters(filters) {
      this.filters = { ...this.filters, ...filters }
    },
    resetFilters() {
      this.filters = {
        status: '',
        priority: '',
        exception: '',
        keyword: ''
      }
    },
    setSelectedIds(ids) {
      this.selectedIds = ids
    },
    getOrderById(id) {
      const order = this.orders.find((o) => o.id === Number(id))
      return adaptOrder(order)
    },
    setCurrentOrder(order) {
      this.currentOrder = order
    },
    async fetchOrders(params = {}) {
      const query = {}
      const mergedFilters = { ...this.filters, ...params }
      if (mergedFilters.status) query.status = mergedFilters.status
      if (mergedFilters.priority) query.priority = mergedFilters.priority
      if (mergedFilters.exception === '1' || mergedFilters.exception === 1) query.exception = 1
      if (mergedFilters.keyword) query.keyword = mergedFilters.keyword
      const res = await request.get('/orders', { params: query })
      this.orders = res.data || []
      return this.adaptedOrders
    },
    async getOrderDetail(id) {
      const res = await request.get(`/orders/${id}`)
      const raw = res.data || {}
      const { attachments = [], logs = [], audit_notes = [], exceptions = [], ...orderFields } = raw
      const adaptedOrder = adaptOrder(orderFields)
      this.currentOrderDetail = { order: adaptedOrder, attachments, logs, audit_notes, exceptions }
      this.currentOrder = adaptedOrder
      return this.currentOrderDetail
    },
    async assignOrders(ids, handler, remark = '') {
      const operations = ids.map((id) => {
        const rawOrder = this.orders.find((o) => o.id === Number(id))
        return {
          order_id: Number(id),
          target_status: 'assigned',
          assignee: handler,
          remark: remark || `转办给 ${handler}`,
          version: rawOrder ? rawOrder.version : 1
        }
      })
      const res = await request.post('/orders/batch', { operations })
      const results = (res.data || []).map((item) => ({
        id: item.order_id,
        order_id: item.order_id,
        success: item.success,
        message: item.message
      }))
      await this.fetchOrders()
      return results
    },
    async reviewOrder(id, remark = '') {
      const detailOrder = this.currentOrderDetail?.order
      const rawOrder = this.orders.find((o) => o.id === Number(id))
      const sourceOrder = detailOrder || rawOrder
      const res = await request.put(`/orders/${id}/status`, {
        target_status: 'visited',
        remark: remark || '复核通过，已回访',
        version: sourceOrder ? sourceOrder.version : 1
      })
      await this.fetchOrders()
      if (this.currentOrderDetail && this.currentOrderDetail.order?.id === Number(id)) {
        await this.getOrderDetail(id)
      }
      return { success: true, data: res.data }
    },
    async returnCorrection(id, remark = '') {
      const detailOrder = this.currentOrderDetail?.order
      const rawOrder = this.orders.find((o) => o.id === Number(id))
      const sourceOrder = detailOrder || rawOrder
      const res = await request.put(`/orders/${id}/status`, {
        target_status: 'pending_assign',
        remark: remark || '退回补正',
        version: sourceOrder ? sourceOrder.version : 1
      })
      await this.fetchOrders()
      if (this.currentOrderDetail && this.currentOrderDetail.order?.id === Number(id)) {
        await this.getOrderDetail(id)
      }
      return { success: true, data: res.data }
    },
    async updateEvidence(orderId, field, value) {
      const rawOrder = this.orders.find((o) => o.id === Number(orderId))
      const detailOrder = this.currentOrderDetail?.order
      const sourceOrder = detailOrder || rawOrder
      const res = await request.put(`/orders/${orderId}/evidence`, {
        [field]: value,
        version: sourceOrder ? sourceOrder.version : 1
      })
      await this.fetchOrders()
      if (this.currentOrderDetail && this.currentOrderDetail.order?.id === Number(orderId)) {
        await this.getOrderDetail(orderId)
      }
      return { success: true, data: res.data }
    },
    async addRemark(id, content) {
      const res = await request.post(`/orders/${id}/notes`, { content })
      if (this.currentOrderDetail && this.currentOrderDetail.order?.id === Number(id)) {
        await this.getOrderDetail(id)
      }
      await this.fetchOrders()
      return { success: true, data: res.data }
    },
    async recordException(id, reason_type, description) {
      const res = await request.post(`/orders/${id}/exceptions`, {
        reason_type: reason_type || '其他',
        description
      })
      await this.fetchOrders()
      if (this.currentOrderDetail && this.currentOrderDetail.order?.id === Number(id)) {
        await this.getOrderDetail(id)
      }
      return { success: true, data: res.data }
    },
    async uploadAttachment(id, file_name, file_url) {
      const res = await request.post(`/orders/${id}/attachments`, { file_name, file_url })
      await this.fetchOrders()
      if (this.currentOrderDetail && this.currentOrderDetail.order?.id === Number(id)) {
        await this.getOrderDetail(id)
      }
      return { success: true, data: res.data }
    },
    async auditOrder(id, content) {
      const res = await request.post(`/orders/${id}/audit`, { content })
      await this.fetchOrders()
      if (this.currentOrderDetail && this.currentOrderDetail.order?.id === Number(id)) {
        await this.getOrderDetail(id)
      }
      return { success: true, data: res.data }
    },
    async fetchStatistics() {
      const res = await request.get('/statistics')
      this.statistics = res.data || {
        by_status: { pending_assign: 0, assigned: 0, visited: 0 },
        by_role: { operations: 0, warehouse: 0, shop_owner: 0 },
        by_warning: { normal: 0, warning: 0, overdue: 0 }
      }
      return this.statistics
    }
  }
})
