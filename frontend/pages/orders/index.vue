<template>
  <NuxtLayout>
    <div>
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="font-serif text-2xl text-primary">团购订单列表</h1>
          <p class="text-sm text-gray-500 mt-1">追踪团购订单的登记、审核与归档状态</p>
        </div>
        <button
          v-if="userRole === 'registrar'"
          @click="navigateTo('/orders/create')"
          class="px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent-dark transition-colors text-sm"
        >
          + 发起团购订单
        </button>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-gray-100">
        <div class="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
          <div class="flex items-center gap-1">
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
          <div class="flex-1 min-w-[200px]">
            <input
              v-model="searchKeyword"
              type="text"
              placeholder="搜索订单号、商品名、社区名..."
              class="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              @input="debouncedSearch"
            />
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="bg-gray-50/50">
                <th class="px-4 py-3 text-left font-medium text-gray-500">订单编号</th>
                <th class="px-4 py-3 text-left font-medium text-gray-500">商品名称</th>
                <th class="px-4 py-3 text-left font-medium text-gray-500">社区</th>
                <th class="px-4 py-3 text-right font-medium text-gray-500">金额</th>
                <th class="px-4 py-3 text-center font-medium text-gray-500">状态</th>
                <th class="px-4 py-3 text-center font-medium text-gray-500">异常</th>
                <th class="px-4 py-3 text-left font-medium text-gray-500">登记时间</th>
                <th class="px-4 py-3 text-center font-medium text-gray-500">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="order in orders"
                :key="order.id"
                class="border-t border-gray-50 hover:bg-gray-50/50 transition-colors cursor-pointer"
                @click="navigateTo(`/orders/${order.id}`)"
              >
                <td class="px-4 py-3 font-mono text-xs text-primary">{{ order.order_no }}</td>
                <td class="px-4 py-3">
                  {{ order.product_name }}
                  <span v-if="order.has_correction" class="ml-1 text-[10px] text-accent bg-accent/10 px-1 rounded">补正</span>
                </td>
                <td class="px-4 py-3 text-gray-600">{{ order.community_name }}</td>
                <td class="px-4 py-3 text-right font-mono">¥{{ order.total_amount.toFixed(2) }}</td>
                <td class="px-4 py-3 text-center">
                  <StatusBadge :status="order.status" />
                </td>
                <td class="px-4 py-3 text-center">
                  <ExceptionBadge :reason="order.exception_reason" />
                </td>
                <td class="px-4 py-3 text-gray-500 text-xs">{{ formatDate(order.created_at) }}</td>
                <td class="px-4 py-3 text-center">
                  <div class="flex items-center justify-center gap-1">
                    <button
                      @click.stop="navigateTo(`/orders/${order.id}`)"
                      class="px-2 py-1 text-xs text-primary hover:bg-primary-50 rounded transition-colors"
                    >
                      详情
                    </button>
                    <button
                      v-if="userRole === 'registrar' && order.has_correction === false && order.exception_reason === 'returned_correction'"
                      @click.stop="navigateTo(`/orders/${order.id}/correct`)"
                      class="px-2 py-1 text-xs text-accent hover:bg-accent/10 rounded transition-colors"
                    >
                      补正
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="orders.length === 0">
                <td colspan="8" class="px-4 py-12 text-center text-gray-400">暂无订单数据</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { GroupOrder } from '~/types'
import StatusBadge from '~/components/StatusBadge.vue'
import ExceptionBadge from '~/components/ExceptionBadge.vue'
import { ref, onMounted, onActivated } from 'vue'

definePageMeta({ layout: 'default' })

const { userRole, isLoggedIn, restore } = useAuth()
const { fetchOrders } = useApi()

const filterStatus = ref('')
const searchKeyword = ref('')
const orders = ref<GroupOrder[]>([])

const statusFilters = [
  { value: '', label: '全部' },
  { value: 'pending', label: '待审核' },
  { value: 'approved', label: '审核通过' },
  { value: 'synced', label: '已同步' },
]

let searchTimer: ReturnType<typeof setTimeout> | null = null

const debouncedSearch = () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => loadOrders(), 300)
}

watch(filterStatus, () => loadOrders())

const loadOrders = async () => {
  try {
    const params: Record<string, string> = {}
    if (filterStatus.value) params.status = filterStatus.value
    if (searchKeyword.value) params.keyword = searchKeyword.value
    const result = await fetchOrders(params)
    orders.value = result.orders
  } catch (e) {
    console.error('加载订单失败', e)
  }
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

onMounted(async () => {
  await restore()
  if (!isLoggedIn.value) {
    navigateTo('/login')
    return
  }
  await loadOrders()
})

onActivated(async () => {
  if (isLoggedIn.value) {
    await loadOrders()
  }
})
</script>
