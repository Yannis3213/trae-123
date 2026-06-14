<template>
  <div>
    <div class="card mb-6">
      <div class="px-6 py-4 border-b border-gray-200">
        <h3 class="font-semibold">批量处理记录</h3>
        <p class="text-sm text-gray-500 mt-1">所有批量操作的历史记录和详细结果</p>
      </div>
      <div class="p-6">
        <div v-if="batchHistory.length === 0" class="text-center py-16 text-gray-500">
          <svg class="w-16 h-16 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <p>暂无批量处理记录</p>
          <p class="text-sm mt-2">进行批量核验、批量复核或批量推进逾期单据后，记录会显示在这里</p>
        </div>

        <div v-else class="space-y-4">
          <div
            v-for="(record, index) in batchHistory"
            :key="index"
            class="border border-gray-200 rounded-lg overflow-hidden"
          >
            <div
              class="px-6 py-4 flex items-center justify-between cursor-pointer"
              :class="record.success_count === record.total_count ? 'bg-green-50' : record.success_count === 0 ? 'bg-red-50' : 'bg-yellow-50'"
              @click="toggleExpand(index)"
            >
              <div class="flex items-center gap-4">
                <div
                  class="w-10 h-10 rounded-full flex items-center justify-center"
                  :class="record.success_count === record.total_count ? 'bg-green-100 text-green-600' : record.success_count === 0 ? 'bg-red-100 text-red-600' : 'bg-yellow-100 text-yellow-600'"
                >
                  <svg v-if="record.type === 'verify'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                  </svg>
                  <svg v-else-if="record.type === 'review'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <h4 class="font-medium">{{ record.type_name }}</h4>
                  <p class="text-sm text-gray-500">
                    {{ record.operator_name }} · {{ formatDateTime(record.created_at) }}
                  </p>
                </div>
              </div>
              <div class="flex items-center gap-6">
                <div class="text-right">
                  <div class="flex items-center gap-2">
                    <span class="text-green-600 font-medium">{{ record.success_count }} 成功</span>
                    <span class="text-gray-400">/</span>
                    <span class="text-red-600 font-medium">{{ record.total_count - record.success_count }} 失败</span>
                  </div>
                  <p class="text-xs text-gray-500">共 {{ record.total_count }} 条</p>
                </div>
                <svg
                  class="w-5 h-5 text-gray-400 transition-transform"
                  :class="{ 'rotate-180': expandedIndex === index }"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>

            <div v-show="expandedIndex === index" class="px-6 py-4 bg-white border-t border-gray-200">
              <div v-if="record.comments" class="mb-4 p-3 bg-gray-50 rounded-lg">
                <p class="text-sm text-gray-500">处理意见：</p>
                <p class="text-sm text-gray-700">{{ record.comments }}</p>
              </div>

              <div class="space-y-2">
                <div
                  v-for="result in record.results"
                  :key="result.id"
                  class="flex items-center justify-between p-3 rounded-lg"
                  :class="result.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'"
                >
                  <div class="flex items-center gap-3">
                    <div
                      class="w-8 h-8 rounded-full flex items-center justify-center"
                      :class="result.success ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'"
                    >
                      <svg v-if="result.success" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                      <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </div>
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="font-medium text-blue-600 cursor-pointer hover:underline" @click="navigateTo(`/billing/${result.id}`)">
                          {{ result.order_no }}
                        </span>
                        <span v-if="result.error_code" class="text-xs font-mono text-gray-500">
                          {{ result.error_code }}
                        </span>
                      </div>
                      <p class="text-sm" :class="result.success ? 'text-green-700' : 'text-red-700'">
                        {{ result.message }}
                      </p>
                    </div>
                  </div>
                  <button
                    v-if="!result.success"
                    @click="navigateTo(`/billing/${result.id}`)"
                    class="text-xs text-blue-600 hover:text-blue-800 underline"
                  >
                    去详情补正
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="currentBatchResults.length > 0" class="card">
      <div class="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h3 class="font-semibold">当前批量结果</h3>
          <p class="text-sm text-gray-500 mt-1">最近一次批量操作的详细结果</p>
        </div>
        <button @click="clearCurrentResults" class="btn btn-secondary text-sm">
          清空
        </button>
      </div>
      <div class="p-6">
        <div class="grid grid-cols-3 gap-4 mb-6">
          <div class="p-4 bg-green-50 rounded-lg text-center">
            <div class="text-2xl font-bold text-green-600">{{ currentSuccessCount }}</div>
            <div class="text-sm text-green-700">处理成功</div>
          </div>
          <div class="p-4 bg-red-50 rounded-lg text-center">
            <div class="text-2xl font-bold text-red-600">{{ currentBatchResults.length - currentSuccessCount }}</div>
            <div class="text-sm text-red-700">处理失败</div>
          </div>
          <div class="p-4 bg-gray-50 rounded-lg text-center">
            <div class="text-2xl font-bold text-gray-600">{{ currentBatchResults.length }}</div>
            <div class="text-sm text-gray-700">总计</div>
          </div>
        </div>

        <div class="space-y-3">
          <div
            v-for="result in currentBatchResults"
            :key="result.id"
            class="p-4 rounded-lg border"
            :class="result.success ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'"
          >
            <div class="flex items-start justify-between">
              <div class="flex items-center gap-3">
                <div
                  class="w-10 h-10 rounded-full flex items-center justify-center"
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
                      @click="navigateTo(`/billing/${result.id}`)"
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
    </div>
  </div>
</template>

<script setup lang="ts">
import type { BatchResultDetail } from '~/types'

const billing = useBillingStore()

const currentBatchResults = computed(() => billing.batchResults)
const currentSuccessCount = computed(() => currentBatchResults.value.filter(r => r.success).length)

const expandedIndex = ref<number | null>(null)

const batchHistory = ref<Array<{
  type: string
  type_name: string
  operator_name: string
  created_at: string
  total_count: number
  success_count: number
  comments: string
  results: BatchResultDetail[]
}>>([])

function formatDateTime(dateStr: string): string {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function toggleExpand(index: number) {
  expandedIndex.value = expandedIndex.value === index ? null : index
}

function clearCurrentResults() {
  billing.batchResults = []
}

onMounted(() => {
  if (currentBatchResults.value.length > 0) {
    const now = new Date().toISOString()
    const successCount = currentBatchResults.value.filter(r => r.success).length
    batchHistory.value.unshift({
      type: 'verify',
      type_name: '批量处理',
      operator_name: '当前用户',
      created_at: now,
      total_count: currentBatchResults.value.length,
      success_count: successCount,
      comments: '',
      results: [...currentBatchResults.value]
    })
  }
})
</script>
