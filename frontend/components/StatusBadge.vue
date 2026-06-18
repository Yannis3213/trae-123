<template>
  <span :class="badgeClass">{{ status }}</span>
</template>

<script setup lang="ts">
const props = defineProps<{
  status: string
}>()

const badgeClass = computed(() => {
  const map: Record<string, string> = {
    '草稿': 'badge badge-draft',
    '待复核': 'badge badge-pending',
    '已归档': 'badge badge-archived'
  }
  return map[props.status] || 'badge'
})
</script>
