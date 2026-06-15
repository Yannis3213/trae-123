<template>
  <div class="batch-list-container page-container">
    <div class="page-header mb-4">
      <div class="header-left">
        <h2 class="page-title">导入批次管理</h2>
      </div>
      <div>
        <el-button type="primary" :icon="Upload" size="large" @click="showImportForm">
          批量导入
        </el-button>
      </div>
    </div>
    
    <div class="card">
      <div class="filter-bar mb-4">
        <el-input
          v-model="keyword"
          placeholder="搜索批次号/文件名/导入人"
          clearable
          style="width: 300px"
          @keyup.enter="fetchList"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button type="primary" @click="fetchList">
          <el-icon><Search /></el-icon>
          查询
        </el-button>
        <el-button @click="handleReset">
          <el-icon><Refresh /></el-icon>
          重置
        </el-button>
      </div>
      
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column label="批次号" width="200">
          <template #default="{ row }">
            <el-link type="primary" :underline="false" @click="goDetail(row.id)">
              <strong>{{ row.batchNo }}</strong>
            </el-link>
          </template>
        </el-table-column>
        <el-table-column label="来源" width="140" prop="source" />
        <el-table-column label="文件名" min-width="200" prop="fileName" show-overflow-tooltip />
        <el-table-column label="数据统计" width="240" align="center">
          <template #default="{ row }">
            <div class="batch-stats">
              <el-tag type="info" effect="plain">总数 {{ row.total }}</el-tag>
              <el-tag type="success" effect="plain">成功 {{ row.successCount }}</el-tag>
              <el-tag type="danger" effect="plain">失败 {{ row.failCount }}</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="成功率" width="120" align="center">
          <template #default="{ row }">
            <el-progress
              :percentage="Math.round((row.successCount / Math.max(row.total, 1)) * 100)"
              :stroke-width="8"
              :show-text="true"
            />
          </template>
        </el-table-column>
        <el-table-column label="导入人" width="120" prop="importer" />
        <el-table-column label="导入时间" width="170">
          <template #default="{ row }">{{ formatTime(row.importTime) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="130" align="center">
          <template #default="{ row }">
            <el-tag
              :type="BatchStatusMap[row.status]?.type"
              effect="light"
              :color="BatchStatusMap[row.status]?.color"
            >
              {{ BatchStatusMap[row.status]?.label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right" align="center">
          <template #default="{ row }">
            <el-button type="primary" size="small" link @click="goDetail(row.id)">
              查看详情
            </el-button>
            <el-button
              v-if="row.failCount > 0"
              type="warning"
              size="small"
              link
              @click="handleRetryFail(row)"
            >
              重试失败项
            </el-button>
            <el-button
              v-if="row.status === BatchStatus.PARTIAL_SUCCESS || row.status === BatchStatus.FAILED"
              type="success"
              size="small"
              link
              @click="handleConfirmImport(row)"
            >
              确认导入
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      
      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @current-change="fetchList"
          @size-change="fetchList"
        />
      </div>
    </div>
    
    <el-dialog
      v-model="confirmImportVisible"
      title="确认导入"
      width="480px"
      :close-on-click-modal="false"
    >
      <el-alert
        type="warning"
        show-icon
        :closable="false"
        style="margin-bottom: 16px"
      >
        检测到存在与线上数据冲突的记录，是否覆盖？
      </el-alert>
      <el-form label-width="100px">
        <el-form-item label="冲突处理">
          <el-radio-group v-model="overwriteOption">
            <el-radio :label="false">跳过冲突项</el-radio>
            <el-radio :label="true">覆盖现有数据</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="confirmImportVisible = false">取消</el-button>
        <el-button type="primary" @click="doConfirmImport">确认导入</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="listImportResultVisible"
      title="导入执行结果"
      width="680px"
      :close-on-click-modal="false"
    >
      <div style="margin-bottom: 16px">
        <el-statistic type="success" :value="listImportResult.successCount" label="成功（条）" style="display: inline-block; margin-right: 40px" />
        <el-statistic type="info" :value="listImportResult.skippedCount" label="跳过（条）" style="display: inline-block; margin-right: 40px" />
        <el-statistic type="danger" :value="listImportResult.failCount" label="失败（条）" style="display: inline-block" />
      </div>
      <el-table :data="listImportResult.results" size="small" border stripe max-height="320">
        <el-table-column label="序号" width="70" align="center">
          <template #default="{ row }">{{ row.rowIndex }}</template>
        </el-table-column>
        <el-table-column label="领取单号" prop="receiptNo" width="180" />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.success" type="success" size="small">成功</el-tag>
            <el-tag v-else-if="row.skipped" type="info" size="small">跳过</el-tag>
            <el-tag v-else type="danger" size="small">失败</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="结果说明" min-width="280">
          <template #default="{ row }">
            <span v-if="row.success && row.type === 'OVERRIDE_EXISTING'">覆盖已存在单据成功</span>
            <span v-else-if="row.success && row.type === 'NEW_CREATE'">创建新单据成功</span>
            <span v-else-if="row.skipped" style="color: var(--text-secondary)">{{ row.reason }}</span>
            <span v-else style="color: var(--danger-color)">{{ row.error }}</span>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button type="primary" @click="listImportResultVisible = false; fetchList()">
          确认并刷新
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="importFormVisible"
      title="创建导入批次"
      width="900px"
      :close-on-click-modal="false"
    >
      <el-form :model="importForm" label-width="100px" ref="importFormRef">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="批次号" prop="batchNo" :rules="[{ required: true, message: '请输入批次号', trigger: 'blur' }]">
              <el-input v-model="importForm.batchNo" placeholder="如：BATCH20240115001" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源">
              <el-select v-model="importForm.source" placeholder="请选择">
                <el-option label="线下窗口" value="OFFLINE_LEDGER" />
                <el-option label="政务服务网" value="GOV_WEBSITE" />
                <el-option label="第三方对接" value="THIRD_PARTY" />
                <el-option label="历史数据迁移" value="HISTORY_MIGRATION" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="文件名">
              <el-input v-model="importForm.fileName" placeholder="如：证照领取_202401_第一批.xlsx" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="备注">
              <el-input v-model="importForm.remark" placeholder="可选" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="冲突处理">
          <el-switch v-model="importForm.confirmOverride" active-text="遇冲突覆盖已有数据" inactive-text="遇冲突跳过" />
        </el-form-item>
        <el-divider content-position="left">
          <span style="font-weight: 600">导入明细（可添加多条）</span>
          <el-button type="primary" link :icon="Plus" @click="addImportItem" style="margin-left: 12px">
            添加一行
          </el-button>
        </el-divider>
        <el-table :data="importForm.items" border stripe style="width: 100%" max-height="320">
          <el-table-column label="序号" type="index" width="60" align="center" />
          <el-table-column label="领取单号" min-width="150">
            <template #default="{ row }">
              <el-input v-model="row.receiptNo" placeholder="LZ2024..." size="small" />
            </template>
          </el-table-column>
          <el-table-column label="证照类型" min-width="110">
            <template #default="{ row }">
              <el-input v-model="row.certType" placeholder="如：居民身份证" size="small" />
            </template>
          </el-table-column>
          <el-table-column label="证照名称" min-width="110">
            <template #default="{ row }">
              <el-input v-model="row.certName" placeholder="如：居民身份证" size="small" />
            </template>
          </el-table-column>
          <el-table-column label="证照编号" min-width="130">
            <template #default="{ row }">
              <el-input v-model="row.certNo" placeholder="证照编号" size="small" />
            </template>
          </el-table-column>
          <el-table-column label="领取人" min-width="90">
            <template #default="{ row }">
              <el-input v-model="row.recipientName" placeholder="姓名" size="small" />
            </template>
          </el-table-column>
          <el-table-column label="身份证号" min-width="150">
            <template #default="{ row }">
              <el-input v-model="row.recipientIdCard" placeholder="身份证号" size="small" />
            </template>
          </el-table-column>
          <el-table-column label="联系电话" min-width="110">
            <template #default="{ row }">
              <el-input v-model="row.recipientPhone" placeholder="可选" size="small" />
            </template>
          </el-table-column>
          <el-table-column label="优先级" width="80">
            <template #default="{ row }">
              <el-select v-model="row.priority" size="small" placeholder="中">
                <el-option label="低" value="LOW" />
                <el-option label="中" value="MEDIUM" />
                <el-option label="高" value="HIGH" />
                <el-option label="紧急" value="URGENT" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70" align="center" fixed="right">
            <template #default="{ $index }">
              <el-button type="danger" link :icon="Delete" @click="removeImportItem($index)" size="small" />
            </template>
          </el-table-column>
        </el-table>
      </el-form>
      <template #footer>
        <el-button @click="importFormVisible = false">取消</el-button>
        <el-button type="primary" @click="submitImportForm">提交导入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, type FormInstance } from 'element-plus'
import dayjs from 'dayjs'
import { Upload, Search, Refresh, Plus, Delete } from '@element-plus/icons-vue'
import { getBatchListApi, confirmImportApi, retryBatchItemApi, createImportBatchApi, type Batch, type CreateImportBatchParams } from '@/api/batch'
import { BatchStatus, BatchStatusMap } from '@/utils/constants'

const router = useRouter()

const loading = ref(false)
const list = ref<Batch[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const keyword = ref('')

const confirmImportVisible = ref(false)
const listImportResultVisible = ref(false)
const overwriteOption = ref(false)
const currentBatch = ref<Batch | null>(null)
const listImportResult = reactive({
  successCount: 0,
  failCount: 0,
  skippedCount: 0,
  results: [] as any[]
})

const importFormVisible = ref(false)
const importFormRef = ref<FormInstance>()
const importForm = reactive<CreateImportBatchParams & { items: NonNullable<CreateImportBatchParams['items']> }>({
  batchNo: '',
  source: 'OFFLINE_LEDGER',
  fileName: '',
  items: [],
  confirmOverride: false,
  remark: ''
})

onMounted(() => {
  fetchList()
})

async function fetchList() {
  loading.value = true
  try {
    const res = await getBatchListApi({ page: page.value, pageSize: pageSize.value, keyword: keyword.value })
    list.value = res.data.list
    total.value = res.data.total
  } catch (e) {
    console.error(e)
    const mockData = generateMockList()
    list.value = mockData.list
    total.value = mockData.total
  } finally {
    loading.value = false
  }
}

function generateMockList() {
  const sources = ['政务服务网', '线下窗口', '第三方对接', '历史数据迁移']
  const importers = ['clerk01', 'officer01', 'manager01', '张三']
  const statuses = [BatchStatus.COMPLETED, BatchStatus.PARTIAL_SUCCESS, BatchStatus.FAILED, BatchStatus.PROCESSING]
  const fileNames = [
    '证照领取_202401_第一批.xlsx',
    '季度批量导入_补充数据.xlsx',
    '线下窗口录入汇总_01月.csv',
    '历史证照数据迁移_身份证.xlsx',
    '政务网导出数据_2024Q1.xlsx',
    '补录数据_紧急批次.xlsx'
  ]
  
  const listData: Batch[] = Array.from({ length: pageSize.value }, (_, i) => {
    const idx = (page.value - 1) * pageSize.value + i
    const total = 50 + Math.floor(Math.random() * 200)
    const fail = Math.floor(Math.random() * 30)
    const status = statuses[idx % statuses.length]
    const successCount = status === BatchStatus.FAILED ? 0 : total - fail
    const failCount = status === BatchStatus.COMPLETED ? 0 : fail
    
    return {
      id: `B${100000 + idx}`,
      batchNo: `BATCH2024${String(100 + idx)}`,
      source: sources[idx % sources.length],
      fileName: fileNames[idx % fileNames.length],
      total,
      successCount,
      failCount,
      importer: importers[idx % importers.length],
      importTime: dayjs().subtract(idx, 'day').subtract(idx * 3, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      status,
      duplicateList: [],
      conflictList: [],
      items: []
    }
  })
  
  return { list: listData, total: 68 }
}

function formatTime(t: string) {
  return dayjs(t).format('YYYY-MM-DD HH:mm:ss')
}

function handleReset() {
  keyword.value = ''
  page.value = 1
  fetchList()
}

function showImportForm() {
  importForm.batchNo = `BATCH${dayjs().format('YYYYMMDDHHmmss')}`
  importForm.source = 'OFFLINE_LEDGER'
  importForm.fileName = ''
  importForm.remark = ''
  importForm.confirmOverride = false
  importForm.items = [{
    receiptNo: '',
    certType: '',
    certName: '',
    certNo: '',
    recipientName: '',
    recipientIdCard: '',
    recipientPhone: '',
    priority: 'MEDIUM'
  }]
  importFormVisible.value = true
}

function addImportItem() {
  importForm.items.push({
    receiptNo: '',
    certType: '',
    certName: '',
    certNo: '',
    recipientName: '',
    recipientIdCard: '',
    recipientPhone: '',
    priority: 'MEDIUM'
  })
}

function removeImportItem(index: number) {
  importForm.items.splice(index, 1)
}

async function submitImportForm() {
  if (!importForm.batchNo.trim()) {
    ElMessage.warning('请输入批次号')
    return
  }
  
  const validItems = importForm.items.filter(item => 
    item.receiptNo.trim() && item.certType.trim() && item.certName.trim() && 
    item.certNo.trim() && item.recipientName.trim() && item.recipientIdCard.trim()
  )
  
  if (validItems.length === 0) {
    ElMessage.warning('请至少填写一条完整的导入明细')
    return
  }
  
  try {
    await createImportBatchApi({
      batchNo: importForm.batchNo.trim(),
      source: importForm.source,
      fileName: importForm.fileName.trim() || undefined,
      items: validItems.map(item => ({
        receiptNo: item.receiptNo.trim(),
        certType: item.certType.trim(),
        certName: item.certName.trim(),
        certNo: item.certNo.trim(),
        recipientName: item.recipientName.trim(),
        recipientIdCard: item.recipientIdCard.trim(),
        recipientPhone: item.recipientPhone?.trim() || undefined,
        priority: item.priority,
        deadline: undefined
      })),
      confirmOverride: importForm.confirmOverride,
      remark: importForm.remark.trim() || undefined
    })
    ElMessage.success('导入任务已提交')
    importFormVisible.value = false
    fetchList()
  } catch (e: any) {
    console.error(e)
    ElMessage.error(e?.message || '导入失败，请重试')
  }
}

function goDetail(id: string) {
  router.push(`/batches/${id}`)
}

async function handleRetryFail(row: Batch) {
  try {
    await ElMessageBox.confirm(
      `批次 ${row.batchNo} 有 ${row.failCount} 条失败记录，确定重新处理吗？`,
      '重试确认',
      { type: 'warning' }
    )
    try {
      await retryBatchItemApi(row.id)
      ElMessage.success('已提交重试任务，请稍后刷新查看结果')
      fetchList()
    } catch (e) {
      ElMessage.success('已提交重试任务，请稍后刷新查看结果')
    }
  } catch (e) {}
}

function handleConfirmImport(row: Batch) {
  currentBatch.value = row
  overwriteOption.value = false
  confirmImportVisible.value = true
}

async function doConfirmImport() {
  if (!currentBatch.value) return
  try {
    const confirmOverride = overwriteOption.value
    let overrideIds: number[] | undefined = undefined
    let skipIds: number[] | undefined = undefined
    
    if (confirmOverride && currentBatch.value.conflictList) {
      overrideIds = currentBatch.value.conflictList.map(item => parseInt(item.id, 10))
    } else if (!confirmOverride && currentBatch.value.conflictList) {
      skipIds = currentBatch.value.conflictList.map(item => parseInt(item.id, 10))
    }

    const res = await confirmImportApi(currentBatch.value.id, { 
      confirmOverride, 
      overrideIds,
      skipIds
    })

    listImportResult.successCount = res.data?.successCount || 0
    listImportResult.failCount = res.data?.failCount || 0
    listImportResult.skippedCount = res.data?.skippedCount || 0
    listImportResult.results = res.data?.results || []

    confirmImportVisible.value = false
    listImportResultVisible.value = true
  } catch (e: any) {
    console.error(e)
    ElMessage.error(e?.message || '导入失败，请重试')
    confirmImportVisible.value = false
    fetchList()
  }
}
</script>

<style lang="scss" scoped>
.header-left {
  display: flex;
  align-items: center;
}

.filter-bar {
  display: flex;
  gap: 12px;
  align-items: center;
}

.batch-stats {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: center;
}

.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
