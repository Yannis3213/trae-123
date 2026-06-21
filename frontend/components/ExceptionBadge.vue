<template>
  <span
    v-if="reason"
    class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium"
    :class="exceptionClass"
  >
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import { EXCEPTION_MAP } from '~/types'

const props = defineProps<{ reason: string | null }>()

const label = computed(() => EXCEPTION_MAP[props.reason || ''] || props.reason || '')

const exceptionClass = computed(() => {
  switch (props.reason) {
    case 'missing_evidence': return 'bg-red-50 text-red-700 border border-red-200'
    case 'overdue': return 'bg-orange-50 text-orange-700 border border-orange-200'
    case 'returned_correction': return 'bg-yellow-50 text-yellow-700 border border-yellow-200'
    case 'status_conflict': return 'bg-purple-50 text-purple-700 border border-purple-200'
    default: return 'bg-gray-50 text-gray-700'
  }
})
</script>
