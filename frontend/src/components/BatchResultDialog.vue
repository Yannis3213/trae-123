<template>
  <el-dialog
    v-model="visible"
    title="批量处理结果"
    width="720px"
    :close-on-click-modal="false"
  >
    <div class="result-summary mb-4">
      <el-statistic type="success" :value="successCount" label="成功" style="margin-right: 40px">
        <template #prefix><el-icon><CircleCheckFilled /></el-icon></template>
      </el-statistic>
      <el-statistic type="danger" :value="failCount" label="失败" style="margin-right: 40px">
        <template #prefix><el-icon><CircleCloseFilled /></el-icon></template>
      </el-statistic>
      <el-statistic type="info" :value="results.length" label="总计">
        <template #prefix><el-icon><List /></el-icon></template>
      </el-statistic>
    </div>
    
    <el-table :data="results" max-height="400" stripe border size="small">
      <el-table-column label="序号" type="index" width="70" align="center" />
      <el-table-column label="领取单号" prop="receiptNo" width="180" />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag v-if="row.success" type="success" effect="light">
            <el-icon><CircleCheckFilled /></el-icon>
            成功
          </el-tag>
          <el-tag v-else type="danger" effect="light">
            <el-icon><CircleCloseFilled /></el-icon>
            失败
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="说明" min-width="300">
        <template #default="{ row }">
          <span v-if="row.success" style="color: var(--success-color)">操作成功</span>
          <span v-else style="color: var(--danger-color)">{{ row.reason }}</span>
        </template>
      </el-table-column>
    </el-table>
    
    <template #footer>
      <el-button @click="handleExport">
        <el-icon><Download /></el-icon>
        导出结果
      </el-button>
      <el-button type="primary" @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { BatchOperationResult } from '@/api/receipt'

const props = defineProps<{
  modelValue: boolean
  results: BatchOperationResult[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', val: boolean): void
}>()

const visible = ref(props.modelValue)

watch(() => props.modelValue, (val) => {
  visible.value = val
})

watch(visible, (val) => {
  emit('update:modelValue', val)
})

const successCount = computed(() => props.results.filter(r => r.success).length)
const failCount = computed(() => props.results.filter(r => !r.success).length)

function handleExport() {
  const headers = ['序号', '领取单号', '状态', '说明']
  const rows = props.results.map((r, i) => [
    i + 1,
    r.receiptNo,
    r.success ? '成功' : '失败',
    r.success ? '操作成功' : (r.reason || '')
  ])
  const csv = [headers, ...rows].map(row => row.join(',')).join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `批量处理结果_${Date.now()}.csv`
  link.click()
}
</script>

<style lang="scss" scoped>
.result-summary {
  display: flex;
  padding: 16px;
  background: var(--bg-color);
  border-radius: 6px;
  margin-bottom: 16px;
}
</style>
