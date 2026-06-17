<template>
  <div class="page-container">
    <div class="page-header">
      <div>
        <h2 class="page-title">批量导入结果</h2>
        <p style="margin-top: 6px; color: #909399; font-size: 13px">查询付款申请单批量导入的批次结果、失败原因和审计记录</p>
      </div>
      <el-button type="primary" :icon="Upload" @click="handleMockImport">模拟导入新批次</el-button>
    </div>

    <el-row :gutter="16" style="margin-bottom: 16px">
      <el-col :span="6">
        <div class="stat-card" style="border-top: 3px solid #909399">
          <div class="stat-label">总批次数</div>
          <div class="stat-value" style="color: #909399">{{ total }}</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="border-top: 3px solid #67c23a">
          <div class="stat-label">全部成功</div>
          <div class="stat-value" style="color: #67c23a">{{ successCount }}</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="border-top: 3px solid #e6a23c">
          <div class="stat-label">部分成功</div>
          <div class="stat-value" style="color: #e6a23c">{{ partialCount }}</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" style="border-top: 3px solid #f56c6c">
          <div class="stat-label">失败条数总计</div>
          <div class="stat-value" style="color: #f56c6c">{{ totalFailed }}</div>
        </div>
      </el-col>
    </el-row>

    <div class="card-section">
      <div class="section-title">导入批次列表</div>
      <el-table :data="list" v-loading="loading" stripe>
        <el-table-column prop="batch_no" label="批次号" width="200" fixed>
          <template #default="{ row }">
            <el-link type="primary" @click="$router.push(`/imports/${row.id}`)">{{ row.batch_no }}</el-link>
          </template>
        </el-table-column>
        <el-table-column prop="file_name" label="导入文件名" min-width="260" show-overflow-tooltip />
        <el-table-column label="导入统计" width="260">
          <template #default="{ row }">
            <div style="display: flex; gap: 12px; align-items: center">
              <span>共 <strong>{{ row.total_count }}</strong> 条</span>
              <el-tag type="success" size="small">成功 {{ row.success_count }}</el-tag>
              <el-tag type="danger" size="small">失败 {{ row.failed_count }}</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="结果" width="110">
          <template #default="{ row }">
            <el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="imported_by_name" label="操作人" width="100" />
        <el-table-column prop="imported_at" label="导入时间" width="170">
          <template #default="{ row }">{{ formatDate(row.imported_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="$router.push(`/imports/${row.id}`)">查看明细</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top: 16px; display: flex; justify-content: flex-end">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="size"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="loadList"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Upload } from '@element-plus/icons-vue'
import { getImportBatches, mockBatchImport } from '@/api'
import { ImportResultStatusLabel, ImportResultStatusType } from '@/types'

const router = useRouter()
const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const size = ref(10)

const statusLabel = (s) => ImportResultStatusLabel[s] || s
const statusType = (s) => ImportResultStatusType[s] || 'info'
const formatDate = (d) => d ? String(d).replace('T', ' ').substring(0, 16) : '-'

const successCount = computed(() => list.value.filter(l => l.status === 'success').length)
const partialCount = computed(() => list.value.filter(l => l.status === 'partial').length)
const totalFailed = computed(() => list.value.reduce((acc, l) => acc + l.failed_count, 0))

const loadList = async () => {
  loading.value = true
  try {
    const res = await getImportBatches({ page: page.value, size: size.value })
    list.value = res.list
    total.value = res.total
  } finally { loading.value = false }
}

const handleMockImport = async () => {
  await ElMessageBox.confirm(
    '将模拟导入一批付款申请单，包含成功和失败样例，是否继续？',
    '模拟批量导入',
    { type: 'info' }
  )
  const res = await mockBatchImport()
  ElMessage.success(`导入完成：成功 ${res.success} 条，失败 ${res.failed} 条`)
  loadList()
  setTimeout(() => router.push(`/imports/${res.batch_id}`), 800)
}

onMounted(loadList)
</script>
