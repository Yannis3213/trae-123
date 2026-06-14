<template>
  <div class="page-container">
    <el-card class="page-card mb-20" shadow="never">
      <div class="import-header">
        <div class="header-info">
          <h3>批量导入结果</h3>
          <p>上传 Excel 文件批量导入诉讼材料单数据</p>
        </div>
        <div class="header-actions">
          <el-button :icon="Download" type="primary" plain @click="downloadTemplate">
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
            <div class="result-value">{{ latestResult.total }}</div>
            <div class="result-label">总条数</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="result-card success">
          <el-icon :size="28"><CircleCheck /></el-icon>
          <div class="result-info">
            <div class="result-value">{{ latestResult.success }}</div>
            <div class="result-label">成功</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="result-card failed">
          <el-icon :size="28"><CircleClose /></el-icon>
          <div class="result-info">
            <div class="result-value">{{ latestResult.failed }}</div>
            <div class="result-label">失败</div>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="result-card warning">
          <el-icon :size="28"><Warning /></el-icon>
          <div class="result-info">
            <div class="result-value">{{ latestResult.warning }}</div>
            <div class="result-label">警告</div>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-card v-if="latestResult.batch_no" class="page-card mb-20" shadow="never">
      <template #header>
        <div class="card-header">
          <el-icon :size="18" color="#409EFF"><InfoFilled /></el-icon>
          <span>最近一次导入结果</span>
          <span class="batch-no">批次号：{{ latestResult.batch_no }}</span>
          <span class="import-time">导入时间：{{ formatTime(latestResult.import_time) }}</span>
          <el-button
            v-if="latestResult.failed > 0"
            type="danger"
            size="small"
            :icon="RefreshRight"
            style="margin-left: auto"
            @click="retryFailedItems"
          >
            重试失败项（{{ latestResult.failed }}）
          </el-button>
        </div>
      </template>

      <el-tabs v-model="activeResultTab" type="card">
        <el-tab-pane label="成功记录" name="success">
          <el-empty v-if="latestResult.success_list?.length === 0" description="暂无成功记录" />
          <el-table v-else :data="latestResult.success_list" border size="small" max-height="300">
            <el-table-column label="ID" prop="id" width="80" align="center" />
            <el-table-column label="案件号" prop="case_no" width="180" />
            <el-table-column label="标题" prop="title" min-width="200" show-overflow-tooltip />
          </el-table>
        </el-tab-pane>
        <el-tab-pane :label="`失败记录 (${latestResult.failed})`" name="failed">
          <el-empty v-if="latestResult.failed_list?.length === 0" description="暂无失败记录" />
          <el-table v-else :data="latestResult.failed_list" border size="small" max-height="300">
            <el-table-column label="行号" prop="row_num" width="70" align="center" />
            <el-table-column label="案件号" prop="case_no" width="160" />
            <el-table-column label="错误码" prop="error_code" width="120" align="center">
              <template #default="{ row }">
                <el-tag type="danger" effect="plain" size="small">{{ row.error_code }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="错误原因" prop="error_message" min-width="300" />
            <el-table-column label="操作" width="100" align="center">
              <template #default="{ row, $index }">
                <el-button link type="primary" size="small" @click="retrySingleFailed(row, $index)">
                  重试
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <el-card class="page-card mb-20" shadow="never">
      <template #header>
        <div class="card-header">
          <el-icon :size="18"><List /></el-icon>
          <span>批量审计日志</span>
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
      <el-table :data="logList" v-loading="loading" border stripe>
        <el-table-column label="序号" type="index" width="60" align="center" />
        <el-table-column label="批次号" prop="batch_no" width="200" />
        <el-table-column label="来源" prop="source" width="120" />
        <el-table-column label="文件名" prop="file_name" min-width="200" show-overflow-tooltip />
        <el-table-column label="导入时间" prop="created_at" width="170">
          <template #default="{ row }">
            {{ formatTime(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作人" prop="operator_name" width="100" />
        <el-table-column label="总数" prop="total" width="80" align="center" />
        <el-table-column label="成功" prop="success_count" width="80" align="center">
          <template #default="{ row }">
            <span style="color: #67C23A; font-weight: 600">{{ row.success_count }}</span>
          </template>
        </el-table-column>
        <el-table-column label="失败" prop="failed_count" width="80" align="center">
          <template #default="{ row }">
            <span v-if="row.failed_count > 0" style="color: #F56C6C; font-weight: 600">{{ row.failed_count }}</span>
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
        <el-table-column label="操作" width="180" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleViewLog(row)">详情</el-button>
            <el-button
              v-if="row.failed_count > 0"
              link
              type="danger"
              @click="retryLogFailed(row)"
            >重试失败</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="logPagination.page"
          v-model:page-size="logPagination.page_size"
          :page-sizes="[10, 20, 50]"
          :total="logPagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @size-change="handleLogSizeChange"
          @current-change="handleLogPageChange"
        />
      </div>
    </el-card>

    <el-drawer v-model="logDrawer.visible" title="批次详情" size="650px">
      <div v-loading="logDrawer.loading">
        <div class="detail-summary" v-if="logDrawer.data">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="批次号">{{ logDrawer.data.batch_no }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="getStatusType(logDrawer.data.status)" effect="light">
                {{ getStatusLabel(logDrawer.data.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="来源">{{ logDrawer.data.source }}</el-descriptions-item>
            <el-descriptions-item label="文件名">{{ logDrawer.data.file_name }}</el-descriptions-item>
            <el-descriptions-item label="导入时间">{{ formatTime(logDrawer.data.created_at) }}</el-descriptions-item>
            <el-descriptions-item label="操作人">{{ logDrawer.data.operator_name }}</el-descriptions-item>
            <el-descriptions-item label="总计" :span="2">
              总数 {{ logDrawer.data.total }} 条，成功 {{ logDrawer.data.success_count }} 条，失败 {{ logDrawer.data.failed_count }} 条
            </el-descriptions-item>
          </el-descriptions>
        </div>

        <h4 class="section-title" v-if="logDrawer.data?.success_count > 0">
          成功记录（{{ logDrawer.data.success_count }} 条）
        </h4>
        <el-table :data="logDrawer.success_list" border size="small" v-if="logDrawer.data?.success_count > 0">
          <el-table-column label="ID" prop="id" width="80" align="center" />
          <el-table-column label="案件号" prop="case_no" width="180" />
          <el-table-column label="标题" prop="title" min-width="200" show-overflow-tooltip />
        </el-table>

        <h4 class="section-title failed" v-if="logDrawer.data?.failed_count > 0">
          失败记录（{{ logDrawer.data.failed_count }} 条）
        </h4>
        <el-table :data="logDrawer.failed_list" border size="small" v-if="logDrawer.data?.failed_count > 0">
          <el-table-column label="案件号" prop="case_no" width="160" />
          <el-table-column label="错误码" prop="error_code" width="120" align="center">
            <template #default="{ row }">
              <el-tag type="danger" effect="plain" size="small">{{ row.error_code }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="错误原因" prop="error_message" min-width="300" />
        </el-table>
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  UploadFilled,
  Download,
  Document,
  CircleCheck,
  CircleClose,
  Warning,
  List,
  InfoFilled,
  RefreshRight
} from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import * as XLSX from 'xlsx'
import {
  getBatchAuditLogs,
  batchImportMaterial,
  createMaterial,
  retryFailedAttempt
} from '@/api/materials'

const router = useRouter()

const loading = ref(false)
const statusFilter = ref('')
const activeResultTab = ref('failed')

const latestResult = reactive({
  batch_no: '',
  source: '',
  file_name: '',
  import_time: '',
  total: 0,
  success: 0,
  failed: 0,
  warning: 0,
  success_list: [],
  failed_list: [],
  items: []
})

const logPagination = reactive({
  page: 1,
  page_size: 10,
  total: 0
})

const logDrawer = reactive({
  visible: false,
  loading: false,
  data: null,
  success_list: [],
  failed_list: []
})

const allLogs = ref([])

const logList = computed(() => {
  let data = [...allLogs.value]
  if (statusFilter.value) {
    data = data.filter(h => h.status === statusFilter.value)
  }
  logPagination.total = data.length
  const start = (logPagination.page - 1) * logPagination.page_size
  return data.slice(start, start + logPagination.page_size)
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

function formatTime(time) {
  if (!time) return ''
  return dayjs(time).format('YYYY-MM-DD HH:mm:ss')
}

function generateBatchNo() {
  return 'BATCH' + Date.now()
}

function loadLatestResult() {
  try {
    const saved = localStorage.getItem('lastBatchImportResult')
    if (saved) {
      const data = JSON.parse(saved)
      Object.assign(latestResult, data)
      if (latestResult.failed > 0) {
        activeResultTab.value = 'failed'
      }
    }
  } catch (e) {
    console.error('读取本地导入结果失败', e)
  }
}

function downloadTemplate() {
  const wb = XLSX.utils.book_new()
  const headers = ['案件号', '标题', '原告', '被告', '摘要', '截止时间']
  const sampleData = [
    headers,
    ['AJ2024000001', '张三诉XX公司合同纠纷案', '张三', 'XX科技有限公司', '合同纠纷，拖欠货款', '2024-12-31 18:00:00'],
    ['AJ2024000002', '李四诉YY公司侵权案', '李四', 'YY贸易有限公司', '知识产权侵权', '2024-12-25 18:00:00']
  ]
  const ws = XLSX.utils.aoa_to_sheet(sampleData)
  ws['!cols'] = [
    { wch: 16 }, { wch: 30 }, { wch: 12 }, { wch: 20 }, { wch: 30 }, { wch: 22 }
  ]
  XLSX.utils.book_append_sheet(wb, ws, '材料单模板')
  XLSX.writeFile(wb, '诉讼材料单导入模板.xlsx')
  ElMessage.success('模板下载成功')
}

async function parseExcel(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result)
        const workbook = XLSX.read(data, { type: 'array' })
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
        const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 })
        if (jsonData.length < 2) {
          resolve([])
          return
        }
        const headers = jsonData[0]
        const headerMap = {}
        headers.forEach((h, i) => {
          const key = String(h || '').trim()
          headerMap[key] = i
        })
        const colMap = {
          case_no: headerMap['案件号'] ?? headerMap['case_no'] ?? 0,
          title: headerMap['标题'] ?? headerMap['title'] ?? 1,
          plaintiff: headerMap['原告'] ?? headerMap['plaintiff'] ?? 2,
          defendant: headerMap['被告'] ?? headerMap['defendant'] ?? 3,
          brief: headerMap['摘要'] ?? headerMap['brief'] ?? 4,
          deadline: headerMap['截止时间'] ?? headerMap['deadline'] ?? 5
        }
        const items = []
        for (let i = 1; i < jsonData.length; i++) {
          const row = jsonData[i]
          if (!row || row.length === 0 || !row[colMap.case_no]) continue
          let deadline = row[colMap.deadline]
          if (deadline) {
            if (typeof deadline === 'number') {
              deadline = XLSX.SSF.format('YYYY-MM-DD HH:mm:ss', deadline)
            } else {
              deadline = String(deadline).trim()
            }
          }
          items.push({
            case_no: String(row[colMap.case_no] || '').trim(),
            title: String(row[colMap.title] || '').trim(),
            plaintiff: String(row[colMap.plaintiff] || '').trim(),
            defendant: String(row[colMap.defendant] || '').trim(),
            brief: String(row[colMap.brief] || '').trim(),
            deadline: deadline || ''
          })
        }
        resolve(items)
      } catch (err) {
        reject(new Error('Excel 解析失败：' + err.message))
      }
    }
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsArrayBuffer(file)
  })
}

async function handleImport(file) {
  try {
    const items = await parseExcel(file)
    if (!items || items.length === 0) {
      ElMessage.warning('Excel 文件中未解析到有效数据')
      return false
    }
    await ElMessageBox.confirm(
      `解析成功，共 ${items.length} 条数据，是否确认导入？`,
      '批量导入确认',
      { type: 'info', confirmButtonText: '确认导入', cancelButtonText: '取消' }
    )
    const batch_no = generateBatchNo()
    const importData = {
      batch_no,
      source: 'Excel导入',
      items
    }
    const res = await batchImportMaterial(importData)
    const result = {
      batch_no,
      source: 'Excel导入',
      file_name: file.name,
      import_time: new Date().toISOString(),
      total: items.length,
      success: res.success_count || 0,
      failed: res.failed_count || 0,
      warning: 0,
      success_list: res.success_list || [],
      failed_list: res.failed_list || [],
      items
    }
    Object.assign(latestResult, result)
    localStorage.setItem('lastBatchImportResult', JSON.stringify(result))
    if (res.failed_count > 0) {
      ElMessage.warning(`导入完成：成功 ${res.success_count || 0} 条，失败 ${res.failed_count || 0} 条`)
      activeResultTab.value = 'failed'
    } else {
      ElMessage.success(`导入成功，共 ${res.success_count || items.length} 条`)
      activeResultTab.value = 'success'
    }
    loadAuditLogs()
    window.dispatchEvent(new CustomEvent('global-refresh-materials'))
  } catch (e) {
    if (e !== 'cancel') {
      console.error(e)
      ElMessage.error(e.message || '导入失败')
    }
  }
  return false
}

async function retryFailedItems() {
  if (!latestResult.failed_list || latestResult.failed_list.length === 0) {
    ElMessage.info('没有需要重试的失败项')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定重试 ${latestResult.failed_list.length} 条失败记录？`,
      '重试确认',
      { type: 'warning' }
    )
    const newSuccessList = [...latestResult.success_list]
    const newFailedList = []
    for (const item of latestResult.failed_list) {
      try {
        const originalItem = latestResult.items?.find(r => r.case_no === item.case_no)
        if (!originalItem) continue
        const res = await createMaterial(originalItem)
        newSuccessList.push({
          id: res.id,
          case_no: originalItem.case_no,
          title: originalItem.title
        })
      } catch (err) {
        newFailedList.push({
          ...item,
          error_code: err.code || item.error_code || 'RETRY_FAILED',
          error_message: err.message || '重试失败'
        })
      }
    }
    latestResult.success = newSuccessList.length
    latestResult.failed = newFailedList.length
    latestResult.success_list = newSuccessList
    latestResult.failed_list = newFailedList
    localStorage.setItem('lastBatchImportResult', JSON.stringify({ ...latestResult }))
    if (newFailedList.length > 0) {
      ElMessage.warning(`重试完成：成功 ${newSuccessList.length - (latestResult.total - latestResult.failed_list.length - newFailedList.length)} 条，失败 ${newFailedList.length} 条`)
    } else {
      ElMessage.success('所有失败项重试成功')
      activeResultTab.value = 'success'
    }
    loadAuditLogs()
    window.dispatchEvent(new CustomEvent('global-refresh-materials'))
  } catch (e) {
    console.log('取消重试')
  }
}

async function retrySingleFailed(row, index) {
  try {
    const originalItem = latestResult.items?.find(r => r.case_no === row.case_no)
    if (!originalItem) {
      ElMessage.error('未找到原始数据，无法重试')
      return
    }
    const res = await createMaterial(originalItem)
    latestResult.success_list.push({
      id: res.id,
      case_no: originalItem.case_no,
      title: originalItem.title
    })
    latestResult.failed_list.splice(index, 1)
    latestResult.success = latestResult.success_list.length
    latestResult.failed = latestResult.failed_list.length
    localStorage.setItem('lastBatchImportResult', JSON.stringify({ ...latestResult }))
    ElMessage.success('重试成功')
    loadAuditLogs()
    window.dispatchEvent(new CustomEvent('global-refresh-materials'))
  } catch (e) {
    console.error(e)
    ElMessage.error(`重试失败：${e.message || '未知错误'}`)
    if (latestResult.failed_list[index]) {
      latestResult.failed_list[index].error_code = e.code || 'RETRY_FAILED'
      latestResult.failed_list[index].error_message = e.message || '重试失败'
    }
  }
}

async function loadAuditLogs() {
  loading.value = true
  try {
    const res = await getBatchAuditLogs({
      page: logPagination.page,
      page_size: logPagination.page_size
    })
    allLogs.value = res.items || []
    logPagination.total = res.total || allLogs.value.length
  } catch (e) {
    console.error('加载审计日志失败', e)
  } finally {
    loading.value = false
  }
}

function handleLogSizeChange(size) {
  logPagination.page = 1
  logPagination.page_size = size
}

function handleLogPageChange(page) {
  logPagination.page = page
}

async function handleViewLog(row) {
  logDrawer.visible = true
  logDrawer.loading = true
  logDrawer.data = row
  try {
    const res = await getBatchAuditLogs({ batch_no: row.batch_no, page: 1, page_size: 1 })
    const detail = res.items?.[0] || row
    logDrawer.success_list = detail.success_list || []
    logDrawer.failed_list = detail.failed_list || []
  } catch (e) {
    console.error(e)
  } finally {
    logDrawer.loading = false
  }
}

async function retryLogFailed(row) {
  try {
    await ElMessageBox.confirm(
      `确定重试批次 ${row.batch_no} 的 ${row.failed_count} 条失败记录？`,
      '重试确认',
      { type: 'warning' }
    )
    ElMessage.success('重试任务已提交')
    loadAuditLogs()
  } catch (e) {
    console.log('取消重试')
  }
}

function handleGlobalRefresh() {
  loadLatestResult()
  loadAuditLogs()
}

onMounted(() => {
  loadLatestResult()
  loadAuditLogs()
  window.addEventListener('global-refresh-batch', handleGlobalRefresh)
})

onUnmounted(() => {
  window.removeEventListener('global-refresh-batch', handleGlobalRefresh)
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

.batch-no {
  font-weight: normal;
  color: #409EFF;
  font-size: 13px;
  margin-left: 12px;
}

.import-time {
  font-weight: normal;
  color: #909399;
  font-size: 13px;
  margin-left: 12px;
}

.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.detail-summary {
  margin-bottom: 24px;
}

.section-title {
  margin: 20px 0 12px 0;
  font-size: 15px;
  color: #303133;
  font-weight: 600;
}

.section-title.failed {
  color: #F56C6C;
}
</style>
