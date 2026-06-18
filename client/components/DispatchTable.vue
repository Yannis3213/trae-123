<template>
  <div class="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr class="bg-primary text-white">
            <th class="px-4 py-3 text-left w-10">
              <input
                type="checkbox"
                :checked="store.isAllSelected"
                @change="store.toggleSelectAll()"
                class="rounded"
              />
            </th>
            <th class="px-4 py-3 text-left">团号</th>
            <th class="px-4 py-3 text-left">导游姓名</th>
            <th class="px-4 py-3 text-left">路线</th>
            <th class="px-4 py-3 text-left">出发日期</th>
            <th class="px-4 py-3 text-left">状态</th>
            <th class="px-4 py-3 text-left">到期</th>
            <th class="px-4 py-3 text-left">责任人</th>
            <th class="px-4 py-3 text-left">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(item, index) in store.list"
            :key="item.id"
            class="border-b border-gray-100 hover:bg-gray-50 transition-colors"
            :class="{ 'bg-gray-50': index % 2 === 1 }"
          >
            <td class="px-4 py-3">
              <input
                type="checkbox"
                :checked="store.selectedIds.includes(item.id)"
                @change="store.toggleSelect(item.id)"
                class="rounded"
              />
            </td>
            <td class="px-4 py-3 font-medium text-primary">{{ item.group_no }}</td>
            <td class="px-4 py-3">{{ item.guide_name }}</td>
            <td class="px-4 py-3">{{ item.route_name }}</td>
            <td class="px-4 py-3">{{ item.departure_date }}</td>
            <td class="px-4 py-3">
              <StatusBadge :status="item.status" />
            </td>
            <td class="px-4 py-3">
              <ExpiryBadge :status="item.expiry_status" />
            </td>
            <td class="px-4 py-3">
              <div class="flex items-center gap-2">
                <span class="text-sm">{{ item.created_by_name || '-' }}</span>
                <span v-if="item.expiry_status === 'overdue'" class="text-xs text-expiry-overdue bg-red-50 px-2 py-0.5 rounded">逾期</span>
              </div>
            </td>
            <td class="px-4 py-3">
              <div class="flex gap-2">
                <NuxtLink
                  :to="`/dispatch/${item.id}`"
                  class="text-primary hover:underline text-sm"
                >
                  详情
                </NuxtLink>
                <NuxtLink
                  v-if="item.status === 'pending_correction'"
                  :to="`/dispatch/${item.id}/edit`"
                  class="px-2 py-0.5 bg-accent/10 text-accent rounded text-xs font-medium hover:bg-accent/20"
                >
                  补正
                </NuxtLink>
              </div>
            </td>
          </tr>
          <tr v-if="store.list.length === 0 && !store.loading">
            <td colspan="9" class="px-4 py-12 text-center text-gray-400">
              暂无数据
            </td>
          </tr>
          <tr v-if="store.loading">
            <td colspan="9" class="px-4 py-12 text-center text-gray-400">
              加载中...
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div
      v-if="store.total > 0"
      class="flex items-center justify-between px-4 py-3 border-t border-gray-200"
    >
      <div class="flex items-center gap-2">
        <button
          class="px-3 py-1.5 bg-primary text-white rounded text-xs hover:bg-primary-600 disabled:opacity-50 transition-colors"
          :disabled="store.selectedIds.length === 0 || store.batchLoading"
          @click="store.batchSubmit()"
        >
          批量提交
        </button>
        <button
          class="px-3 py-1.5 border border-gray-300 text-gray-700 rounded text-xs hover:bg-gray-50 disabled:opacity-50 transition-colors"
          :disabled="store.selectedIds.length === 0 || store.batchLoading"
          @click="store.batchReturn()"
        >
          批量退回
        </button>
        <span v-if="store.hasSelected" class="text-xs text-gray-500">
          已选 {{ store.selectedIds.length }} 项
        </span>
      </div>
      <div class="flex items-center gap-2 text-sm text-gray-500">
        <button
          class="px-2 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
          :disabled="store.currentPage <= 1"
          @click="store.setPage(store.currentPage - 1); store.fetchList()"
        >
          上一页
        </button>
        <span>{{ store.currentPage }} / {{ totalPages }}</span>
        <button
          class="px-2 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
          :disabled="store.currentPage >= totalPages"
          @click="store.setPage(store.currentPage + 1); store.fetchList()"
        >
          下一页
        </button>
        <span class="text-xs">共 {{ store.total }} 条</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDispatchStore } from '~/stores/dispatch'
import StatusBadge from '~/components/StatusBadge.vue'
import ExpiryBadge from '~/components/ExpiryBadge.vue'

const store = useDispatchStore()

const totalPages = computed(() => Math.ceil(store.total / store.pageSize))
</script>
