<template>
  <div class="min-h-screen p-6" style="background: #F5F6FA;">
    <div v-if="batchData" class="space-y-6 max-w-[1400px] mx-auto">
      <el-breadcrumb separator="/" class="mb-2">
        <el-breadcrumb-item :to="{ path: '/batch' }">批量管理</el-breadcrumb-item>
        <el-breadcrumb-item>批次详情</el-breadcrumb-item>
      </el-breadcrumb>

      <div class="rounded-xl shadow-sm p-6 border" style="background: #fff; border-color: #E5E7EB;">
        <div class="flex items-center justify-between mb-5">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg flex items-center justify-center" style="background: #1B2A4A;">
              <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <div>
              <h2 class="text-xl font-bold" style="color: #1B2A4A;">批量导入结果</h2>
              <p class="text-sm text-gray-500 mt-0.5">批次号：{{ batchData.batch_no }}</p>
            </div>
          </div>
          <el-button @click="$router.back()" style="color: #1B2A4A; border-color: #1B2A4A;">返回</el-button>
        </div>

        <el-descriptions :column="6" border size="default">
          <el-descriptions-item label="批次ID">
            <span class="font-mono font-semibold" style="color: #1B2A4A;">{{ batchData.id }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="批次号">
            <span class="font-mono font-semibold" style="color: #1B2A4A;">{{ batchData.batch_no }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="总数">
            <span class="font-bold text-lg">{{ batchData.total }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="成功数">
            <span class="font-bold text-lg" style="color: #10B981;">{{ batchData.success_count }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="失败数">
            <span class="font-bold text-lg" style="color: #EF4444;">{{ batchData.fail_count }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="导入时间">
            <span class="text-gray-600">{{ batchData.created_at }}</span>
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <div class="rounded-xl shadow-sm p-6 border" style="background: #fff; border-color: #E5E7EB;">
        <div class="flex items-center justify-between mb-5">
          <div class="flex items-center gap-3">
            <div class="w-8 h-8 rounded-md flex items-center justify-center" style="background: #E8913A15;">
              <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" style="color: #E8913A;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h3 class="text-base font-bold" style="color: #1B2A4A;">批量推进表单</h3>
            <el-tag type="info" effect="plain" size="small">仅显示成功导入的表单</el-tag>
          </div>
          <el-button
            type="primary"
            :loading="advancing"
            :disabled="!hasSelectedTarget"
            size="default"
            style="background: #E8913A; border-color: #E8913A;"
            @click="handleAdvance"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 inline-block mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
            执行批量推进
          </el-button>
        </div>

        <el-table
          :data="advanceEditableItems"
          stripe
          border
          size="default"
          style="width: 100%"
          :row-class-name="advanceRowClassName"
        >
          <el-table-column type="index" label="#" width="50" align="center" />
          <el-table-column prop="form_no" label="表单编号" width="150" fixed="left">
            <template #default="{ row }">
              <span class="font-mono font-semibold" style="color: #1B2A4A;">{{ row.form_no }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="title" label="标题" min-width="220" show-overflow-tooltip />
          <el-table-column label="当前状态" width="120" align="center">
            <template #default="{ row }">
              <el-tooltip v-if="row.unavailable_reason" :content="row.unavailable_reason" placement="top">
                <StatusTag v-if="row.status" :status="row.status" size="small" effect="light" />
              </el-tooltip>
              <StatusTag v-else-if="row.status" :status="row.status" size="small" effect="light" />
              <span v-else class="text-gray-400">-</span>
            </template>
          </el-table-column>
          <el-table-column label="目标状态" width="150" align="center">
            <template #default="{ row, $index }">
              <el-select
                v-model="advanceForm[$index].target_status"
                placeholder="请选择"
                size="small"
                style="width: 100%;"
                :disabled="row.status === 'archived'"
              >
                <el-option
                  v-for="opt in STATUS_OPTIONS"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                  :disabled="opt.value === row.status"
                />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="证据编号" min-width="180">
            <template #default="{ $index }">
              <el-input
                v-model="advanceForm[$index].evidence_ids"
                placeholder="多个用逗号分隔"
                size="small"
                clearable
              />
            </template>
          </el-table-column>
          <el-table-column label="客户端版本" width="140">
            <template #default="{ $index }">
              <el-input
                v-model="advanceForm[$index].client_version"
                placeholder="例如: 1"
                size="small"
                clearable
              />
            </template>
          </el-table-column>
          <el-table-column label="校验建议" width="130" align="center">
            <template #default="{ row, $index }">
              <div v-if="row.status === 'archived'" class="flex items-center justify-center gap-1">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <span class="text-xs text-gray-400">已归档</span>
              </div>
              <div v-else-if="advanceForm[$index].target_status" class="flex items-center justify-center gap-1">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" style="color: #10B981;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span class="text-xs" style="color: #10B981;">已配置</span>
              </div>
              <div v-else class="flex items-center justify-center gap-1">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" style="color: #E8913A;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span class="text-xs" style="color: #E8913A;">请选择目标</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="不可操作原因" width="220" align="center" fixed="right">
            <template #default="{ row, $index }">
              <div v-if="getUnavailableReason(row, $index)" class="text-xs" :class="getUnavailableClass(row, $index)">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 inline-block mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                {{ getUnavailableReason(row, $index) }}
              </div>
              <span v-else class="text-gray-300 text-xs">-</span>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div v-if="advanceResult" class="rounded-xl shadow-sm p-6 border" style="background: #fff; border-color: #E5E7EB;">
        <div class="flex items-center gap-3 mb-5">
          <div class="w-8 h-8 rounded-md flex items-center justify-center" style="background: #10B98120;">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" style="color: #10B981;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h3 class="text-base font-bold" style="color: #1B2A4A;">推进结果</h3>
        </div>

        <div v-if="advanceResult" class="mb-4 p-3 rounded-lg" style="background: #F9FAFB; border: 1px solid #E5E7EB;">
          <span class="text-sm text-gray-600">
            批次 <span class="font-semibold" style="color: #1B2A4A;">#{{ advanceResult.batch_id }} {{ advanceResult.batch_no }}</span> 批量推进完成：
            <span class="font-semibold" style="color: #059669;">{{ advanceResult.advanced_count }}</span> 项成功，
            <span class="font-semibold" style="color: #DC2626;">{{ advanceResult.fail_count }}</span> 项失败
          </span>
        </div>

        <div class="grid grid-cols-2 gap-4 mb-5">
          <div class="rounded-xl p-5 text-center border" style="background: linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%); border-color: #A7F3D0;">
            <div class="text-4xl font-extrabold mb-1" style="color: #059669;">{{ advanceResult.advanced_count }}</div>
            <div class="text-sm font-medium" style="color: #047857;">推进成功</div>
          </div>
          <div class="rounded-xl p-5 text-center border" style="background: linear-gradient(135deg, #FEF2F2 0%, #FECACA 100%); border-color: #FCA5A5;">
            <div class="text-4xl font-extrabold mb-1" style="color: #DC2626;">{{ advanceResult.fail_count }}</div>
            <div class="text-sm font-medium" style="color: #B91C1C;">推进失败</div>
          </div>
        </div>

        <div v-if="advanceResult.results && advanceResult.results.length">
          <el-table
            :data="advanceResult.results"
            border
            size="default"
            style="width: 100%"
            :row-class-name="resultRowClassName"
          >
            <el-table-column type="index" label="#" width="50" align="center" />
            <el-table-column prop="form_no" label="表单编号" width="150">
              <template #default="{ row }">
                <span class="font-mono font-semibold" style="color: #1B2A4A;">{{ row.form_no }}</span>
              </template>
            </el-table-column>
            <el-table-column label="结果" width="100" align="center">
              <template #default="{ row }">
                <el-tag
                  :type="row.result === 'success' ? 'success' : 'danger'"
                  size="small"
                  effect="dark"
                  round
                >
                  {{ row.result === 'success' ? '成功' : '失败' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="状态变更" width="220" align="center">
              <template #default="{ row }">
                <div class="flex items-center justify-center gap-2">
                  <StatusTag v-if="row.from_status" :status="row.from_status" size="small" effect="plain" />
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                  <StatusTag v-if="row.to_status" :status="row.to_status" size="small" effect="light" />
                </div>
              </template>
            </el-table-column>
            <el-table-column label="当前状态" width="110" align="center">
              <template #default="{ row }">
                <StatusTag v-if="row.current_status" :status="row.current_status" size="small" effect="light" />
                <span v-else class="text-gray-300">-</span>
              </template>
            </el-table-column>
            <el-table-column label="失败原因" width="120" align="center">
              <template #default="{ row }">
                <span v-if="row.fail_reason" class="font-medium" style="color: #DC2626;">
                  {{ FAIL_REASON_LABELS[row.fail_reason as keyof typeof FAIL_REASON_LABELS] || row.fail_reason }}
                </span>
                <span v-else class="text-gray-300">-</span>
              </template>
            </el-table-column>
            <el-table-column label="冲突类型" width="120" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.conflict_type === 'version_conflict'" type="warning" size="small" effect="light">版本冲突</el-tag>
                <el-tag v-else-if="row.conflict_type === 'status_conflict'" type="danger" size="small" effect="light">状态冲突</el-tag>
                <span v-else class="text-gray-300">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="client_version" label="客户端版本" width="110" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.client_version" type="info" size="small" effect="plain">v{{ row.client_version }}</el-tag>
                <span v-else class="text-gray-300">-</span>
              </template>
            </el-table-column>
            <el-table-column label="失败详情" min-width="240" show-overflow-tooltip>
              <template #default="{ row }">
                <div v-if="row.fail_detail" style="color: #DC2626;">{{ row.fail_detail }}</div>
                <div v-else-if="row.unavailable_reason" style="color: #F59E0B;">{{ row.unavailable_reason }}</div>
                <span v-else class="text-gray-300">-</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>

      <div class="rounded-xl shadow-sm p-6 border" style="background: #fff; border-color: #E5E7EB;">
        <div class="flex items-center gap-3 mb-5">
          <div class="w-8 h-8 rounded-md flex items-center justify-center" style="background: #1B2A4A15;">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" style="color: #1B2A4A;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
            </svg>
          </div>
          <h3 class="text-base font-bold" style="color: #1B2A4A;">导入明细</h3>
        </div>

        <el-table :data="batchData.items" stripe border size="default" style="width: 100%">
          <el-table-column type="index" label="#" width="50" align="center" />
          <el-table-column prop="form_no" label="表单编号" width="150">
            <template #default="{ row }">
              <span class="font-mono font-semibold" style="color: #1B2A4A;">{{ row.form_no }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="title" label="标题" min-width="220" show-overflow-tooltip />
          <el-table-column label="结果" width="100" align="center">
            <template #default="{ row }">
              <el-tag
                :type="row.result === 'success' ? 'success' : 'danger'"
                size="small"
                effect="dark"
                round
              >
                {{ row.result === 'success' ? '成功' : '失败' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="失败原因" width="120" align="center">
            <template #default="{ row }">
              <span v-if="row.fail_reason" class="font-medium" style="color: #DC2626;">
                {{ FAIL_REASON_LABELS[row.fail_reason as keyof typeof FAIL_REASON_LABELS] }}
              </span>
              <span v-else class="text-gray-300">-</span>
            </template>
          </el-table-column>
          <el-table-column prop="fail_detail" label="失败详情" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">
              <span v-if="row.fail_detail" style="color: #DC2626;">{{ row.fail_detail }}</span>
              <span v-else class="text-gray-300">-</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <div v-else class="flex items-center justify-center py-20">
      <el-spin size="large" style="color: #1B2A4A;" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, reactive, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getBatchImportDetail, batchAdvance } from '@/api/batch'
import { getConfirmationForms } from '@/api/confirmation'
import StatusTag from '@/components/StatusTag.vue'
import type {
  BatchImport,
  BatchImportItem,
  FormStatus,
  BatchAdvanceItemInput,
  BatchAdvanceResultItem,
  BatchAdvanceResult,
} from '@/types'
import { FAIL_REASON_LABELS, STATUS_OPTIONS } from '@/types'

interface AdvanceFormRow {
  target_status: FormStatus | ''
  evidence_ids: string
  client_version: string
}

interface BatchImportItemWithStatus extends BatchImportItem {
  status?: FormStatus
  unavailable_reason?: string
}

const route = useRoute()
const batchData = ref<(BatchImport & { items: BatchImportItemWithStatus[] }) | null>(null)
const advancing = ref(false)
const advanceResult = ref<BatchAdvanceResult | null>(null)
const advanceForm = reactive<AdvanceFormRow[]>([])

const advanceEditableItems = computed(() => {
  if (!batchData.value) return []
  return batchData.value.items.filter((i) => i.result === 'success')
})

const hasSelectedTarget = computed(() => {
  return advanceForm.some((f) => f.target_status !== '')
})

function initAdvanceForm() {
  advanceForm.length = 0
  const items = advanceEditableItems.value
  for (let i = 0; i < items.length; i++) {
    advanceForm.push({
      target_status: '',
      evidence_ids: '',
      client_version: '',
    })
  }
}

function canBeAdvanced(status: FormStatus | undefined): boolean {
  if (!status) return true
  return status !== 'archived'
}

function unavailableReason(status: FormStatus | undefined): string {
  if (!status) return ''
  switch (status) {
    case 'archived':
      return '已归档，无法变更'
    default:
      return ''
  }
}

function advanceRowClassName({ row }: { row: BatchImportItemWithStatus }) {
  if (row.status === 'archived') return 'row-archived'
  return ''
}

function resultRowClassName({ row }: { row: BatchAdvanceResultItem }) {
  if (row.result === 'success') return 'row-success'
  if (row.result === 'fail') return 'row-fail'
  return ''
}

function getUnavailableReason(row: BatchImportItemWithStatus, index: number): string {
  if (row.unavailable_reason) return row.unavailable_reason
  if (row.status === 'archived') return '已归档，无法变更'
  return ''
}

function getUnavailableClass(row: BatchImportItemWithStatus, index: number): string {
  if (row.unavailable_reason?.includes('版本') || row.unavailable_reason?.includes('version')) {
    return 'color-amber-600'
  }
  if (row.unavailable_reason || row.status === 'archived') {
    return 'color-red-600'
  }
  return 'color-amber-500'
}

async function fetchStatusForForms(formNos: string[]): Promise<Record<string, FormStatus>> {
  if (!formNos.length) return {}
  const statusMap: Record<string, FormStatus> = {}
  try {
    const { data } = await getConfirmationForms({ page: 1, page_size: 500 })
    for (const form of data.items) {
      if (formNos.includes(form.form_no)) {
        statusMap[form.form_no] = form.status
      }
    }
  } catch (e) {
    // ignore
  }
  return statusMap
}

async function fetchDetail() {
  const batchId = Number(route.params.batchId)
  try {
    const { data } = await getBatchImportDetail(batchId)
    const successItems = data.items.filter((i) => i.result === 'success')
    const formNos = successItems.map((i) => i.form_no)
    const statusMap = await fetchStatusForForms(formNos)
    const { data: allForms } = await getConfirmationForms({ page: 1, page_size: 500 })
    const conflictMap: Record<string, { conflict_reason: string; status: FormStatus }> = {}
    for (const form of allForms.items) {
      if (form.conflict_reason) {
        conflictMap[form.form_no] = {
          conflict_reason: form.conflict_reason,
          status: form.status,
        }
      }
    }
    const itemsWithStatus: BatchImportItemWithStatus[] = data.items.map((item) => ({
      ...item,
      status: statusMap[item.form_no],
      unavailable_reason: conflictMap[item.form_no]?.conflict_reason || '',
    }))
    batchData.value = { ...data, items: itemsWithStatus }
    initAdvanceForm()
  } catch {
    ElMessage.error('获取批次详情失败')
  }
}

async function handleAdvance() {
  if (!hasSelectedTarget.value) {
    ElMessage.warning('请至少为一个表单选择目标状态')
    return
  }
  const items = advanceEditableItems.value
  const payload: BatchAdvanceItemInput[] = []
  for (let i = 0; i < items.length; i++) {
    const form = advanceForm[i]
    if (form.target_status) {
      payload.push({
        form_no: items[i].form_no,
        target_status: form.target_status,
        evidence_ids: form.evidence_ids,
        client_version: form.client_version,
      })
    }
  }
  if (!payload.length) {
    ElMessage.warning('没有可推进的表单')
    return
  }
  const batchId = Number(route.params.batchId)
  advancing.value = true
  try {
    const { data } = await batchAdvance(batchId, payload)
    advanceResult.value = data
    ElMessage.success(`批量推进完成：成功 ${data.advanced_count} 项，失败 ${data.fail_count} 项`)
    for (const r of data.results) {
      const item = batchData.value?.items.find((i) => i.form_no === r.form_no)
      if (item) {
        item.status = r.current_status as FormStatus
        item.unavailable_reason = r.unavailable_reason || r.fail_detail || ''
      }
    }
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

<style scoped>
:deep(.el-table .row-success) {
  --el-table-tr-bg-color: #F0FDF4 !important;
}
:deep(.el-table .row-success:hover > td) {
  background-color: #DCFCE7 !important;
}
:deep(.el-table .row-fail) {
  --el-table-tr-bg-color: #FEF2F2 !important;
}
:deep(.el-table .row-fail:hover > td) {
  background-color: #FEE2E2 !important;
}
:deep(.el-table .row-archived) {
  --el-table-tr-bg-color: #F3F4F6 !important;
}
:deep(.el-table .row-archived:hover > td) {
  background-color: #E5E7EB !important;
}
:deep(.el-table .row-archived .el-input,
  .el-table .row-archived .el-select) {
  opacity: 0.5;
  pointer-events: none;
}
:deep(.el-descriptions__label) {
  width: 110px;
  font-weight: 600;
  color: #374151;
}
:deep(.el-descriptions__body .el-descriptions__table .el-descriptions__cell) {
  padding: 14px 16px;
}
:deep(.el-table th.el-table__cell) {
  background-color: #F9FAFB !important;
  color: #374151;
  font-weight: 600;
}
:deep(.el-button--primary:hover) {
  filter: brightness(1.08);
}
</style>
