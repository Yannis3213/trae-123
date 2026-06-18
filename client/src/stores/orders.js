import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  fetchOrders, fetchOrder, createOrder, updateOrder,
  confirmWork, verifyOrder, settleFee, transitionStatus,
  batchImport, retryImport, fetchImportRecords, fetchStats, fetchOperationLogs,
} from '../api'

export const useOrderStore = defineStore('orders', () => {
  const orders = ref([])
  const currentOrder = ref(null)
  const currentLogs = ref([])
  const stats = ref({ total: 0, pending_sign: 0, anomaly_return: 0, sign_completed: 0, overdue: 0 })
  const importRecords = ref([])
  const operationLogs = ref([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(20)
  const loading = ref(false)
  const importResult = ref(null)

  const filters = ref({
    responsible_name: '',
    priority: '',
    deadline: '',
    status: '',
  })

  const pendingSignOrders = computed(() => orders.value.filter(o => o.status === 'pending_sign'))
  const anomalyReturnOrders = computed(() => orders.value.filter(o => o.status === 'anomaly_return'))
  const signCompletedOrders = computed(() => orders.value.filter(o => o.status === 'sign_completed'))

  async function refreshAll() {
    await Promise.all([loadStats(), loadOrders()])
  }

  async function loadOrders(resetPage = false) {
    if (resetPage) page.value = 1
    loading.value = true
    try {
      const params = { ...filters.value, page: page.value, page_size: pageSize.value }
      Object.keys(params).forEach(k => { if (params[k] === '' || params[k] === null || params[k] === undefined) delete params[k] })
      const res = await fetchOrders(params)
      orders.value = res.data.data || []
      total.value = res.data.total || 0
      page.value = res.data.page || 1
    } finally {
      loading.value = false
    }
  }

  async function loadOrder(id) {
    loading.value = true
    try {
      const res = await fetchOrder(id)
      currentOrder.value = res.data.order || null
      currentLogs.value = res.data.logs || []
    } finally {
      loading.value = false
    }
  }

  async function addOrder(data) {
    const res = await createOrder(data)
    await refreshAll()
    return res.data
  }

  async function editOrder(id, data) {
    const res = await updateOrder(id, data)
    await loadOrder(id)
    await refreshAll()
    return res.data
  }

  async function doTransition(data) {
    const res = await transitionStatus(data)
    if (currentOrder.value && currentOrder.value.id === data.order_id) {
      await loadOrder(data.order_id)
    }
    await refreshAll()
    return res.data
  }

  async function doConfirmWork(id, operator) {
    const res = await confirmWork(id, { operator })
    await loadOrder(id)
    await refreshAll()
    return res.data
  }

  async function doVerify(id, data) {
    const res = await verifyOrder(id, data)
    await loadOrder(id)
    await refreshAll()
    return res.data
  }

  async function doSettleFee(id, data) {
    const res = await settleFee(id, data)
    await loadOrder(id)
    await refreshAll()
    return res.data
  }

  async function doBatchImport(data) {
    loading.value = true
    try {
      const res = await batchImport(data)
      importResult.value = res.data
      await refreshAll()
      return res.data
    } finally {
      loading.value = false
    }
  }

  async function doRetryImport(batchNo) {
    const res = await retryImport(batchNo)
    if (importResult.value && importResult.value.batch_no === batchNo) {
      await loadImportRecords(batchNo)
    }
    return res.data
  }

  async function loadStats() {
    try {
      const res = await fetchStats()
      stats.value = res.data
    } catch {}
  }

  async function loadImportRecords(batchNo) {
    const params = batchNo ? { batch_no: batchNo } : {}
    const res = await fetchImportRecords(params)
    importRecords.value = res.data.data || []
  }

  async function loadOperationLogs(orderId) {
    const params = orderId ? { order_id: orderId } : { limit: 100 }
    const res = await fetchOperationLogs(params)
    operationLogs.value = res.data.data || []
  }

  return {
    orders, currentOrder, currentLogs, stats, importRecords, operationLogs,
    total, page, pageSize, loading, importResult, filters,
    pendingSignOrders, anomalyReturnOrders, signCompletedOrders,
    loadOrders, loadOrder, addOrder, editOrder, doTransition, doConfirmWork,
    doVerify, doSettleFee, doBatchImport, doRetryImport, refreshAll,
    loadStats, loadImportRecords, loadOperationLogs,
  }
})
