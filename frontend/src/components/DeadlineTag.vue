<template>
  <div class="deadline-tag" :class="statusClass">
    <el-icon :size="14"><component :is="statusIcon" /></el-icon>
    <span class="date-text">{{ formatDate }}</span>
    <span class="days-badge" v-if="daysLeft !== null">{{ daysText }}</span>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import dayjs from 'dayjs'
import { Calendar, Warning, CircleClose, Timer } from '@element-plus/icons-vue'

const props = defineProps({
  deadline: {
    type: [String, Date],
    required: true
  }
})

const formatDate = computed(() => {
  if (!props.deadline) return '-'
  return dayjs(props.deadline).format('YYYY-MM-DD')
})

const daysLeft = computed(() => {
  if (!props.deadline) return null
  const now = dayjs().startOf('day')
  const dead = dayjs(props.deadline).startOf('day')
  return dead.diff(now, 'day')
})

const deadlineStatus = computed(() => {
  if (daysLeft.value === null) return 'normal'
  if (daysLeft.value < 0) return 'overdue'
  if (daysLeft.value <= 2) return 'warning'
  return 'normal'
})

const statusClass = computed(() => `deadline-${deadlineStatus.value}`)

const statusIcon = computed(() => {
  const iconMap = {
    normal: Calendar,
    warning: Timer,
    overdue: CircleClose
  }
  return iconMap[deadlineStatus.value]
})

const daysText = computed(() => {
  if (daysLeft.value === null) return ''
  if (daysLeft.value < 0) {
    return `逾期${Math.abs(daysLeft.value)}天`
  }
  if (daysLeft.value === 0) {
    return '今日截止'
  }
  if (daysLeft.value === 1) {
    return '明日截止'
  }
  return `剩${daysLeft.value}天`
})
</script>

<style scoped lang="scss">
.deadline-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 13px;
  border: 1px solid transparent;
  transition: all 0.2s;

  .date-text {
    font-family: 'SF Mono', 'Consolas', monospace;
    font-weight: 500;
  }

  .days-badge {
    padding: 1px 8px;
    border-radius: 10px;
    font-size: 11px;
    font-weight: 600;
  }

  &.deadline-normal {
    background: #f0f9eb;
    border-color: #c2e7b0;
    color: #67c23a;

    .days-badge {
      background: #67c23a;
      color: #fff;
    }
  }

  &.deadline-warning {
    background: #fdf6ec;
    border-color: #faecd8;
    color: #e6a23c;
    animation: pulse-warning 2s ease-in-out infinite;

    .days-badge {
      background: #e6a23c;
      color: #fff;
    }
  }

  &.deadline-overdue {
    background: #fef0f0;
    border-color: #fbc4c4;
    color: #f56c6c;

    .days-badge {
      background: #f56c6c;
      color: #fff;
    }
  }
}

@keyframes pulse-warning {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(230, 162, 60, 0.4);
  }
  50% {
    box-shadow: 0 0 0 6px rgba(230, 162, 60, 0);
  }
}
</style>
