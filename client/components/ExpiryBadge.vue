<template>
  <span
    class="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium"
    :style="badgeStyle"
  >
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import type { ExpiryStatus } from '~/types'
import { useExpiry } from '~/composables/useExpiry'

const props = defineProps<{
  status: ExpiryStatus
}>()

const { getExpiryLabel, getExpiryColor } = useExpiry()

const label = computed(() => getExpiryLabel(props.status))

const badgeStyle = computed(() => {
  const color = getExpiryColor(props.status)
  const bgMap: Record<ExpiryStatus, string> = {
    normal: '#D1FAE5',
    approaching: '#FED7AA',
    overdue: '#FEE2E2'
  }
  return {
    backgroundColor: bgMap[props.status] || '#F3F4F6',
    color
  }
})
</script>
