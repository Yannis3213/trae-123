<template>
  <span :class="['overdue-tag', tagClass]">{{ label }}</span>
</template>

<script setup lang="ts">
import type { OverdueLevel } from '~/types'
import { OVERDUE_DISPLAY } from '~/types'

const props = defineProps<{
  level: OverdueLevel
}>()

const tagClass = computed(() => `overdue-${props.level}`)
const label = computed(() => OVERDUE_DISPLAY[props.level] || props.level)
</script>
