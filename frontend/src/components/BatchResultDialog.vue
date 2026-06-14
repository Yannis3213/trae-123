<template>
  <el-dialog
    :model-value="modelValue"
    :title="operationTitle"
    width="560px"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="result-summary">
      <div class="summary-item success">
        <el-icon :size="20"><CircleCheck /></el-icon>
        <span>成功：<strong>{{ successCount }}</strong> 条</span>
      </div>
      <div class="summary-item fail">
        <el-icon :size="20"><CircleClose /></el-icon>
        <span>失败：<strong>{{ failCount }}</strong> 条</span>
      </div>
    </div>

    <el-table :data="results" size="small" border stripe style="width: 100%; max-height: 400px">
      <el-table-column label="单据ID" width="100" align="center">
        <template #default="{ row }">
          {{ row.order_id || row.id }}
        </template>
      </el-table-column>
      <el-table-column label="状态" width="80" align="center">
        <template #default="{ row }">
          <el-tag :type="row.success ? 'success' : 'danger'" effect="dark" size="small">
            {{ row.success ? '成功' : '失败' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="message" label="说明" />
    </el-table>

    <template #footer>
      <el-button type="primary" @click="$emit('update:modelValue', false)">
        确定
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  results: {
    type: Array,
    default: () => []
  },
  operationTitle: {
    type: String,
    default: '批量操作结果'
  }
})

defineEmits(['update:modelValue'])

const successCount = computed(() => props.results.filter((r) => r.success).length)
const failCount = computed(() => props.results.filter((r) => !r.success).length)
</script>

<style scoped>
.result-summary {
  display: flex;
  gap: 24px;
  margin-bottom: 20px;
  padding: 16px;
  background-color: #f5f7fa;
  border-radius: 6px;
}

.summary-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: #606266;
}

.summary-item.success {
  color: #67c23a;
}

.summary-item.fail {
  color: #f56c6c;
}

.summary-item strong {
  font-size: 18px;
  margin: 0 4px;
}
</style>
