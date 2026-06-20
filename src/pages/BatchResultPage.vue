<template>
  <div class="p-6">
    <div v-if="batchData" class="space-y-6">
      <div class="bg-white rounded-lg shadow-sm p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-bold text-primary">批量导入结果</h2>
          <el-button @click="$router.back()">返回</el-button>
        </div>

        <el-descriptions :column="3" border>
          <el-descriptions-item label="批次号">{{ batchData.batch_no }}</el-descriptions-item>
          <el-descriptions-item label="总数">{{ batchData.total }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="batchData.status === 'completed' ? 'success' : 'warning'" size="small">
              {{ batchData.status === 'completed' ? '已完成' : '导入中' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="成功数">
            <span class="text-green-600 font-bold">{{ batchData.success_count }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="失败数">
            <span class="text-red-500 font-bold">{{ batchData.fail_count }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="导入时间">{{ batchData.created_at }}</el-descriptions-item>
        </el-descriptions>

        <div class="mt-4 flex gap-3 items-center">
          <el-select v-model="advanceTarget" placeholder="选择推进目标" style="width: 200px">
            <el-option label="推进到待补正" value="pending_rectify" />
            <el-option label="推进到待办理" value="pending_process" />
            <el-option label="推进到待复核" value="pending_review" />
            <el-option label="推进到已归档" value="archived" />
          </el-select>
          <el-button type="primary" :loading="advancing" :disabled="!advanceTarget" @click="handleAdvance">
            批量推进
          </el-button>
        </div>
      </div>

      <div v-if="advanceResult" class="bg-white rounded-lg shadow-sm p-6">
        <h3 class="text-base font-bold text-primary mb-4">推进结果</h3>
        <div class="grid grid-cols-2 gap-4 mb-4">
          <div class="bg-green-50 rounded-lg p-4 text-center">
            <div class="text-2xl font-bold text-green-600">{{ advanceResult.advanced_count }}</div>
            <div class="text-sm text-gray-500 mt-1">推进成功</div>
          </div>
          <div class="bg-red-50 rounded-lg p-4 text-center">
            <div class="text-2xl font-bold text-red-500">{{ advanceResult.fail_count }}</div>
            <div class="text-sm text-gray-500 mt-1">推进失败</div>
          </div>
        </div>
        <div v-if="advanceResult.results && advanceResult.results.length">
          <el-table :data="advanceResult.results" stripe border size="small">
            <el-table-column prop="form_no" label="编号" width="160" />
            <el-table-column prop="result" label="结果" width="80" align="center">
              <template #default="{ row }">
                <el-tag :type="row.result === 'success' ? 'success' : 'danger'" size="small">
                  {{ row.result === 'success' ? '成功' : '失败' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="fail_reason" label="失败原因" width="120" align="center">
              <template #default="{ row }">
                <span v-if="row.fail_reason">{{ FAIL_REASON_LABELS[row.fail_reason as keyof typeof FAIL_REASON_LABELS] || row.fail_reason }}</span>
                <span v-else class="text-gray-300">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="fail_detail" label="失败详情" min-width="200" show-overflow-tooltip />
          </el-table>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm p-6">
        <h3 class="text-base font-bold text-primary mb-4">导入明细</h3>
        <el-table :data="batchData.items" stripe border>
          <el-table-column prop="form_no" label="编号" width="160" />
          <el-table-column prop="title" label="标题" min-width="200" show-overflow-tooltip />
          <el-table-column prop="result" label="结果" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="row.result === 'success' ? 'success' : 'danger'" size="small">
                {{ row.result === 'success' ? '成功' : '失败' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="fail_reason" label="失败原因" width="120" align="center">
            <template #default="{ row }">
              <span v-if="row.fail_reason">{{ FAIL_REASON_LABELS[row.fail_reason as keyof typeof FAIL_REASON_LABELS] }}</span>
              <span v-else class="text-gray-300">-</span>
            </template>
          </el-table-column>
          <el-table-column prop="fail_detail" label="失败详情" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">
              <span v-if="row.fail_detail" class="text-red-500">{{ row.fail_detail }}</span>
              <span v-else class="text-gray-300">-</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <div v-else class="flex items-center justify-center py-20">
      <el-spin size="large" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getBatchImportDetail, batchAdvance } from '@/api/batch'
import type { BatchImport, BatchImportItem } from '@/types'
import { FAIL_REASON_LABELS } from '@/types'

const route = useRoute()
const batchData = ref<(BatchImport & { items: BatchImportItem[] }) | null>(null)
const advancing = ref(false)
const advanceTarget = ref('')
const advanceResult = ref<any>(null)

async function fetchDetail() {
  const batchId = Number(route.params.batchId)
  try {
    const { data } = await getBatchImportDetail(batchId)
    batchData.value = data
  } catch {
    ElMessage.error('获取批次详情失败')
  }
}

async function handleAdvance() {
  if (!advanceTarget.value) return
  const batchId = Number(route.params.batchId)
  advancing.value = true
  try {
    const { data } = await batchAdvance(batchId, advanceTarget.value)
    advanceResult.value = data
    ElMessage.success('批量推进完成')
    await fetchDetail()
  } catch {
    ElMessage.error('批量推进失败')
  } finally {
    advancing.value = false
  }
}

onMounted(() => {
  fetchDetail()
})
</script>
