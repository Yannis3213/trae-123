<template>
  <span class="evidence-chip" @click.stop="$emit('open', type, orderId)">
    <span class="chip-icon">{{ iconMap[type] }}</span>
    <span class="chip-label">{{ labelMap[type] }}</span>
    <span class="chip-count">{{ count }}</span>
  </span>
</template>

<script setup lang="ts">
const props = defineProps<{
  type: 'evidence' | 'materials' | 'inventory'
  count: number
  orderId: string
}>()

defineEmits<{
  open: [type: string, orderId: string]
}>()

const iconMap: Record<string, string> = {
  evidence: '🔧',
  materials: '📋',
  inventory: '📦'
}

const labelMap: Record<string, string> = {
  evidence: '备件更换',
  materials: '领料登记',
  inventory: '库存回写'
}
</script>
