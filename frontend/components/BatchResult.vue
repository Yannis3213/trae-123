<template>
  <div>
    <div class="batch-result-list">
      <div v-for="item in result.results" :key="item.form_id" class="batch-result-item">
        <span :class="['batch-result-icon', item.success ? 'success' : 'fail']">
          {{ item.success ? '✓' : '✕' }}
        </span>
        <span>{{ item.form_no || `见证取样单 #${item.form_id}` }}</span>
        <span v-if="item.reason" class="batch-result-reason">{{ item.reason }}</span>
      </div>
    </div>
    <div class="batch-summary">
      <span>总计: {{ result.total }}</span>
      <span style="color: var(--success)">成功: {{ result.success_count }}</span>
      <span style="color: var(--danger)">失败: {{ result.fail_count }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { BatchResponse } from '~/types'

defineProps<{
  result: BatchResponse
}>()
</script>
