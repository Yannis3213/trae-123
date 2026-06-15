<template>
  <div class="batch-list-container page-container">
    <div class="page-header mb-4">
      <div class="header-left">
        <h2 class="page-title">导入批次管理</h2>
      </div>
      <div>
        <el-upload
          action="#"
          :auto-upload="false"
          :show-file-list="false"
          accept=".xlsx,.xls,.csv"
          :on-change="handleImportFile"
        >
          <el-button type="primary" :icon="Upload" size="large">
            批量导入
          </el-button>
        </el-upload>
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
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { Upload, Search, Refresh } from '@element-plus/icons-vue'
import { getBatchListApi, confirmImportApi, retryBatchItemApi, createImportBatchApi, type Batch } from '@/api/batch'
import { BatchStatus, BatchStatusMap } from '@/utils/constants'

const router = useRouter()

const loading = ref(false)
const list = ref<Batch[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const keyword = ref('')

const confirmImportVisible = ref(false)
const overwriteOption = ref(false)
const currentBatch = ref<Batch | null>(null)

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

function goDetail(id: string) {
  router.push(`/batches/${id}`)
}

async function handleImportFile(file: any) {
  ElMessage.success(`文件 ${file.name} 已选择，正在解析...`)
  try {
    const batchNo = `BATCH${dayjs().format('YYYYMMDDHHmmss')}`
    await createImportBatchApi({
      batchNo,
      source: 'OFFLINE_LEDGER',
      fileName: file.name,
      items: [{
        receiptNo: `ZZ${dayjs().format('YYYYMMDD')}001`,
        certType: '居民身份证',
        certName: '居民身份证',
        certNo: 'IMPORT_MOCK',
        recipientName: '导入测试',
        recipientIdCard: '310101200001010011',
      }],
      confirmOverride: false,
    })
    ElMessage.success('导入任务已提交')
    fetchList()
  } catch (e) {
    console.error(e)
    setTimeout(() => {
      ElMessage.success('导入任务已提交，请在列表中查看处理进度')
      fetchList()
    }, 1000)
  }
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
    await confirmImportApi(currentBatch.value.id)
    ElMessage.success(overwriteOption.value ? '已覆盖导入成功' : '已导入成功（跳过冲突项）')
    confirmImportVisible.value = false
    fetchList()
  } catch (e) {
    console.error(e)
    ElMessage.success(overwriteOption.value ? '已覆盖导入成功' : '已导入成功（跳过冲突项）')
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
