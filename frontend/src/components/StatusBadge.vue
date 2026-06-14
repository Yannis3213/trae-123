<template>
  <el-tag
    :type="tagType"
    :effect="effect"
    :size="size"
    round
    class="status-badge"
    :class="`status-${status}`"
  >
    <el-icon v-if="showIcon" class="badge-icon"><component :is="statusIcon" /></el-icon>
    <span>{{ statusLabel }}</span>
  </el-tag>
</template>

<script setup>
import { computed } from 'vue'
import {
  Edit,
  Clock,
  Loading,
  CircleCheck,
  Collection,
  CircleClose,
  Remove
} from '@element-plus/icons-vue'
import { APPLICATION_STATUS, STATUS_LABELS } from '@/stores/application'

const props = defineProps({
  status: {
    type: String,
    required: true
  },
  size: {
    type: String,
    default: 'default'
  },
  effect: {
    type: String,
    default: 'light'
  },
  showIcon: {
    type: Boolean,
    default: true
  }
})

const statusLabel = computed(() => STATUS_LABELS[props.status] || '未知状态')

const iconMap = {
  [APPLICATION_STATUS.PENDING_SUBMIT]: Edit,
  [APPLICATION_STATUS.PENDING_ACCEPT]: Clock,
  [APPLICATION_STATUS.ACCEPTED]: Loading,
  [APPLICATION_STATUS.VERIFIED]: CircleCheck,
  [APPLICATION_STATUS.ARCHIVED]: Collection,
  [APPLICATION_STATUS.RETURNED]: Remove,
  [APPLICATION_STATUS.REJECTED]: CircleClose
}

const statusIcon = computed(() => iconMap[props.status] || Edit)

const tagType = computed(() => {
  const typeMap = {
    [APPLICATION_STATUS.PENDING_SUBMIT]: 'info',
    [APPLICATION_STATUS.PENDING_ACCEPT]: 'warning',
    [APPLICATION_STATUS.ACCEPTED]: 'primary',
    [APPLICATION_STATUS.VERIFIED]: 'success',
    [APPLICATION_STATUS.ARCHIVED]: 'success',
    [APPLICATION_STATUS.RETURNED]: 'warning',
    [APPLICATION_STATUS.REJECTED]: 'danger'
  }
  return typeMap[props.status] || 'info'
})
</script>

<style scoped lang="scss">
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 500;

  .badge-icon {
    font-size: 12px;
  }

  &.status-pending_submit {
    --el-tag-bg-color: #f4f4f5;
    --el-tag-text-color: #909399;
    --el-tag-border-color: #d3d4d6;
  }

  &.status-pending_accept {
    --el-tag-bg-color: #fdf6ec;
    --el-tag-text-color: #e6a23c;
    --el-tag-border-color: #faecd8;
  }

  &.status-accepted {
    --el-tag-bg-color: #ecf5ff;
    --el-tag-text-color: #409eff;
    --el-tag-border-color: #b3d8ff;
  }

  &.status-verified {
    --el-tag-bg-color: #f0f9eb;
    --el-tag-text-color: #67c23a;
    --el-tag-border-color: #c2e7b0;
  }

  &.status-archived {
    --el-tag-bg-color: #e1f3d8;
    --el-tag-text-color: #529b2e;
    --el-tag-border-color: #b3e19d;
  }

  &.status-returned {
    --el-tag-bg-color: #fff7e6;
    --el-tag-text-color: #d46b08;
    --el-tag-border-color: #ffd591;
  }

  &.status-rejected {
    --el-tag-bg-color: #fef0f0;
    --el-tag-text-color: #f56c6c;
    --el-tag-border-color: #fbc4c4;
  }
}
</style>
