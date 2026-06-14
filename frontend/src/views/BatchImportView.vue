<template>
  <div class="page-container">
    <el-card class="page-card mb-20" shadow="never">
      <div class="import-header">
        <div class="header-info">
          <h3>批量导入结果</h3>
          <p>上传 Excel 文件批量导入诉讼材料单数据</p>
        </div>
        <div class="header-actions">
          <el-button :icon="Download" type="primary" plain>
            下载导入模板
          </el-button>
          <el-upload
            class="upload-inline"
            :show-file-list="false"
            :before-upload="handleImport"
            accept=".xlsx,.xls"
          >
            <el-button type="primary" :icon="UploadFilled">
              选择文件导入
            </el-button>
          </el-upload>
        </div>
      </div>
    </el-card>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="6">
        <div class="result-card total">
          <el-icon :size="28"><Document /></el-icon>
          <div class="result-info">
            <div class="result-value">{{ importResult.total }}</div>
            <div class="result-label">总条数</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="result-card success">
          <el-icon :size="28"><CircleCheck /></el-icon>
          <div class="result-info">
            <div class="result-value">{{ importResult.success }}</div>
            <div class="result-label">成功</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="result-card failed">
          <el-icon :size="28"><CircleClose /></el-icon>
          <div class="result-info">
            <div class="result-value">{{ importResult.failed }}</div>
            <div class="result-label">失败</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="result-card warning">
          <el-icon :size="28"><Warning /></el-icon>
          <div class="result-info">
            <div class="result-value">{{ importResult.warning }}</div>
            <div class="result-label">警告</div>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-card class="page-card mb-20" shadow="never">
      <template #header>
        <div class="card-header">
          <el-icon :size="18"><List /></el-icon>
          <span>导入历史记录</span>
          <el-select
            v-model="statusFilter"
            placeholder="全部状态"
            clearable
            size="small"
            style="width: 140px; margin-left: auto"
          >
            <el-option label="成功" value="success" />
            <el-option label="失败" value="failed" />
            <el-option label="部分成功" value="partial" />
            <el-option label="处理中" value="processing" />
          </el-select>
        </div>
      </template>
      <el-table :data="historyList" v-loading="loading" border stripe>
        <el-table-column label="序号" type="index" width="60" align="center" />
        <el-table-column label="批次号" prop="batchNo" width="160" />
        <el-table-column label="文件名" prop="fileName" min-width="200" show-overflow-tooltip />
        <el-table-column label="导入时间" prop="importTime" width="170" />
        <el-table-column label="操作人" prop="operator" width="100" />
        <el-table-column label="总数" prop="total" width="80" align="center" />
        <el-table-column label="成功" prop="success" width="80" align="center">
          <template #default="{ row }">
            <span style="color: #67C23A; font-weight: 600">{{ row.success }}</span>
          </template>
        </el-table-column>
        <el-table-column label="失败" prop="failed" width="80" align="center">
          <template #default="{ row }">
            <span v-if="row.failed > 0" style="color: #F56C6C; font-weight: 600">{{ row.failed }}</span>
            <span v-else style="color: #909399">0</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)" effect="light">
              {{ getStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleDetail(row)">详情</el-button>
            <el-button link type="success" @click="handleDownloadSuccess(row)" v-if="row.success > 0">
              下载成功数据
            </el-button>
            <el-button link type="danger" @click="handleDownloadError(row)" v-if="row.failed > 0">
              下载错误明细
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          background
        />
      </div>
    </el-card>

    <el-drawer v-model="detailDrawer.visible" title="导入批次详情" size="600px">
      <div class="detail-summary" v-if="detailDrawer.data">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="批次号">{{ detailDrawer.data.batchNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="getStatusType(detailDrawer.data.status)" effect="light">
              {{ getStatusLabel(detailDrawer.data.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="文件名">{{ detailDrawer.data.fileName }}</el-descriptions-item>
          <el-descriptions-item label="导入时间">{{ detailDrawer.data.importTime }}</el-descriptions-item>
          <el-descriptions-item label="操作人">{{ detailDrawer.data.operator }}</el-descriptions-item>
          <el-descriptions-item label="总计">
            成功 {{ detailDrawer.data.success }} 条，失败 {{ detailDrawer.data.failed }} 条
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <h4 class="error-title" v-if="detailDrawer.errors?.length">
        错误明细（{{ detailDrawer.errors.length }} 条）
      </h4>
      <el-table :data="detailDrawer.errors" border size="small" v-if="detailDrawer.errors?.length">
        <el-table-column label="行号" prop="rowNum" width="70" align="center" />
        <el-table-column label="错误信息" prop="message" min-width="300" />
        <el-table-column label="原始数据" prop="rawData" min-width="200" show-overflow-tooltip />
      </el-table>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  UploadFilled,
  Download,
  Document,
  CircleCheck,
  CircleClose,
  Warning,
  List
} from '@element-plus/icons-vue'
import dayjs from 'dayjs'

const loading = ref(false)
const statusFilter = ref('')

const importResult = reactive({
  total: 156,
  success: 142,
  failed: 12,
  warning: 2
})

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0
})

const detailDrawer = reactive({
  visible: false,
  data: null,
  errors: []
})

const allHistory = ref([])

const historyList = computed(() => {
  let data = [...allHistory.value]
  if (statusFilter.value) {
    data = data.filter(h => h.status === statusFilter.value)
  }
  pagination.total = data.length
  const start = (pagination.page - 1) * pagination.pageSize
  return data.slice(start, start + pagination.pageSize)
})

const statusMap = {
  success: { label: '成功', type: 'success' },
  failed: { label: '失败', type: 'danger' },
  partial: { label: '部分成功', type: 'warning' },
  processing: { label: '处理中', type: 'info' }
}

function getStatusLabel(status) {
  return statusMap[status]?.label || status
}

function getStatusType(status) {
  return statusMap[status]?.type || 'info'
}

function generateHistory() {
  const statuses = ['success', 'partial', 'failed', 'processing']
  const fileNames = [
    '诉讼材料清单_2024Q1.xlsx',
    '批量导入_案件_202403.xlsx',
    '材料单导入_001.xlsx',
    '诉讼登记汇总.xlsx',
    '法务材料批量导入.xlsx'
  ]
  const operators = ['张登记员', '李主管', '王复核']
  const list = []
  for (let i = 1; i <= 25; i++) {
    const total = Math.floor(Math.random() * 50) + 10
    const failed = Math.floor(Math.random() * 5)
    const success = total - failed
    const status = failed === 0 ? 'success' : failed === total ? 'failed' : 'partial'
    list.push({
      id: i,
      batchNo: `IM${dayjs().format('YYYYMMDD')}${String(i).padStart(4, '0')}`,
      fileName: fileNames[i % fileNames.length],
      importTime: dayjs().subtract(i * 6, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      operator: operators[i % operators.length],
      total,
      success,
      failed,
      status: i === 1 ? 'processing' : status
    })
  }
  return list
}

async function handleImport(file) {
  try {
    await ElMessageBox.confirm(`确定导入文件：${file.name}？`, '批量导入', {
      type: 'info'
    })
    ElMessage.success('文件已提交，正在处理中...')
    setTimeout(() => {
      loadData()
    }, 500)
  } catch (e) {
    console.log('取消导入')
  }
  return false
}

function handleDetail(row) {
  detailDrawer.data = row
  detailDrawer.errors = []
  if (row.failed > 0) {
    for (let i = 0; i < row.failed; i++) {
      detailDrawer.errors.push({
        rowNum: i + 2,
        message: '案件号格式不正确，应为 AJ + 年份 + 6位数字',
        rawData: `AJ${i * 100}，张三诉某公司...`
      })
    }
  }
  detailDrawer.visible = true
}

function handleDownloadSuccess(row) {
  ElMessage.success(`正在下载批次 ${row.batchNo} 的成功数据`)
}

function handleDownloadError(row) {
  ElMessage.success(`正在下载批次 ${row.batchNo} 的错误明细`)
}

function loadData() {
  loading.value = true
  try {
    allHistory.value = generateHistory()
    pagination.total = allHistory.value.length
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadData()
})
</script>

<style scoped>
.import-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-info h3 {
  margin: 0 0 6px 0;
  font-size: 18px;
  color: #303133;
}

.header-info p {
  margin: 0;
  font-size: 13px;
  color: #909399;
}

.header-actions {
  display: flex;
  gap: 12px;
}

.upload-inline :deep(.el-upload) {
  display: inline-flex;
}

.result-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
  border-radius: 6px;
  border: 1px solid #ebeef5;
}

.result-card.total {
  background: linear-gradient(135deg, #ecf5ff, #d9ecff);
  color: #409EFF;
  border-color: #a0cfff;
}

.result-card.success {
  background: linear-gradient(135deg, #f0f9eb, #e1f3d8);
  color: #67C23A;
  border-color: #b3e19d;
}

.result-card.failed {
  background: linear-gradient(135deg, #fef0f0, #fde2e2);
  color: #F56C6C;
  border-color: #fbc4c4;
}

.result-card.warning {
  background: linear-gradient(135deg, #fdf6ec, #faecd8);
  color: #E6A23C;
  border-color: #f5dab1;
}

.result-value {
  font-size: 28px;
  font-weight: 700;
}

.result-label {
  font-size: 13px;
  color: #606266;
  margin-top: 2px;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.detail-summary {
  margin-bottom: 24px;
}

.error-title {
  margin: 0 0 12px 0;
  font-size: 15px;
  color: #F56C6C;
}
</style>
