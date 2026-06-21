<template>
  <NuxtLayout>
    <div>
      <div class="mb-6">
        <h1 class="font-serif text-2xl text-primary">
          {{ userRole === 'city_manager' ? '查看记录' : '复核归档' }}
        </h1>
        <p class="text-sm text-gray-500 mt-1">
          {{ userRole === 'city_manager' ? '城市经理查看团长运营与履约专员记录' : '复核负责人对审核通过订单进行复核归档' }}
        </p>
      </div>

      <div v-if="userRole === 'city_manager'" class="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4 text-sm text-amber-700">
        城市经理可在复核前查看团长运营和履约专员的记录，此页面为只读视图
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-gray-100">
        <div class="p-4 border-b border-gray-100">
          <div class="flex items-center gap-2">
            <button
              v-for="s in statusFilters"
              :key="s.value"
              @click="filterStatus = s.value"
              class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
              :class="filterStatus === s.value
                ? 'bg-primary text-white'
                : 'bg-gray-50 text-gray-600 hover:bg-gray-100'"
            >
              {{ s.label }}
            </button>
          </div>
        </div>

        <div class="divide-y divide-gray-50">
          <div
            v-for="order in filteredOrders"
            :key="order.id"
            class="p-4 hover:bg-gray-50/50 transition-colors cursor-pointer"
            @click="navigateTo(`/orders/${order.id}`)"
          >
            <div class="flex items-center justify-between">
              <div class="flex-1">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs text-primary">{{ order.order_no }}</span>
                  <StatusBadge :status="order.status" />
                  <span v-if="order.has_correction" class="text-[10px] text-accent bg-accent/10 px-1 rounded">补正</span>
                </div>
                <div class="text-sm mt-1">{{ order.product_name }} &middot; {{ order.community_name }}</div>
              </div>
              <div class="text-right">
                <div class="font-mono text-sm">¥{{ order.total_amount.toFixed(2) }}</div>
                <div class="text-xs text-gray-400">{{ formatDate(order.created_at) }}</div>
              </div>
            </div>
          </div>
          <div v-if="filteredOrders.length === 0" class="p-8 text-center text-gray-400 text-sm">
            暂无订单
          </div>
        </div>
      </div>
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { GroupOrder } from '~/types'
import StatusBadge from '~/components/StatusBadge.vue'

definePageMeta({ layout: 'default' })

const { userRole, isLoggedIn, restore } = useAuth()
const { fetchOrders } = useApi()

const filterStatus = ref('approved')
const orders = ref<GroupOrder[]>([])

const statusFilters = computed(() => {
  if (userRole.value === 'city_manager') {
    return [
      { value: 'approved', label: '审核通过' },
      { value: 'pending', label: '待审核' },
      { value: 'synced', label: '已同步' },
      { value: '', label: '全部' },
    ]
  }
  return [
    { value: 'approved', label: '待复核' },
    { value: 'synced', label: '已归档' },
    { value: '', label: '全部' },
  ]
})

const filteredOrders = computed(() => orders.value)

watch(filterStatus, () => loadOrders())

const loadOrders = async () => {
  try {
    const params: Record<string, string> = {}
    if (filterStatus.value) params.status = filterStatus.value
    const result = await fetchOrders(params)
    orders.value = result.orders
  } catch (e) {
    console.error('加载订单失败', e)
  }
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

onMounted(async () => {
  await restore()
  if (!isLoggedIn.value) {
    navigateTo('/login')
    return
  }
  if (userRole.value !== 'reviewer' && userRole.value !== 'city_manager') {
    navigateTo('/orders')
    return
  }
  await loadOrders()
})
</script>
