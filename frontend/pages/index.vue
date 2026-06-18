<template>
  <div>
    <div class="flex-between mb-3">
      <h2>备件更换单队列</h2>
      <div class="flex gap-sm">
        <span class="refresh-info">
          <span v-if="lastRefresh">上次刷新: {{ lastRefresh }}</span>
          <button class="btn btn-outline btn-sm" @click="fetchOrders">🔄 刷新</button>
        </span>
        <button v-if="isInspector" class="btn btn-primary" @click="navigateTo('/orders/new')">
          ＋ 新建更换单
        </button>
      </div>
    </div>

    <div class="stats-bar">
      <div class="stat-item">
        <span class="stat-count" style="color: var(--color-draft)">{{ counts.draft }}</span>
        <span class="stat-label">草稿</span>
      </div>
      <div class="stat-item">
        <span class="stat-count" style="color: var(--color-warning)">{{ counts.pending }}</span>
        <span class="stat-label">待复核</span>
      </div>
      <div class="stat-item">
        <span class="stat-count" style="color: var(--color-success)">{{ counts.archived }}</span>
        <span class="stat-label">已归档</span>
      </div>
      <div class="stat-item">
        <span class="stat-count" style="color: var(--color-warning)">{{ counts.upcoming }}</span>
        <span class="stat-label">临期</span>
      </div>
      <div class="stat-item">
        <span class="stat-count" style="color: var(--color-danger)">{{ counts.overdue }}</span>
        <span class="stat-label">逾期</span>
      </div>
    </div>

    <div class="tab-bar">
      <div
        v-for="tab in tabs"
        :key="tab.key"
        :class="{ 'tab-active': activeGroup === tab.key }"
        class="tab-item"
        @click="activeGroup = tab.key"
      >
        {{ tab.label }}
        <span v-if="tab.key !== '全部'" class="tab-count">({{ getTabCount(tab.key) }})</span>
      </div>
    </div>

    <div v-if="loading && orders.length === 0" class="page-loading">
      <span class="loading-spinner"></span>
    </div>

    <OrderQueue
      v-else
      :orders="orders"
      :active-group="activeGroup"
      @select="navigateToOrder"
      @open-evidence="handleEvidenceOpen"
    />
  </div>
</template>

<script setup lang="ts">
interface Order {
  id: string
  title: string
  site_name: string
  status: string
  current_handler_name: string
  current_handler_role: string
  deadline: string
  exception_type?: string
  evidence_count?: number
  material_count?: number
  inventory_count?: number
  [key: string]: any
}

const { $get } = useApi()
const { isLoggedIn, isInspector, checkAuth } = useAuth()

const orders = ref<Order[]>([])
const loading = ref(false)
const activeGroup = ref('全部')
const lastRefresh = ref('')

const tabs = [
  { key: '全部', label: '全部' },
  { key: '草稿', label: '草稿' },
  { key: '待复核', label: '待复核' },
  { key: '已归档', label: '已归档' },
  { key: '临期', label: '临期' },
  { key: '逾期', label: '逾期' }
]

const isOverdue = (order: Order) => {
  return new Date(order.deadline) < new Date() && order.status !== '已归档'
}

const isUpcoming = (order: Order) => {
  const dl = new Date(order.deadline)
  const now = new Date()
  const diff = dl.getTime() - now.getTime()
  return diff > 0 && diff <= 3 * 24 * 60 * 60 * 1000 && order.status !== '已归档'
}

const counts = computed(() => {
  const draft = orders.value.filter(o => o.status === '草稿').length
  const pending = orders.value.filter(o => o.status === '待复核').length
  const archived = orders.value.filter(o => o.status === '已归档').length
  const upcoming = orders.value.filter(o => isUpcoming(o)).length
  const overdue = orders.value.filter(o => isOverdue(o)).length
  return { draft, pending, archived, upcoming, overdue }
})

const getTabCount = (key: string): number => {
  const map: Record<string, number> = {
    '草稿': counts.value.draft,
    '待复核': counts.value.pending,
    '已归档': counts.value.archived,
    '临期': counts.value.upcoming,
    '逾期': counts.value.overdue
  }
  return map[key] || 0
}

const fetchOrders = async () => {
  loading.value = true
  try {
    const data = await $get<{ orders: Order[], groups: any }>('/api/orders')
    orders.value = data.orders || []
    lastRefresh.value = new Date().toLocaleTimeString('zh-CN')
  } catch (e) {
    console.error('获取订单列表失败', e)
  } finally {
    loading.value = false
  }
}

const navigateToOrder = (id: string) => {
  navigateTo(`/orders/${id}`)
}

const handleEvidenceOpen = (type: string, orderId: string) => {
  navigateTo(`/orders/${orderId}#evidence-${type}`)
}

let refreshTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  checkAuth()
  if (!isLoggedIn.value) {
    navigateTo('/login')
    return
  }
  fetchOrders()
  refreshTimer = setInterval(() => {
    fetchOrders()
  }, 30000)
})

onUnmounted(() => {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
})
</script>

<style scoped>
.tab-count {
  font-size: 0.75rem;
  color: var(--text-secondary);
  margin-left: 2px;
}

.tab-active .tab-count {
  color: var(--color-primary-light);
}

.page-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
}
</style>
