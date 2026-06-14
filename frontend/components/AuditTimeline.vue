<template>
  <div class="timeline">
    <div v-for="item in displayLogs" :key="item.id" class="timeline-item">
      <div :class="['timeline-dot', { fail: hasFailure(item) }]" />
      <div class="timeline-content">
        <div class="timeline-time">{{ item.created_at }}</div>
        <div class="timeline-action">
          {{ item.operator_name }}（{{ getRoleLabel(item.operator_role) }}）{{ getActionLabel(item) }}
        </div>
        <div v-if="item.opinion || item.detail" class="timeline-detail">
          {{ item.opinion || item.detail }}
        </div>
        <div v-if="getFromTo(item)" class="timeline-detail">
          {{ getFromTo(item) }}
        </div>
        <div v-if="isCorrectionAction(item)" class="timeline-correction">
          补正动作
        </div>
        <div v-if="hasFailure(item)" class="timeline-fail">
          失败原因：{{ getFailure(item) }}
        </div>
      </div>
    </div>
    <div v-if="displayLogs.length === 0" class="empty-state">暂无记录</div>
  </div>
</template>

<script setup lang="ts">
import type { ProcessingRecord, AuditLog } from '~/types'
import { STATUS_DISPLAY, ROLE_DISPLAY } from '~/types'

const props = defineProps<{
  logs: (ProcessingRecord | AuditLog)[]
}>()

type DisplayItem = (ProcessingRecord | AuditLog) & { id: number; created_at: string; operator_name: string; operator_role: string }

const displayLogs = computed(() => {
  return (props.logs || []).map(item => item as DisplayItem)
})

const isProcessingRecord = (item: DisplayItem): item is ProcessingRecord => {
  return 'from_status' in item && 'to_status' in item && 'opinion' in item
}

const isAuditLog = (item: DisplayItem): item is AuditLog => {
  return 'before_status' in item && 'after_status' in item && 'detail' in item
}

const getRoleLabel = (role: string) => {
  return (ROLE_DISPLAY as Record<string, string>)[role] || role
}

const getActionLabel = (item: DisplayItem) => {
  const actionMap: Record<string, string> = {
    submit: '提交',
    process: '审核办理',
    review: '复核归档',
    return: '退回'
  }
  return actionMap[item.action] || item.action
}

const getFromTo = (item: DisplayItem) => {
  if (isProcessingRecord(item)) {
    return `${STATUS_DISPLAY[item.from_status as keyof typeof STATUS_DISPLAY] || item.from_status} → ${STATUS_DISPLAY[item.to_status as keyof typeof STATUS_DISPLAY] || item.to_status}`
  }
  if (isAuditLog(item)) {
    return `${STATUS_DISPLAY[item.before_status as keyof typeof STATUS_DISPLAY] || item.before_status} → ${STATUS_DISPLAY[item.after_status as keyof typeof STATUS_DISPLAY] || item.after_status}`
  }
  return ''
}

const hasFailure = (item: DisplayItem) => {
  if (isAuditLog(item)) {
    return !!item.failure_reason
  }
  return false
}

const getFailure = (item: DisplayItem) => {
  if (isAuditLog(item)) {
    return item.failure_reason
  }
  return ''
}

const isCorrectionAction = (item: DisplayItem) => {
  if (isProcessingRecord(item)) {
    return item.from_status === 'returned' || item.action === 'submit' && item.from_status === 'returned'
  }
  if (isAuditLog(item)) {
    return item.before_status === 'returned' && item.after_status !== 'returned'
  }
  return false
}
</script>

<style scoped>
.timeline-correction {
  display: inline-block;
  background: var(--warning);
  color: #fff;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  margin-top: 4px;
}
</style>
