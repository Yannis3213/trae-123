<template>
  <el-tag :type="tagType" :effect="effect" :size="size" :round="round">
    {{ label }}
  </el-tag>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { FormStatus } from '@/types'
import { STATUS_LABELS } from '@/types'

const props = withDefaults(defineProps<{
  status: FormStatus
  size?: 'large' | 'default' | 'small'
  effect?: 'dark' | 'light' | 'plain'
  round?: boolean
}>(), {
  size: 'default',
  effect: 'light',
  round: false,
})

const label = computed(() => STATUS_LABELS[props.status])

const tagType = computed(() => {
  const map: Record<FormStatus, string> = {
    draft: 'info',
    pending_rectify: 'warning',
    rectifying: '',
    pending_process: 'warning',
    processing: '',
    pending_review: 'warning',
    reviewing: '',
    archived: 'success',
    rejected: 'danger',
  }
  return map[props.status] || 'info'
})
</script>
