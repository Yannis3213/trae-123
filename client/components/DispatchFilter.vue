<template>
  <div class="bg-white rounded-lg border border-gray-200 p-4 mb-4">
    <div class="grid grid-cols-6 gap-4 items-end">
      <div>
        <label class="block text-xs text-gray-500 mb-1">状态</label>
        <select
          v-model="store.filters.status"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option :value="undefined">全部</option>
          <option value="pending_correction">待补正</option>
          <option value="under_review">复核中</option>
          <option value="completed">办结</option>
        </select>
      </div>
      <div>
        <label class="block text-xs text-gray-500 mb-1">到期状态</label>
        <select
          v-model="store.filters.expiry_status"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option :value="undefined">全部</option>
          <option value="normal">正常</option>
          <option value="approaching">临期</option>
          <option value="overdue">逾期</option>
        </select>
      </div>
      <div>
        <label class="block text-xs text-gray-500 mb-1">导游姓名</label>
        <input
          v-model="store.filters.guide_name"
          type="text"
          placeholder="搜索导游姓名"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>
      <div>
        <label class="block text-xs text-gray-500 mb-1">团号</label>
        <input
          v-model="store.filters.group_no"
          type="text"
          placeholder="搜索团号"
          class="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>
      <div>
        <label class="block text-xs text-gray-500 mb-1">出发日期</label>
        <div class="flex gap-1">
          <input
            v-model="store.filters.date_from"
            type="date"
            class="w-1/2 border border-gray-300 rounded px-2 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <input
            v-model="store.filters.date_to"
            type="date"
            class="w-1/2 border border-gray-300 rounded px-2 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>
      <div class="flex gap-2">
        <button
          class="px-4 py-2 bg-primary text-white rounded text-sm hover:bg-primary-600 transition-colors"
          @click="handleSearch"
        >
          搜索
        </button>
        <button
          class="px-4 py-2 border border-gray-300 text-gray-700 rounded text-sm hover:bg-gray-50 transition-colors"
          @click="handleReset"
        >
          重置
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDispatchStore } from '~/stores/dispatch'

const store = useDispatchStore()

function handleSearch() {
  store.setPage(1)
  store.fetchList()
}

function handleReset() {
  store.resetFilters()
  store.fetchList()
}
</script>
