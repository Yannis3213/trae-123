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
            class="p-4 hover:bg-gray-50/50 transition-colors"
          >
            <div class="flex items-center justify-between">
              <div class="flex-1 cursor-pointer" @click="goDetail(order.id)">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs text-primary">{{ order.order_no }}</span>
                  <StatusBadge :status="order.status" />
                  <span v-if="order.has_correction" class="text-[10px] text-accent bg-accent/10 px-1.5 py-0.5 rounded">补正</span>
                </div>
                <div class="text-sm mt-1">{{ order.product_name }} &middot; {{ order.community_name }}</div>
              </div>
              <div class="flex items-center gap-3">
                <div class="text-right">
                  <div class="font-mono text-sm">¥{{ order.total_amount.toFixed(2) }}</div>
                  <div class="text-xs text-gray-400">{{ formatDate(order.created_at) }}</div>
                </div>
                <div v-if="canReview && order.status === 'approved'" class="flex gap-1">
                  <button
                    @click.stop="reviewApprove(order.id)"
                    class="px-3 py-1.5 bg-indigo-600 text-white rounded text-xs hover:bg-indigo-700 transition-colors"
                  >
                    复核通过
                  </button>
                  <button
                    @click.stop="showRejectModal(order.id)"
                    class="px-3 py-1.5 bg-red-500 text-white rounded text-xs hover:bg-red-600 transition-colors"
                  >
                    退回
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div v-if="filteredOrders.length === 0" class="p-8 text-center text-gray-400 text-sm">
            暂无订单
          </div>
        </div>
      </div>

      <div v-if="showReject" class="fixed inset-0 bg-black/40 flex items-center justify-center z-50" @click.self="showReject = false">
        <div class="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
          <h3 class="font-serif text-lg text-primary mb-4">复核退回</h3>
          <div class="space-y-3">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">退回原因</label>
              <select v-model="rejectReason"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
                <option value="returned_correction">退回补正</option>
                <option value="status_conflict">状态冲突</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">详细说明</label>
              <input v-model="rejectDesc" type="text"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div class="flex gap-3 pt-2">
              <button @click="confirmReject"
                class="flex-1 py-2.5 bg-red-500 text-white rounded-lg text-sm hover:bg-red-600 transition-colors">
                确认退回
              </button>
              <button @click="showReject = false"
                class="px-6 py-2.5 border border-gray-300 text-gray-600 rounded-lg text-sm hover:bg-gray-50 transition-colors">
                取消
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { GroupOrder } from '~/types'
import StatusBadge from '~/components/StatusBadge.vue'
import { ref, onMounted, onActivated, watch, computed } from 'vue'

definePageMeta({ layout: 'default' })

const { userRole, isLoggedIn, restore } = useAuth()
const { fetchOrders, reviewOrder } = useApi()

const filterStatus = ref('approved')
const orders = ref<GroupOrder[]>([])
const showReject = ref(false)
const rejectOrderId = ref('')
const rejectReason = ref('returned_correction')
const rejectDesc = ref('')

const canReview = computed(() => userRole.value === 'reviewer')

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

const goDetail = (id: string) => {
  navigateTo(`/orders/${id}`)
}

const reviewApprove = async (id: string) => {
  try {
    await reviewOrder(id, 'approve', '复核归档快捷复核通过')
    await loadOrders()
  } catch (e) {
    console.error('复核通过失败', e)
  }
}

const showRejectModal = (id: string) => {
  rejectOrderId.value = id
  rejectDesc.value = ''
  showReject.value = true
}

const confirmReject = async () => {
  if (!rejectOrderId.value) return
  try {
    await reviewOrder(rejectOrderId.value, 'reject', '', rejectReason.value, rejectDesc.value || '复核退回')
    showReject.value = false
    await loadOrders()
  } catch (e) {
    console.error('复核退回失败', e)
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

onActivated(async () => {
  if (isLoggedIn.value && (userRole.value === 'reviewer' || userRole.value === 'city_manager')) {
    await loadOrders()
  }
})
</script>
