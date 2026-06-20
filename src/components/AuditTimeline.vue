<template>
  <el-timeline>
    <el-timeline-item
      v-for="item in trails"
      :key="item.id"
      :timestamp="item.created_at"
      :type="timelineType(item.action)"
      placement="top"
    >
      <div class="bg-white rounded-lg p-4 shadow-sm border border-gray-100">
        <div class="flex items-center gap-2 mb-1">
          <el-tag :type="timelineType(item.action)" size="small" effect="dark">
            {{ actionLabel(item.action) }}
          </el-tag>
          <span class="text-sm text-gray-500">{{ item.operator }}</span>
          <span class="text-xs text-gray-400">({{ item.operator_role }})</span>
        </div>
        <div class="text-sm text-gray-600">
          {{ item.form_no }}：
          <span v-if="item.from_status" class="text-gray-400">{{ item.from_status }}</span>
          <span v-if="item.from_status && item.to_status" class="mx-1">→</span>
          <span v-if="item.to_status">{{ item.to_status }}</span>
        </div>
        <div v-if="item.exception_reason" class="mt-2 text-xs text-red-500 bg-red-50 rounded px-2 py-1">
          异常原因：{{ item.exception_reason }}
        </div>
      </div>
    </el-timeline-item>
  </el-timeline>
  <el-empty v-if="!trails.length" description="暂无审计记录" />
</template>

<script setup lang="ts">
import type { AuditTrail, AuditAction } from '@/types'
import { ACTION_LABELS } from '@/types'

defineProps<{
  trails: AuditTrail[]
}>()

function actionLabel(action: AuditAction) {
  return ACTION_LABELS[action] || action
}

function timelineType(action: AuditAction) {
  const map: Record<AuditAction, string> = {
    create: '',
    rectify: 'warning',
    process: 'primary',
    review: 'success',
    reject: 'danger',
    batch_import: 'warning',
    batch_advance: 'primary',
  }
  return map[action] || 'info'
}
</script>
