<template>
  <div class="batch-action-bar" v-if="visible">
    <div class="bar-left">
      <el-checkbox
        v-model="allSelected"
        :indeterminate="isIndeterminate"
        @change="handleCheckAllChange"
      >
        <span class="select-tip">
          已选择 <span class="select-count">{{ count }}</span> 项
        </span>
      </el-checkbox>
      <el-divider direction="vertical" />
      <el-button link type="primary" @click="handleClearSelection">取消选择</el-button>
    </div>

    <div class="bar-right">
      <slot name="left-actions" />

      <el-dropdown trigger="click" @command="handleStatusChange" v-if="showStatusChange">
        <el-button type="primary" plain :icon="EditPen">
          批量修改状态
          <el-icon class="el-icon--right"><ArrowDown /></el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="pending">待处理</el-dropdown-item>
            <el-dropdown-item command="processing">处理中</el-dropdown-item>
            <el-dropdown-item command="verified">已核验</el-dropdown-item>
            <el-dropdown-item command="archived">已归档</el-dropdown-item>
            <el-dropdown-item command="rejected" divided>已驳回</el-dropdown-item>
            <el-dropdown-item command="cancelled">已取消</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>

      <el-button
        v-if="showExport"
        :icon="Download"
        type="success"
        plain
        @click="handleExport"
      >
        导出选中
      </el-button>

      <el-button
        v-if="showPrint"
        :icon="Printer"
        plain
        @click="handlePrint"
      >
        打印
      </el-button>

      <slot name="custom-actions" />

      <el-button
        v-if="showDelete"
        type="danger"
        :icon="Delete"
        @click="handleBatchDelete"
      >
        批量删除
      </el-button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  EditPen,
  ArrowDown,
  Download,
  Printer,
  Delete
} from '@element-plus/icons-vue'

const props = defineProps({
  visible: {
    type: Boolean,
    default: true
  },
  count: {
    type: Number,
    default: 0
  },
  total: {
    type: Number,
    default: 0
  },
  allSelected: {
    type: Boolean,
    default: false
  },
  isIndeterminate: {
    type: Boolean,
    default: false
  },
  showStatusChange: {
    type: Boolean,
    default: true
  },
  showExport: {
    type: Boolean,
    default: true
  },
  showPrint: {
    type: Boolean,
    default: true
  },
  showDelete: {
    type: Boolean,
    default: true
  }
})

const emit = defineEmits([
  'check-all',
  'clear-selection',
  'status-change',
  'export',
  'print',
  'batch-delete'
])

const hasSelection = computed(() => props.count > 0)

const handleCheckAllChange = (val) => {
  emit('check-all', val)
}

const handleClearSelection = () => {
  emit('clear-selection')
}

const handleStatusChange = (status) => {
  if (!hasSelection.value) {
    ElMessage.warning('请先选择数据')
    return
  }
  emit('status-change', status)
}

const handleExport = () => {
  if (!hasSelection.value) {
    ElMessage.warning('请先选择数据')
    return
  }
  emit('export')
  ElMessage.success(`已导出 ${props.count} 条数据`)
}

const handlePrint = () => {
  if (!hasSelection.value) {
    ElMessage.warning('请先选择数据')
    return
  }
  emit('print')
  window.print()
}

const handleBatchDelete = () => {
  if (!hasSelection.value) {
    ElMessage.warning('请先选择数据')
    return
  }
  ElMessageBox.confirm(
    `确定删除选中的 ${props.count} 条数据？此操作不可恢复。`,
    '删除确认',
    {
      type: 'danger',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    }
  ).then(() => {
    emit('batch-delete')
    ElMessage.success('删除成功')
  }).catch(() => {})
}
</script>

<style scoped lang="scss">
.batch-action-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  background: linear-gradient(135deg, #ecf5ff 0%, #e6f7ff 100%);
  border: 1px solid #b3d8ff;
  border-radius: 8px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(64, 158, 255, 0.1);

  .bar-left {
    display: flex;
    align-items: center;
    gap: 12px;

    :deep(.el-checkbox__label) {
      font-size: 14px;
    }

    .select-tip {
      color: #606266;

      .select-count {
        color: #409eff;
        font-weight: 600;
        font-size: 16px;
        margin: 0 2px;
      }
    }
  }

  .bar-right {
    display: flex;
    align-items: center;
    gap: 10px;
  }
}
</style>
