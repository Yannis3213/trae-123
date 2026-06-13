<template>
  <span class="priority-tag" :class="`priority-${priority}`">
    <el-icon :size="12" class="dot-icon"><component :is="priorityIcon" /></el-icon>
    <span class="priority-label">{{ priorityLabel }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { Flag, WarningFilled } from '@element-plus/icons-vue'
import { PRIORITY, PRIORITY_LABELS } from '@/stores/application'

const props = defineProps({
  priority: {
    type: String,
    required: true
  }
})

const priorityLabel = computed(() => PRIORITY_LABELS[props.priority] || '未知')

const priorityIcon = computed(() => {
  return props.priority === PRIORITY.HIGH ? WarningFilled : Flag
})
</script>

<style scoped lang="scss">
.priority-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.6;
  border: 1px solid transparent;

  .dot-icon {
    display: inline-flex;
  }

  &.priority-high {
    background: linear-gradient(135deg, #ff6b6b 0%, #ee5a5a 100%);
    color: #fff;
    box-shadow: 0 2px 6px rgba(238, 90, 90, 0.3);

    .priority-label::before {
      content: '';
    }
  }

  &.priority-medium {
    background: linear-gradient(135deg, #ffd43b 0%, #fab005 100%);
    color: #8b5a00;
    box-shadow: 0 2px 6px rgba(250, 176, 5, 0.3);
  }

  &.priority-low {
    background: linear-gradient(135deg, #69db7c 0%, #51cf66 100%);
    color: #1b5e20;
    box-shadow: 0 2px 6px rgba(81, 207, 102, 0.3);
  }
}
</style>
