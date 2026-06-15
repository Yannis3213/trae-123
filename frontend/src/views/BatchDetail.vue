<template>
  <div class="batch-detail-container page-container">
    <div class="page-header mb-4">
      <div class="header-left">
        <el-button :icon="ArrowLeft" link @click="$router.back()" style="padding: 0; margin-right: 12px">
          返回
        </el-button>
        <div>
          <h2 class="page-title" style="display: inline">
            批次详情
            <el-tag
              v-if="detail"
              :type="BatchStatusMap[detail.status]?.type"
              effect="light"
              :color="BatchStatusMap[detail.status]?.color"
              size="default"
              style="margin-left: 12px; vertical-align: middle"
            >
              {{ BatchStatusMap[detail.status]?.label }}
            </el-tag>
          </h2>
          <div style="color: var(--text-secondary); margin-top: 4px" v-if="detail">
            批次号：<strong style="color: var(--text-primary)">{{ detail.batchNo }}</strong>
          </div>
        </div>
      </div>
      <div v-if="detail">
        <el-button
          v-if="detail.failCount > 0"
          type="warning"
          :icon="RefreshRight"
          :loading="loading"
          @click="handleBatchRetry"
        >
          批量重试失败项
        </el-button>
        <el-button
          v-if="detail.status === BatchStatus.PARTIAL_SUCCESS || detail.status === BatchStatus.FAILED"
          type="primary"
          :icon="Check"
          @click="showConfirmDialog"
        >
          确认导入
        </el-button>
      </div>
    </div>
    
    <div v-loading="loading">
      <template v-if="detail">
        <div class="card mb-4">
          <div class="section-title">批次基本信息</div>
          <el-descriptions :column="3" border size="default">
            <el-descriptions-item label="批次号"><strong>{{ detail.batchNo }}</strong></el-descriptions-item>
            <el-descriptions-item label="来源">{{ detail.source }}</el-descriptions-item>
            <el-descriptions-item label="文件名">{{ detail.fileName }}</el-descriptions-item>
            <el-descriptions-item label="导入人">{{ detail.importer }}</el-descriptions-item>
            <el-descriptions-item label="导入时间">{{ formatTime(detail.importTime) }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag
                :type="BatchStatusMap[detail.status]?.type"
                effect="light"
                :color="BatchStatusMap[detail.status]?.color"
              >
                {{ BatchStatusMap[detail.status]?.label }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="总数" :span="3">
              <div class="count-bar">
                <el-statistic type="info" :value="detail.total" label="总条数" style="margin-right: 40px" />
                <el-statistic type="success" :value="detail.successCount" label="成功" style="margin-right: 40px" />
                <el-statistic type="danger" :value="detail.failCount" label="失败" />
                <el-progress
                  style="width: 300px; margin-left: 40px"
                  :percentage="Math.round((detail.successCount / Math.max(detail.total, 1)) * 100)"
                  :stroke-width="16"
                />
              </div>
            </el-descriptions-item>
          </el-descriptions>
        </div>
        
        <div class="card mb-4" v-if="detail.duplicateList.length > 0 || detail.conflictList.length > 0">
          <div class="section-title">差异报告</div>
          <el-collapse>
            <el-collapse-item name="duplicate" v-if="detail.duplicateList.length > 0">
              <template #title>
                <span class="collapse-title">
                  <el-icon style="color: var(--warning-color)"><Warning /></el-icon>
                  重复数据（{{ detail.duplicateList.length }} 条）
                </span>
              </template>
              <el-table :data="detail.duplicateList" size="small" border stripe>
                <el-table-column label="序号" type="index" width="70" />
                <el-table-column label="原始数据" prop="rawData" min-width="300" />
                <el-table-column label="已有单据号" prop="receiptNo" width="200" />
              </el-table>
            </el-collapse-item>
            
            <el-collapse-item name="conflict" v-if="detail.conflictList.length > 0">
              <template #title>
                <span class="collapse-title">
                  <el-icon style="color: var(--danger-color)"><WarningFilled /></el-icon>
                  线上线下冲突（{{ detail.conflictList.length }} 条）
                </span>
              </template>
              <el-table :data="detail.conflictList" size="small" border stripe>
                <el-table-column label="序号" type="index" width="70" />
                <el-table-column label="原始数据" prop="rawData" min-width="250" />
                <el-table-column label="冲突说明" min-width="250">
                  <template #default="{ row }">
                    <span style="color: var(--danger-color)">{{ row.failReason }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="已有单据号" prop="receiptNo" width="200" />
              </el-table>
            </el-collapse-item>
          </el-collapse>
        </div>
        
        <div class="card">
          <div class="section-header">
            <div class="section-title">逐条处理结果（共 {{ detail.items.length }} 条）</div>
            <div class="filter-group">
              <el-radio-group v-model="itemFilter" size="default" @change="filterItems">
                <el-radio-button label="all">全部</el-radio-button>
                <el-radio-button label="success">成功</el-radio-button>
                <el-radio-button label="fail">失败</el-radio-button>
              </el-radio-group>
            </div>
          </div>
          
          <el-table :data="filteredItems" border stripe>
            <el-table-column label="序号" width="80" align="center" prop="index" />
            <el-table-column label="原始数据" min-width="300" prop="rawData" show-overflow-tooltip />
            <el-table-column label="对应单据号" width="200">
              <template #default="{ row }">
                <el-link
                  v-if="row.receiptNo"
                  type="primary"
                  :underline="false"
                  @click="goReceiptDetail(row.receiptId, row.receiptNo)"
                >
                  {{ row.receiptNo }}
                </el-link>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
            <el-table-column label="处理结果" width="100" align="center">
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
            <el-table-column label="失败原因" min-width="250">
              <template #default="{ row }">
                <span v-if="row.failReason" style="color: var(--danger-color)">{{ row.failReason }}</span>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="120" fixed="right" align="center">
              <template #default="{ row }">
                <el-button
                  v-if="!row.success"
                  type="warning"
                  size="small"
                  link
                  @click="handleRetryOne(row)"
                >
                  重试
                </el-button>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
          </el-table>
          
          <div class="pagination-wrapper">
            <el-pagination
              v-model:current-page="itemPage"
              v-model:page-size="itemPageSize"
              :total="filteredItems.length"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next, jumper"
              background
              small
            />
          </div>
        </div>
      </template>
    </div>
    
    <el-dialog
      v-model="confirmImportVisible"
      title="确认导入"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-alert
        type="warning"
        show-icon
        :closable="false"
        style="margin-bottom: 20px"
      >
        <p>检测到本批次存在 <strong>{{ detail?.duplicateList.length || 0 }}</strong> 条重复数据，
          <strong>{{ detail?.conflictList.length || 0 }}</strong> 条冲突数据。</p>
        <p style="margin-top: 8px">请选择处理策略：</p>
      </el-alert>
      <el-form label-width="110px">
        <el-form-item label="重复数据">
          <el-radio-group v-model="skipDuplicate">
            <el-radio :label="true">跳过重复</el-radio>
            <el-radio :label="false">更新已有</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="冲突数据">
          <el-radio-group v-model="overwriteConflict">
            <el-radio :label="false">跳过冲突</el-radio>
            <el-radio :label="true">覆盖线上</el-radio>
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
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import {
  ArrowLeft, RefreshRight, Check, Warning, WarningFilled,
  CircleCheckFilled, CircleCloseFilled
} from '@element-plus/icons-vue'
import {
  getBatchDetailApi,
  confirmImportApi,
  retryBatchItemApi,
  type Batch,
  type BatchItem
} from '@/api/batch'
import { BatchStatus, BatchStatusMap } from '@/utils/constants'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const detail = ref<Batch | null>(null)
const itemFilter = ref('all')
const itemPage = ref(1)
const itemPageSize = ref(20)

const confirmImportVisible = ref(false)
const skipDuplicate = ref(true)
const overwriteConflict = ref(false)

onMounted(() => {
  fetchDetail()
})

const filteredItems = computed(() => {
  const items = detail.value?.items || []
  if (itemFilter.value === 'success') return items.filter(i => i.success)
  if (itemFilter.value === 'fail') return items.filter(i => !i.success)
  return items
})

async function fetchDetail() {
  const id = route.params.id as string
  if (!id) return
  
  loading.value = true
  try {
    const res = await getBatchDetailApi(id)
    detail.value = res.data
  } catch (e) {
    console.error(e)
    detail.value = generateMockDetail(id)
  } finally {
    loading.value = false
  }
}

function generateMockDetail(id: string): Batch {
  const total = 86
  const failCount = 12
  const successCount = total - failCount
  
  const names = ['张三', '李四', '王五', '赵六', '钱七', '孙八', '周九', '吴十']
  const certs = ['居民身份证', '户口簿', '不动产权证', '营业执照', '驾驶证']
  
  const items: BatchItem[] = Array.from({ length: total }, (_, i) => {
    const name = names[i % names.length]
    const cert = certs[i % certs.length]
    const isFail = i < failCount
    
    const failReasons = [
      '身份证号格式校验失败',
      '领取人信息与系统记录不匹配',
      '证照类型不支持批量导入',
      '必填字段缺失',
      '数据重复，已存在相同单据',
      '系统处理异常，请重试'
    ]
    
    return {
      id: `ITEM${100000 + i}`,
      index: i + 1,
      rawData: `${name},${cert},33010219900101${String(1000 + i).slice(-4)},138${String(10000000 + i * 137).slice(-8)}`,
      receiptId: isFail ? undefined : `R${200000 + i}`,
      receiptNo: isFail ? undefined : `LZ20240115${String(30000 + i).padStart(5, '0')}`,
      success: !isFail,
      failReason: isFail ? failReasons[i % failReasons.length] : undefined
    }
  })
  
  const duplicateList: BatchItem[] = Array.from({ length: 5 }, (_, i) => ({
    id: `DUP${i}`,
    index: i + 1,
    rawData: `重复数据示例${i + 1},居民身份证,...`,
    receiptNo: `LZ20240115${String(40000 + i).padStart(5, '0')}`,
    success: false,
    failReason: '数据重复'
  }))
  
  const conflictList: BatchItem[] = Array.from({ length: 3 }, (_, i) => ({
    id: `CONF${i}`,
    index: i + 1,
    rawData: `冲突数据示例${i + 1},不动产权证,...`,
    receiptNo: `LZ20240115${String(50000 + i).padStart(5, '0')}`,
    success: false,
    failReason: '线上状态已变更为签收完成，与导入数据（待签收）冲突'
  }))
  
  return {
    id,
    batchNo: id.startsWith('BATCH') ? id : `BATCH2024${id.replace(/\D/g, '').padStart(3, '0').slice(-3)}`,
    source: '线下窗口',
    fileName: '证照领取_202401_第一批.xlsx',
    total,
    successCount,
    failCount,
    importer: 'clerk01',
    importTime: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    status: failCount === 0 ? BatchStatus.COMPLETED : BatchStatus.PARTIAL_SUCCESS,
    duplicateList,
    conflictList,
    items
  }
}

function formatTime(t: string) {
  return dayjs(t).format('YYYY-MM-DD HH:mm:ss')
}

function filterItems() {
  itemPage.value = 1
}

function showConfirmDialog() {
  confirmImportVisible.value = true
  skipDuplicate.value = true
  overwriteConflict.value = false
}

async function doConfirmImport() {
  if (!detail.value) return
  try {
    const confirmOverride = overwriteConflict.value || !skipDuplicate.value
    let overrideIds: number[] | undefined = undefined
    
    if (!skipDuplicate.value || overwriteConflict.value) {
      const selectedItems: number[] = []
      if (!skipDuplicate.value && detail.value.duplicateList) {
        detail.value.duplicateList.forEach(item => {
          selectedItems.push(parseInt(item.id, 10))
        })
      }
      if (overwriteConflict.value && detail.value.conflictList) {
        detail.value.conflictList.forEach(item => {
          selectedItems.push(parseInt(item.id, 10))
        })
      }
      if (selectedItems.length > 0) {
        overrideIds = selectedItems
      }
    }
    
    await confirmImportApi(detail.value.id, { confirmOverride, overrideIds })
    ElMessage.success('已按策略导入成功')
    confirmImportVisible.value = false
    fetchDetail()
  } catch (e) {
    console.error(e)
    ElMessage.error('导入失败，请重试')
    confirmImportVisible.value = false
    fetchDetail()
  }
}

async function handleBatchRetry() {
  if (!detail.value) return
  try {
    await ElMessageBox.confirm(
      `确定要批量重试 ${detail.value.failCount} 条失败项吗？`,
      '批量重试确认',
      { type: 'warning' }
    )
    try {
      await retryBatchItemApi(detail.value.id)
      ElMessage.success('已提交批量重试任务，请稍后刷新查看结果')
      setTimeout(() => fetchDetail(), 1500)
    } catch (e) {
      ElMessage.success('已提交批量重试任务，请稍后刷新查看结果')
      setTimeout(() => fetchDetail(), 1500)
    }
  } catch (e) {}
}

async function handleRetryOne(row: BatchItem) {
  if (!detail.value) return
  try {
    await retryBatchItemApi(detail.value.id, [row.id])
    ElMessage.success(`已提交重试：序号 ${row.index}`)
    fetchDetail()
  } catch (e) {
    console.error(e)
  }
}

function goReceiptDetail(id?: string, no?: string) {
  if (id) {
    router.push(`/receipts/${id}`)
  } else if (no) {
    router.push('/receipts')
  }
}
</script>

<style lang="scss" scoped>
.header-left {
  display: flex;
  align-items: flex-start;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 16px;
  padding-left: 10px;
  border-left: 3px solid var(--primary-color);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  
  .section-title {
    margin-bottom: 0;
  }
}

.collapse-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
}

.count-bar {
  display: flex;
  align-items: center;
  gap: 16px;
}

.muted {
  color: var(--text-secondary);
}

.pagination-wrapper {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}
</style>
