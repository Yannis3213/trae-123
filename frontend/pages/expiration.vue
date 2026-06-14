<template>
  <div>
    <div class="grid grid-cols-3 gap-6 mb-6">
      <div
        class="card p-6 cursor-pointer transition-all"
        :class="{ 'ring-2 ring-green-500 bg-green-50': activeTab === 'normal' }"
        @click="activeTab = 'normal'"
      >
        <div class="flex items-center justify-between">
          <div>
            <div class="stat-value text-green-600">{{ normalCount }}</div>
            <div class="stat-label">正常</div>
          </div>
          <div class="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
            <svg class="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>
      </div>

      <div
        class="card p-6 cursor-pointer transition-all"
        :class="{ 'ring-2 ring-orange-500 bg-orange-50': activeTab === 'soon' }"
        @click="activeTab = 'soon'"
      >
        <div class="flex items-center justify-between">
          <div>
            <div class="stat-value text-orange-600">{{ soonCount }}</div>
            <div class="stat-label">临期 (3天内到期)</div>
          </div>
          <div class="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center">
            <svg class="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
        </div>
      </div>

      <div
        class="card p-6 cursor-pointer transition-all"
        :class="{ 'ring-2 ring-red-500 bg-red-50': activeTab === 'expired' }"
        @click="activeTab = 'expired'"
      >
        <div class="flex items-center justify-between">
          <div>
            <div class="stat-value text-red-600">{{ expiredCount }}</div>
            <div class="stat-label">已逾期</div>
          </div>
          <div class="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
            <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div class="flex items-center gap-4">
          <h3 class="font-semibold">
            {{ activeTab === 'normal' ? '正常处理中' : activeTab === 'soon' ? '临期预警' : '逾期单据' }}
          </h3>
          <span class="text-sm text-gray-500">共 {{ filteredItems.length }} 条</span>
        </div>
        <div v-if="activeTab === 'expired' && selectedIds.length > 0" class="flex items-center gap-2">
          <button @click="showBatchExpireModal = true" class="btn btn-warning text-sm">
            批量推进处理 ({{ selectedIds.length }})
          </button>
        </div>
      </div>

      <div v-if="activeTab === 'expired'" class="px-6 py-3 bg-yellow-50 border-b border-yellow-200">
        <div class="flex items-center gap-2 text-sm text-yellow-800">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>逾期单据批量推进时会逐条拦截校验，请确保单据已完成补正后再推进。</span>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
            <tr>
              <th v-if="activeTab === 'expired'" class="table-header w-12">
                <input
                  type="checkbox"
                  v-model="selectAll"
                  @change="toggleSelectAll"
                  class="w-4 h-4 rounded"
                />
              </th>
              <th class="table-header">单据编号</th>
              <th class="table-header">站点名称</th>
              <th class="table-header">当前状态</th>
              <th class="table-header">当前处理人</th>
              <th class="table-header">节点</th>
              <th class="table-header">截止日期</th>
              <th class="table-header">超期天数</th>
              <th class="table-header">预警说明</th>
              <th class="table-header">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200">
            <tr
              v-for="item in filteredItems"
              :key="item.id"
              class="hover:bg-gray-50"
              :class="{
                'bg-green-50': !item.is_overdue && !item.expiration_warning,
                'bg-orange-50': item.expiration_warning && !item.is_overdue,
                'bg-red-50': item.is_overdue
              }"
            >
              <td v-if="activeTab === 'expired'" class="table-cell">
                <input
                  type="checkbox"
                  :value="item.id"
                  v-model="selectedIds"
                  class="w-4 h-4 rounded"
                />
              </td>
              <td class="table-cell font-medium text-blue-600">
                <a @click="navigateTo(`/billing/${item.id}`)" class="cursor-pointer hover:underline">
                  {{ item.order_no }}
                </a>
              </td>
              <td class="table-cell">{{ item.station_name }}</td>
              <td class="table-cell">
                <span :class="['status-badge', StatusMap[item.status].color]">
                  {{ StatusMap[item.status].label }}
                </span>
              </td>
              <td class="table-cell">
                <div class="flex items-center gap-2">
                  <div class="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center text-xs">
                    {{ item.current_handler_name?.charAt(0) }}
                  </div>
                  <div>
                    <p class="text-sm font-medium">{{ item.current_handler_name }}</p>
                    <p class="text-xs text-gray-500">{{ RoleMap[item.current_handler_role].label }}</p>
                  </div>
                </div>
              </td>
              <td class="table-cell">
                <span :class="['badge text-xs', item.status === 'to_verify' ? 'bg-yellow-100 text-yellow-800' : 'bg-purple-100 text-purple-800']">
                  {{ item.status === 'to_verify' ? '核验节点' : '复核节点' }}
                </span>
              </td>
              <td class="table-cell">
                <span :class="{ 'text-red-600 font-medium': item.is_overdue }">
                  {{ formatDeadline(item) }}
                </span>
              </td>
              <td class="table-cell">
                <span
                  v-if="item.is_overdue"
                  class="text-red-600 font-medium"
                >
                  {{ getOverdueDays(item) }} 天
                </span>
                <span
                  v-else-if="item.expiration_warning"
                  class="text-orange-600"
                >
                  {{ getRemainingDays(item) }} 天后到期
                </span>
                <span v-else class="text-green-600">-</span>
              </td>
              <td class="table-cell">
                <span
                  v-if="item.is_overdue"
                  class="text-red-600 text-sm"
                >
                  {{ item.expiration_warning }}
                </span>
                <span
                  v-else-if="item.expiration_warning"
                  class="text-orange-600 text-sm"
                >
                  {{ item.expiration_warning }}
                </span>
                <span v-else class="text-green-600 text-sm">处理正常</span>
              </td>
              <td class="table-cell">
                <div class="flex items-center gap-2">
                  <button
                    @click="navigateTo(`/billing/${item.id}`)"
                    class="text-blue-600 hover:text-blue-800 text-sm"
                  >
                    详情
                  </button>
                  <button
                    v-if="item.exception_code"
                    @click="navigateTo(`/billing/${item.id}`)"
                    class="text-red-600 hover:text-red-800 text-sm"
                  >
                    补正
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="filteredItems.length === 0 && !loading">
              <td :colspan="activeTab === 'expired' ? 10 : 9" class="table-cell text-center text-gray-500 py-12">
                暂无数据
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="loading" class="p-8 text-center">
        <div class="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-600 border-t-transparent"></div>
        <p class="text-gray-500 mt-2">加载中...</p>
      </div>
    </div>

    <div v-if="showBatchExpireModal" class="modal-overlay" @click.self="showBatchExpireModal = false">
      <div class="modal-content max-w-lg">
        <div class="p-6 border-b border-gray-200">
          <h3 class="text-lg font-semibold">批量推进逾期单据</h3>
          <p class="text-sm text-gray-500 mt-1">已选择 {{ selectedIds.length }} 条逾期单据</p>
        </div>
        <div class="p-6">
          <div class="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <p class="text-sm text-yellow-800 font-medium">⚠️ 注意事项</p>
            <ul class="text-sm text-yellow-700 mt-2 space-y-1">
              <li>• 系统将逐条校验单据状态、处理人、版本等信息</li>
              <li>• 未完成补正的单据将被拦截并返回具体原因</li>
              <li>• 只有状态为「待核验」或「待复核」的单据可以推进</li>
              <li>• 推进后单据将进入下一处理节点或标记异常</li>
            </ul>
          </div>
          <div>
            <label class="label">处理意见</label>
            <textarea v-model="batchComments" class="input" rows="3" placeholder="请输入处理意见（选填）"></textarea>
          </div>
        </div>
        <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
          <button @click="showBatchExpireModal = false" class="btn btn-secondary">取消</button>
          <button @click="submitBatchExpiration" class="btn btn-warning" :disabled="loading">
            {{ loading ? '处理中...' : '确认推进' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showBatchResult" class="modal-overlay" @click.self="showBatchResult = false">
      <div class="modal-content max-w-2xl">
        <div class="p-6 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h3 class="text-lg font-semibold">批量推进结果</h3>
            <p class="text-sm text-gray-500 mt-1">
              成功 {{ batchSuccessCount }} / 失败 {{ batchResults.length - batchSuccessCount }}
            </p>
          </div>
          <button @click="showBatchResult = false" class="text-gray-400 hover:text-gray-600">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="p-6 max-h-96 overflow-y-auto">
          <div class="space-y-3">
            <div
              v-for="result in batchResults"
              :key="result.id"
              class="p-4 rounded-lg border"
              :class="result.success ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'"
            >
              <div class="flex items-start justify-between">
                <div class="flex items-center gap-3">
                  <div
                    class="w-8 h-8 rounded-full flex items-center justify-center"
                    :class="result.success ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'"
                  >
                    <svg v-if="result.success" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                    <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </div>
                  <div>
                    <div class="flex items-center gap-2">
                      <p class="font-medium">{{ result.order_no }}</p>
                      <button
                        v-if="!result.success"
                        @click="navigateTo(`/billing/${result.id}`); showBatchResult = false"
                        class="text-xs text-blue-600 hover:text-blue-800 underline"
                      >
                        去详情补正
                      </button>
                    </div>
                    <p class="text-sm" :class="result.success ? 'text-green-700' : 'text-red-700'">
                      {{ result.message }}
                    </p>
                    <p v-if="result.error_code" class="text-xs text-gray-500 font-mono mt-1">
                      错误码：{{ result.error_code }}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
          <button @click="navigateTo('/batch-results'); showBatchResult = false" class="btn btn-secondary">
            查看完整结果
          </button>
          <button @click="showBatchResult = false; loadData()" class="btn btn-primary">
            确认并刷新
          </button>
        </div>
      </div>
    </div>

    <div v-if="error" class="fixed bottom-4 right-4 max-w-md alert alert-error">
      <div class="flex items-center justify-between">
        <span>{{ error }}</span>
        <button @click="error = ''" class="text-red-600 hover:text-red-800">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { StatusMap, RoleMap, type BillingChange, type BatchResultDetail } from '~/types'

const auth = useAuthStore()
const billing = useBillingStore()

const expirationStats = computed(() => billing.expirationStats)
const loading = computed(() => billing.loading)
const batchResults = computed(() => billing.batchResults)

const activeTab = ref<'normal' | 'soon' | 'expired'>('expired')
const error = ref('')
const selectedIds = ref<string[]>([])
const selectAll = ref(false)
const showBatchExpireModal = ref(false)
const showBatchResult = ref(false)
const batchComments = ref('')
const batchSuccessCount = ref(0)

const normalCount = computed(() => expirationStats.value.find(s => s.type === 'normal')?.count || 0)
const soonCount = computed(() => expirationStats.value.find(s => s.type === 'soon')?.count || 0)
const expiredCount = computed(() => expirationStats.value.find(s => s.type === 'expired')?.count || 0)

const filteredItems = computed(() => {
  const items = expirationStats.value.flatMap(s => s.items || [])
  if (activeTab.value === 'normal') {
    return items.filter((item: BillingChange) => !item.is_overdue && !item.expiration_warning)
  }
  if (activeTab.value === 'soon') {
    return items.filter((item: BillingChange) => item.expiration_warning && !item.is_overdue)
  }
  return items.filter((item: BillingChange) => item.is_overdue)
})

function formatDeadline(item: BillingChange): string {
  const deadline = item.status === 'to_verify' ? item.verify_deadline :
                   item.status === 'to_review' ? item.review_deadline : null
  if (!deadline) return '-'
  return new Date(deadline).toLocaleDateString('zh-CN')
}

function getOverdueDays(item: BillingChange): number {
  const deadline = item.status === 'to_verify' ? item.verify_deadline :
                   item.status === 'to_review' ? item.review_deadline : null
  if (!deadline) return 0
  const deadlineDate = new Date(deadline)
  const now = new Date()
  const diff = now.getTime() - deadlineDate.getTime()
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}

function getRemainingDays(item: BillingChange): number {
  const deadline = item.status === 'to_verify' ? item.verify_deadline :
                   item.status === 'to_review' ? item.review_deadline : null
  if (!deadline) return 0
  const deadlineDate = new Date(deadline)
  const now = new Date()
  const diff = deadlineDate.getTime() - now.getTime()
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}

function toggleSelectAll() {
  if (selectAll.value) {
    selectedIds.value = filteredItems.value.map((i: BillingChange) => i.id)
  } else {
    selectedIds.value = []
  }
}

async function loadData() {
  try {
    await billing.fetchExpirationStats()
  } catch (e: any) {
    error.value = e.data?.error || '加载数据失败'
  }
}

async function submitBatchExpiration() {
  try {
    const versionMap: Record<string, number> = {}
    for (const id of selectedIds.value) {
      const item = filteredItems.value.find((i: BillingChange) => i.id === id)
      if (item) versionMap[id] = item.version
    }
    const result = await billing.batchExpiration([...selectedIds.value], batchComments.value, versionMap)
    batchSuccessCount.value = result.success
    showBatchResult.value = true
    const conflicts = result.results?.filter((r: any) => r.error_code === 'VERSION_CONFLICT') || []
    if (conflicts.length > 0) {
      error.value = `${conflicts.length} 条单据版本冲突，已被他人修改，请刷新后重试`
    }
    showBatchExpireModal.value = false
    batchComments.value = ''
    selectedIds.value = []
    selectAll.value = false
  } catch (e: any) {
    error.value = e.data?.error || '批量处理失败'
  }
}

onMounted(() => {
  loadData()
})
</script>
