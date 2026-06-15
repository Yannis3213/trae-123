<template>
  <div class="receipt-list-container page-container">
    <div class="page-header mb-4">
      <h2 class="page-title">证照领取单管理</h2>
    </div>
    
    <ReceiptFilter @search="fetchList" @reset="handleReset" />
    
    <div class="card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <el-button
            type="primary"
            :icon="Plus"
            @click="handleCreate"
          >
            新建领取单
          </el-button>
          <el-button
            type="success"
            :icon="Upload"
            @click="$router.push('/batches')"
          >
            批量导入
          </el-button>
        </div>
        <div class="toolbar-right">
          <el-button
            type="danger"
            :icon="Warning"
            :disabled="!receiptStore.hasSelection"
            :loading="receiptStore.batchLoading"
            @click="showBatchExceptionDialog"
          >
            批量异常回传
          </el-button>
          <el-button
            type="success"
            :icon="Check"
            :disabled="!receiptStore.hasSelection"
            :loading="receiptStore.batchLoading"
            @click="handleBatchSignComplete"
          >
            批量签收完成
          </el-button>
          <el-button
            type="info"
            :icon="FolderChecked"
            :disabled="!receiptStore.hasSelection"
            :loading="receiptStore.batchLoading"
            @click="handleBatchArchive"
          >
            批量归档
          </el-button>
          <span v-if="receiptStore.hasSelection" class="selection-info">
            已选 {{ receiptStore.selectionCount }} 项
          </span>
        </div>
      </div>
      
      <el-table
        :data="list"
        v-loading="receiptStore.listLoading"
        stripe
        border
        class="receipt-table"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="50" align="center" fixed="left" />
        
        <el-table-column label="领取单号" width="200" fixed="left">
          <template #default="{ row }">
            <el-link
              type="primary"
              :underline="false"
              @click="goDetail(row.id)"
              :class="{ abnormal: row.exceptionTags && row.exceptionTags.length > 0 }"
            >
              <strong>{{ row.receiptNo }}</strong>
              <el-tag
                v-if="row.exceptionTags && row.exceptionTags.length > 0"
                type="danger"
                effect="light"
                size="small"
                style="margin-left: 6px"
              >
                !
              </el-tag>
            </el-link>
          </template>
        </el-table-column>
        
        <el-table-column label="证照信息" min-width="180">
          <template #default="{ row }">
            <div class="multi-line">
              <div><span class="muted">类型：</span>{{ row.certificateType }}</div>
              <div><span class="muted">名称：</span>{{ row.certificateName }}</div>
            </div>
          </template>
        </el-table-column>
        
        <el-table-column label="领取人信息" min-width="240">
          <template #default="{ row }">
            <div class="multi-line">
              <div><span class="muted">姓名：</span>{{ row.receiverName }}</div>
              <div><span class="muted">身份证：</span>{{ row.receiverIdCard }}</div>
              <div><span class="muted">电话：</span>{{ row.receiverPhone }}</div>
            </div>
          </template>
        </el-table-column>
        
        <el-table-column label="优先级" width="100" align="center">
          <template #default="{ row }">
            <el-tag
              :type="PriorityMap[row.priority]?.type"
              effect="light"
              :color="PriorityMap[row.priority]?.color"
              size="small"
            >
              {{ PriorityMap[row.priority]?.label }}
            </el-tag>
          </template>
        </el-table-column>
        
        <el-table-column label="截止时间" width="170">
          <template #default="{ row }">
            <div :class="{ overdue: isOverdue(row.deadline) }">
              {{ formatTime(row.deadline) }}
              <div v-if="isOverdue(row.deadline)" style="color: var(--danger-color); font-size: 12px; margin-top: 2px">
                <el-icon><WarningFilled /></el-icon>
                已逾期
              </div>
            </div>
          </template>
        </el-table-column>
        
        <el-table-column label="责任人" width="110" prop="responsiblePerson" show-overflow-tooltip />
        <el-table-column label="当前处理人" width="110" prop="currentHandler" show-overflow-tooltip />
        
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag
              :type="StatusMap[row.status]?.type"
              effect="light"
              :color="StatusMap[row.status]?.color"
              size="small"
            >
              {{ StatusMap[row.status]?.label }}
            </el-tag>
          </template>
        </el-table-column>
        
        <el-table-column label="异常标签" min-width="160">
          <template #default="{ row }">
            <div v-if="row.exceptionTags && row.exceptionTags.length > 0">
              <el-tag
                v-for="tag in row.exceptionTags"
                :key="tag"
                :type="ExceptionTagMap[tag]?.type"
                effect="light"
                :color="ExceptionTagMap[tag]?.color"
                size="small"
                style="margin-right: 4px; margin-bottom: 2px"
              >
                {{ ExceptionTagMap[tag]?.label }}
              </el-tag>
            </div>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
        
        <el-table-column label="导入批次号" width="150" prop="batchNo" show-overflow-tooltip />
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        
        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              v-if="canHandle(row)"
              type="primary"
              size="small"
              link
              @click="goDetail(row.id)"
            >
              办理
            </el-button>
            <el-button type="primary" size="small" link @click="goDetail(row.id)">
              查看
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      
      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="receiptStore.filters.page"
          v-model:page-size="receiptStore.filters.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @current-change="fetchList"
          @size-change="fetchList"
        />
      </div>
    </div>
    
    <el-dialog
      v-model="batchExceptionVisible"
      title="批量异常回传"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-form :model="batchExceptionForm" label-width="100px">
        <el-form-item label="异常类型" required>
          <el-select v-model="batchExceptionForm.exceptionType" placeholder="请选择异常类型" style="width: 100%">
            <el-option
              v-for="(item, key) in ExceptionTagMap"
              :key="key"
              :label="item.label"
              :value="key"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="退回原因" required>
          <el-input
            v-model="batchExceptionForm.reason"
            type="textarea"
            :rows="4"
            placeholder="请输入退回原因（必填）"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="batchExceptionVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="receiptStore.batchLoading"
          @click="handleBatchExceptionReturn"
        >
          确认提交
        </el-button>
      </template>
    </el-dialog>
    
    <BatchResultDialog
      v-model="resultDialogVisible"
      :results="batchResults"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import {
  Plus, Upload, Warning, Check, FolderChecked, WarningFilled
} from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { useReceiptStore } from '@/stores/receipt'
import ReceiptFilter from '@/components/ReceiptFilter.vue'
import BatchResultDialog from '@/components/BatchResultDialog.vue'
import {
  getReceiptListApi,
  batchExceptionReturnApi,
  batchSignCompleteApi,
  batchArchiveApi,
  type Receipt,
  type BatchOperationResult
} from '@/api/receipt'
import {
  StatusMap, PriorityMap, ExceptionTagMap, Role, ReceiptStatus, ExceptionTag
} from '@/utils/constants'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const receiptStore = useReceiptStore()

