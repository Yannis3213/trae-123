<template>
  <div class="tabs">
    <div
      v-for="tab in tabs"
      :key="tab.key"
      :class="['tab-item', { active: modelValue === tab.key }]"
      @click="$emit('update:modelValue', tab.key)"
    >
      {{ tab.label }}
      <span class="tab-count">{{ tab.count }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  modelValue: string
  counts: { draft: number; pending: number; archived: number }
}>()

defineEmits<{
  'update:modelValue': [value: string]
}>()

const tabs = computed(() => [
  { key: 'draft', label: '草稿', count: props.counts.draft },
  { key: 'pending', label: '待复核', count: props.counts.pending },
  { key: 'archived', label: '已归档', count: props.counts.archived }
])
</script>
