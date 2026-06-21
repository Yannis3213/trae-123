<template>
  <NuxtLayout>
    <div>
      <div class="mb-6">
        <h1 class="font-serif text-2xl text-primary">过程核验</h1>
        <p class="text-sm text-gray-500 mt-1">审核主管审核办理团购订单</p>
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
            v-for="order in pendingOrders"
            :key="order.id"
            class="p-4 hover:bg-gray-50/50 transition-colors cursor-pointer"
            @click="navigateTo(`/orders/${order.id}`)"
          >
            <div class="flex items-center justify-between">
              <div class="flex-1">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs text-primary">{{ order.order_no }}</span>
                  <StatusBadge :status="order.status" />
                  <ExceptionBadge :reason="order.exception_reason" />
                </div>
                <div class="text-sm mt-1">{{ order.product_name }} &middot; {{ order.community_name }}</div>
              </div>
              <div class="text-right">
                <div class="font-mono text-sm">¥{{ order.total_amount.toFixed(2) }}</div>
                <div class="text-xs text-gray-400">{{ formatDate(order.created_at) }}</div>
              </div>
            </div>
          </div>
          <div v-if="pendingOrders.length === 0" class="p-8 text-center text-gray-400 text-sm">
            暂无待核验订单
          </div>
        </div>
      </div>
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { GroupOrder } from '~/types'
import StatusBadge from '~/components/StatusBadge.vue'
import ExceptionBadge from '~/components/ExceptionBadge.vue'

definePageMeta({ layout: 'default' })

const { userRole, isLoggedIn, restore } = useAuth()
const { fetchOrders } = useApi()

const filterStatus = ref('pending')
const orders = ref<GroupOrder[]>([])

const statusFilters = [
  { value: 'pending', label: '待审核' },
  { value: 'approved', label: '审核通过' },
  { value: '', label: '全部' },
]

const pendingOrders = computed(() => orders.value)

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
  if (userRole.value !== 'auditor') {
    navigateTo('/orders')
    return
  }
  await loadOrders()
})
</script>
