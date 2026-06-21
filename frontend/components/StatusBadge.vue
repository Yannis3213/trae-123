<template>
  <span
    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium"
    :class="statusClass"
  >
    <span class="w-1.5 h-1.5 rounded-full" :class="dotClass"></span>
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import { STATUS_MAP } from '~/types'

const props = defineProps<{ status: string }>()

const label = computed(() => STATUS_MAP[props.status] || props.status)

const statusClass = computed(() => {
  switch (props.status) {
    case 'pending': return 'bg-amber-50 text-amber-700'
    case 'approved': return 'bg-emerald-50 text-emerald-700'
    case 'synced': return 'bg-indigo-50 text-indigo-700'
    default: return 'bg-gray-50 text-gray-700'
  }
})

const dotClass = computed(() => {
  switch (props.status) {
    case 'pending': return 'bg-amber-400'
    case 'approved': return 'bg-emerald-400'
    case 'synced': return 'bg-indigo-400'
    default: return 'bg-gray-400'
  }
})
</script>
