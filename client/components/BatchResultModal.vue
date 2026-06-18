<template>
  <div
    v-if="store.showBatchModal"
    class="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
    @click.self="store.showBatchModal = false"
  >
    <div class="bg-white rounded-lg w-[520px] max-h-[80vh] overflow-hidden">
      <div class="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <h3 class="text-base font-bold text-gray-900">批量操作结果</h3>
        <button
          class="text-gray-400 hover:text-gray-600"
          @click="store.showBatchModal = false"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="px-6 py-4 max-h-[60vh] overflow-y-auto">
        <div
          v-for="item in store.batchResults"
          :key="item.id"
          class="flex items-start gap-3 py-3 border-b border-gray-100 last:border-0"
        >
          <svg
            v-if="item.success"
            class="w-5 h-5 text-status-completed mt-0.5 shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
          <svg
            v-else
            class="w-5 h-5 text-expiry-overdue mt-0.5 shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium text-gray-900">ID: {{ item.id }}</p>
            <p
              class="text-xs mt-0.5"
              :class="item.success ? 'text-status-completed' : 'text-expiry-overdue'"
            >
              {{ item.success ? '操作成功' : item.reason }}
            </p>
          </div>
        </div>
        <div v-if="store.batchResults.length === 0" class="py-8 text-center text-gray-400 text-sm">
          暂无结果
        </div>
      </div>
      <div class="px-6 py-4 border-t border-gray-200 flex justify-end">
        <button
          class="px-4 py-2 bg-primary text-white rounded text-sm hover:bg-primary-600 transition-colors"
          @click="store.showBatchModal = false"
        >
          关闭
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDispatchStore } from '~/stores/dispatch'

const store = useDispatchStore()
</script>