const list = ref<Receipt[]>([])
const total = ref(0)

const batchExceptionVisible = ref(false)
const batchExceptionForm = reactive({
  reason: '',
  exceptionType: '' as ExceptionTag
})
const resultDialogVisible = ref(false)
const batchResults = ref<BatchOperationResult[]>([])

onMounted(() => {
  receiptStore.syncFromQuery(route.query as Record<string, any>)
  fetchList()
})

watch(() => route.query, () => {
  receiptStore.syncFromQuery(route.query as Record<string, any>)
  fetchList()
})

async function fetchList() {
  receiptStore.listLoading = true
  try {
    const res = await getReceiptListApi(receiptStore.filters)
    list.value = res.data.list
    total.value = res.data.total
    
    router.replace({
      path: '/receipts',
      query: receiptStore.toQueryParams()
    })
  } catch (e) {
    console.error(e)
    const mockData = generateMockList()
    list.value = mockData.list
    total.value = mockData.total
  } finally {
    receiptStore.listLoading = false
  }
}

function generateMockList() {
  const names = ['张三', '李四', '王五', '赵六', '钱七', '孙八', '周九', '吴十']
  const certTypes = ['居民身份证', '户口簿', '不动产权证', '营业执照', '驾驶证', '出生医学证明', '结婚证', '社保卡']
  const statuses = Object.values(ReceiptStatus)
  const priorities = [Priority.LOW, Priority.MEDIUM, Priority.HIGH, Priority.URGENT] as const
  const exceptionTagOptions = [ExceptionTag.MISSING_MATERIALS, ExceptionTag.TIMEOUT, ExceptionTag.RETURNED_CORRECTION, ExceptionTag.STATUS_CONFLICT, ExceptionTag.OTHER] as const
  const persons = ['clerk01', 'officer01', 'manager01', '张三', '李四', '王五']
  
  const { page, pageSize } = receiptStore.filters
  const totalCount = 237
  
  const listData: Receipt[] = Array.from({ length: pageSize }, (_, i) => {
    const idx = (page - 1) * pageSize + i
    const status = statuses[idx % statuses.length]
    const hasException = idx % 4 === 1 || status === ReceiptStatus.EXCEPTION_RETURN
    const tags = hasException ? [exceptionTagOptions[idx % exceptionTagOptions.length]] : []
    
    return {
      id: `R${100000 + idx}`,
      receiptNo: `LZ${dayjs().format('YYYYMMDD')}${String(20001 + idx).padStart(5, '0')}`,
      certificateType: certTypes[idx % certTypes.length],
      certificateName: certTypes[idx % certTypes.length],
      certificateNo: `CERT${200000 + idx}`,
      receiverName: names[idx % names.length],
      receiverIdCard: '33010219900101' + String(1000 + idx).slice(-4),
      receiverPhone: '138' + String(10000000 + idx * 137).slice(-8),
      receiverAddress: '浙江省杭州市西湖区文三路XX号',
      priority: priorities[idx % priorities.length],
      deadline: dayjs().add(idx % 15 - 5, 'day').format('YYYY-MM-DD HH:mm:ss'),
      responsiblePerson: persons[idx % persons.length],
      currentHandler: persons[(idx + 1) % persons.length],
      status,
      exceptionTags: tags,
      batchNo: idx % 3 === 0 ? '' : `BATCH2024${String(100 + (idx % 20))}`,
      source: idx % 2 === 0 ? '窗口提交' : '批量导入',
      version: (idx % 5) + 1,
      createdAt: dayjs().subtract(idx * 3, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      updatedAt: dayjs().subtract(idx, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      attachments: [],
      processRecords: [],
      exceptions: [],
      auditNotes: []
    }
  })
  
  return { list: listData, total: totalCount }
}

function formatTime(t: string) {
  return dayjs(t).format('YYYY-MM-DD HH:mm')
}

function isOverdue(t: string) {
  return dayjs(t).isBefore(dayjs())
}

function canHandle(row: Receipt) {
  const isApproval = userStore.hasRole(Role.APPROVAL_OFFICER, Role.HALL_MANAGER)
  const isWindow = userStore.hasRole(Role.WINDOW_CLERK)
  const isHandler = row.currentHandler === userStore.userInfo?.username
  const isResponsible = row.responsiblePerson === userStore.userInfo?.username
  
  if (row.status === ReceiptStatus.PENDING_SIGN && (isApproval || isHandler)) return true
  if (row.status === ReceiptStatus.DRAFT && isWindow) return true
  if (row.status === ReceiptStatus.EXCEPTION_RETURN && (isWindow || isResponsible)) return true
  if (row.status === ReceiptStatus.SIGN_COMPLETED && userStore.hasRole(Role.HALL_MANAGER)) return true
  return false
}

function handleReset() {
  router.replace({ path: '/receipts' })
  fetchList()
}

const selectedRows = ref<Receipt[]>([])

function handleSelectionChange(val: Receipt[]) {
  selectedRows.value = val
  receiptStore.setSelection(val.map(r => r.id))
}

function goDetail(id: string) {
  router.push(`/receipts/${id}`)
}

function handleCreate() {
  ElMessage.info('新建领取单功能演示')
}

function showBatchExceptionDialog() {
  if (!receiptStore.hasSelection) {
    ElMessage.warning('请先选择要操作的单据')
    return
  }
  batchExceptionVisible.value = true
  batchExceptionForm.reason = ''
  batchExceptionForm.exceptionType = ExceptionTag.MISSING_MATERIALS
}

async function handleBatchExceptionReturn() {
  if (!batchExceptionForm.reason.trim()) {
    ElMessage.warning('请输入退回原因')
    return
  }
  if (!batchExceptionForm.exceptionType) {
    ElMessage.warning('请选择异常类型')
    return
  }
  
  receiptStore.batchLoading = true
  try {
    const items = selectedRows.value.map(r => ({ id: r.id, version: r.version }))
    const res = await batchExceptionReturnApi(items, batchExceptionForm.reason)
    batchResults.value = res.data.results.map(r => ({
      ...r,
      receiptNo: r.id,
      reason: r.error
    }))
    resultDialogVisible.value = true
    batchExceptionVisible.value = false
    receiptStore.clearSelection()
    fetchList()
    ElMessage.success(`批量操作完成：成功 ${res.data.successCount}，失败 ${res.data.failCount}`)
  } catch (e) {
    console.error(e)
  } finally {
    receiptStore.batchLoading = false
  }
}

async function handleBatchSignComplete() {
  if (!receiptStore.hasSelection) {
    ElMessage.warning('请先选择要操作的单据')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定要批量签收完成选中的 ${receiptStore.selectionCount} 条单据吗？`,
      '批量签收确认',
      { type: 'warning' }
    )
    
    receiptStore.batchLoading = true
    const items = selectedRows.value.map(r => ({ id: r.id, version: r.version }))
    const res = await batchSignCompleteApi(items)
    batchResults.value = res.data.results.map(r => ({
      ...r,
      receiptNo: r.id,
      reason: r.error
    }))
    resultDialogVisible.value = true
    receiptStore.clearSelection()
    fetchList()
    ElMessage.success(`批量操作完成：成功 ${res.data.successCount}，失败 ${res.data.failCount}`)
  } catch (e) {
  } finally {
    receiptStore.batchLoading = false
  }
}

async function handleBatchArchive() {
  if (!receiptStore.hasSelection) {
    ElMessage.warning('请先选择要操作的单据')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定要批量归档选中的 ${receiptStore.selectionCount} 条单据吗？归档后不可修改！`,
      '批量归档确认',
      { type: 'warning' }
    )
    
    receiptStore.batchLoading = true
    const items = selectedRows.value.map(r => ({ id: r.id, version: r.version }))
    const res = await batchArchiveApi(items)
    batchResults.value = res.data.results.map(r => ({
      ...r,
      receiptNo: r.id,
      reason: r.error
    }))
    resultDialogVisible.value = true
    receiptStore.clearSelection()
    fetchList()
    ElMessage.success(`批量操作完成：成功 ${res.data.successCount}，失败 ${res.data.failCount}`)
  } catch (e) {
  } finally {
    receiptStore.batchLoading = false
  }
}
</script>

<style lang="scss" scoped>
.table-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  gap: 12px;
  
  .toolbar-left, .toolbar-right {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }
}

.selection-info {
  color: var(--primary-color);
  font-weight: 500;
  padding-left: 12px;
  border-left: 1px solid var(--border-color);
}

.multi-line {
  font-size: 13px;
  line-height: 1.8;
  
  .muted {
    color: var(--text-secondary);
  }
}

.muted {
  color: var(--text-secondary);
}

.overdue {
  color: var(--danger-color);
  font-weight: 500;
}

.abnormal {
  color: var(--danger-color) !important;
  :deep(strong) {
    color: var(--danger-color);
  }
}

.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
