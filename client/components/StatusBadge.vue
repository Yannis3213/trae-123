<template>
  <span
    class="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium"
    :style="badgeStyle"
  >
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import type { DispatchStatus } from '~/types'

const props = defineProps<{
  status: DispatchStatus
}>()

const statusMap: Record<DispatchStatus, { label: string; bg: string; text: string }> = {
  pending_correction: { label: '待补正', bg: '#FEF3C7', text: '#D97706' },
  under_review: { label: '复核中', bg: '#DBEAFE', text: '#2563EB' },
  completed: { label: '办结', bg: '#D1FAE5', text: '#059669' }
}

const label = computed(() => statusMap[props.status]?.label || props.status)

const badgeStyle = computed(() => {
  const m = statusMap[props.status]
  return m ? { backgroundColor: m.bg, color: m.text } : {}
})
</script>
