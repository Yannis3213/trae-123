<template>
  <div class="relative">
    <div
      v-for="(trail, index) in trails"
      :key="trail.id"
      class="flex gap-4 pb-6 last:pb-0"
    >
      <div class="flex flex-col items-center">
        <div
          class="w-3 h-3 rounded-full border-2 shrink-0 mt-1"
          :class="index === 0 ? 'bg-primary border-primary' : 'bg-white border-gray-300'"
        ></div>
        <div
          v-if="index < trails.length - 1"
          class="w-0.5 flex-1 bg-gray-200 mt-1"
        ></div>
      </div>
      <div class="flex-1 min-w-0 -mt-0.5">
        <div class="flex items-center gap-2">
          <span class="text-sm font-medium text-gray-900">{{ actionLabel(trail.action) }}</span>
        </div>
        <p class="text-xs text-gray-500 mt-0.5">
          {{ trail.operator }} · {{ trail.operator_role }} · {{ trail.created_at }}
        </p>
        <p v-if="trail.detail" class="text-xs text-gray-600 mt-1">{{ trail.detail }}</p>
      </div>
    </div>
    <div v-if="trails.length === 0" class="py-4 text-center text-gray-400 text-sm">
      暂无操作轨迹
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AuditTrail } from '~/types'

defineProps<{
  trails: AuditTrail[]
}>()

function actionLabel(action: string): string {
  const map: Record<string, string> = {
    created: '创建',
    submitted: '提交',
    returned: '退回',
    reviewed: '复核',
    confirmed: '确认办结',
    completed: '办结'
  }
  return map[action] || action
}
</script>
