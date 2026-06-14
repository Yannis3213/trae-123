<template>
  <div class="page-container">
    <div class="card mb-20">
      <el-row :gutter="20">
        <el-col :span="6">
          <el-statistic title="待核验" :value="stats.pending_verify" />
        </el-col>
        <el-col :span="6">
          <el-statistic title="核验失败" :value="stats.verify_failed">
            <template #suffix><span class="text-orange">需补正</span></template>
          </el-statistic>
        </el-col>
        <el-col :span="6">
          <el-statistic title="核验完成" :value="stats.verify_done">
            <template #suffix><span class="text-green">已通过</span></template>
          </el-statistic>
        </el-col>
        <el-col :span="6">
          <el-statistic title="总数" :value="stats.total" />
        </el-col>
      </el-row>
    </div>

    <div class="card mb-20">
      <el-form :inline="true" :model="filter">
        <el-form-item label="状态">
          <el-select v-model="filter.status" clearable placeholder="全部">
            <el-option label="待核验" value="pending_verify" />
            <el-option label="核验失败" value="verify_failed" />
            <el-option label="核验完成" value="verify_done" />
          </el-select>
        </el-form-item>
        <el-form-item label="仅我的">
          <el-switch v-model="filter.mine" />
        </el-form-item>
        <el-form-item label="仅逾期">
          <el-switch v-model="filter.overdue" />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input v-model="filter.keyword" placeholder="编号/标题/客户" clearable style="width: 220px;" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="loadList">查询</el-button>
          <el-button @click="resetFilter">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <div class="card">
      <div class="flex justify-between mb-10">
        <div>
          <el-button type="primary" size="small" @click="batchDialog = true" :disabled="selected.length === 0">批量处理（{{ selected.length }}）</el-button>
          <el-button size="small" @click="loadList">刷新</el-button>
        </div>
      </div>

      <el-table :data="list" @selection-change="selected = $event" v-loading="loading" border stripe>
        <el-table-column type="selection" width="45" />
        <el-table-column label="编号" prop="code" width="200">
          <template #default="{ row }">
            <el-link type="primary" @click="goDetail(row.id)">{{ row.code }}</el-link>
          </template>
        </el-table-column>
        <el-table-column label="标题" prop="title" min-width="220" show-overflow-tooltip />
        <el-table-column label="客户" prop="customer_name" width="140" />
        <el-table-column label="产品线" prop="product_line" width="120" />
        <el-table-column label="需求反馈" width="100">
          <template #default="{ row }">
            <el-tag :type="row.feedback_status === 'done' ? 'success' : 'info'" size="small">
              {{ row.feedback_status === 'done' ? '已完成' : '缺项' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="产品评审" width="100">
          <template #default="{ row }">
            <el-tag :type="row.review_status === 'done' ? 'success' : 'info'" size="small">
              {{ row.review_status === 'done' ? '已完成' : '缺项' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="发布回访" width="100">
          <template #default="{ row }">
            <el-tag :type="row.visit_status === 'done' ? 'success' : 'info'" size="small">
              {{ row.visit_status === 'done' ? '已完成' : '缺项' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="当前处理角色" width="130">
          <template #default="{ row }">
            {{ roleLabel(row.current_role) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
            <el-tag v-if="row.is_overdue" type="danger" size="small" style="margin-left: 4px;">逾期</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="截止日期" prop="deadline" width="110" />
        <el-table-column label="版本" prop="version" width="70" />
        <el-table-column label="异常原因" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.exception_reason" class="text-red">{{ row.exception_reason }}</span>
            <span v-else class="text-gray">-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="goDetail(row.id)">办理</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="mt-20 flex justify-between items-center">
        <span class="text-gray">共 {{ total }} 条</span>
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="loadList"
          @current-change="loadList"
        />
      </div>
    </div>

    <el-dialog v-model="batchDialog" title="批量处理" width="520px">
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom: 16px;">
        系统将按当前角色权限逐条校验，允许部分成功，失败原因将逐条返回。
      </el-alert>
      <el-form label-width="90px">
        <el-form-item label="操作类型">
          <el-select v-model="batchForm.action" style="width: 100%;">
            <el-option label="提交给下一角色（流转）" value="submit" />
            <el-option label="通过到下一角色" value="pass" />
            <el-option v-if="authStore.role === 'leader'" label="核验完成" value="complete" />
            <el-option label="退回补正" value="reject" />
          </el-select>
        </el-form-item>
        <el-form-item label="处理意见">
          <el-input v-model="batchForm.opinion" type="textarea" :rows="3" placeholder="可选" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="batchDialog = false">取消</el-button>
        <el-button type="primary" :loading="batchLoading" @click="doBatchAction">执行批量处理</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="batchResultDialog" title="批量处理结果" width="780px">
      <div class="mb-10">
        <div>
          批次号：<el-tag type="info">{{ batchResult.batch_no }}</el-tag>
          共 {{ batchResult.total }} 条，
          成功 <span class="text-green">{{ batchResult.success }}</span> 条，
          失败 <span class="text-red">{{ batchResult.failed }}</span> 条
        </div>
      </div>

      <el-tabs>
        <el-tab-pane label="逐条结果">
          <el-table :data="batchResult.results" size="small" border max-height="320">
            <el-table-column label="行号" width="60" type="index" />
            <el-table-column label="编号" width="190">
              <template #default="{ row }">
                <span v-if="row.code">{{ row.code }}</span>
                <span v-else class="text-gray">（无效ID）</span>
              </template>
            </el-table-column>
            <el-table-column label="结果" width="80">
              <template #default="{ row }">
                <el-tag :type="row.success ? 'success' : 'danger'">{{ row.success ? '成功' : '失败' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="失败类型" width="130">
              <template #default="{ row }">
                <el-tag v-if="!row.success" size="small" :type="errorTagType(row.error_type)">
                  {{ errorTypeLabel(row.error_type) }}
                </el-tag>
                <span v-else class="text-gray">-</span>
              </template>
            </el-table-column>
            <el-table-column label="失败原因" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">
                <span v-if="row.reason" class="text-red">{{ row.reason }}</span>
                <span v-else class="text-gray">-</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane :label="`失败明细（${batchFailItems.length}）`" v-if="batchFailItems.length > 0">
          <el-alert type="warning" :closable="false" show-icon style="margin-bottom: 12px;">
            以下失败项已持久化到 SQLite batch_fail_items 表，不依赖有效单据外键。标记"可重试"的项表示对应单据仍存在于系统中。
          </el-alert>
          <el-table :data="batchFailItems" size="small" border max-height="320">
            <el-table-column label="行号" width="60" type="index" />
            <el-table-column label="单据编号" prop="ticket_code" width="190">
              <template #default="{ row }">
                <span v-if="row.ticket_code">{{ row.ticket_code }}</span>
                <span v-else class="text-gray">（无效ID）</span>
              </template>
            </el-table-column>
            <el-table-column label="失败类型" width="130">
              <template #default="{ row }">
                <el-tag size="small" :type="errorTagType(row.error_type)">{{ errorTypeLabel(row.error_type) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="失败原因" prop="reason" min-width="240" show-overflow-tooltip />
            <el-table-column label="可重试" width="90">
              <template #default="{ row }">
                <el-tag v-if="row.is_valid_ticket" type="success" size="small">是</el-tag>
                <el-tag v-else type="info" size="small">否</el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>

      <template #footer>
        <el-button @click="batchResultDialog = false">关闭</el-button>
        <el-button
          v-if="retryableIds.length > 0"
          type="warning"
          @click="retryFailedItems"
        >
          只带可重试失败项重新发起（{{ retryableIds.length }} 条）
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, computed, onMounted } from 'vue'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ middleware: 'auth' })

const { $api } = useNuxtApp()
const authStore = useAuthStore()

const list = ref<any[]>([])
const stats = ref<any>({ pending_verify: 0, verify_failed: 0, verify_done: 0, total: 0 })
const total = ref(0)
const loading = ref(false)
const page = ref(1)
const pageSize = ref(20)
const selected = ref<any[]>([])

const filter = reactive({ status: '', mine: true, overdue: false, keyword: '' })

const batchDialog = ref(false)
const batchLoading = ref(false)
const batchForm = reactive({ action: 'submit', opinion: '' })
const batchResultDialog = ref(false)
const batchResult = ref<any>({ batch_no: '', total: 0, success: 0, failed: 0, results: [], fail_items: [] })

const batchFailItems = computed(() => batchResult.value.fail_items || [])
const retryableIds = computed(() => {
  return (batchResult.value.fail_items || [])
    .filter((fi: any) => fi.is_valid_ticket && fi.ticket_id)
    .map((fi: any) => fi.ticket_id)
})

const errorTypeLabel = (t: string) => ({
  empty: '空单据',
  permission: '越权',
  missing_evidence: '缺证据',
  status_conflict: '状态冲突',
  version_conflict: '版本冲突',
  missing_param: '缺参数',
  exception: '系统异常'
} as Record<string, string>)[t] || t || '异常'

const errorTagType = (t: string) => ({
  empty: 'info',
  permission: 'danger',
  missing_evidence: 'warning',
  status_conflict: 'danger',
  version_conflict: 'danger',
  missing_param: 'warning',
  exception: 'danger'
} as Record<string, string>)[t] || 'danger'

const statusLabel = (s: string) => ({ pending_verify: '待核验', verify_failed: '核验失败', verify_done: '核验完成' }[s] || s)
const statusType = (s: string) => ({ pending_verify: 'warning', verify_failed: 'danger', verify_done: 'success' }[s] || 'info') as any
const roleLabel = (r: string) => ({ csm: '客户成功经理', consultant: '交付顾问', leader: '客户成功负责人' }[r] || '-')

const loadList = async () => {
  loading.value = true
  try {
    const params: any = { page: page.value, pageSize: pageSize.value }
    if (filter.status) params.status = filter.status
    if (filter.keyword) params.keyword = filter.keyword
    if (filter.mine) params.role = 'mine'
    if (filter.overdue) params.is_overdue = 1
    const { data } = await $api.get('/tickets', { params })
    list.value = data.data.list
    total.value = data.data.total
    stats.value = data.data.stats
  } finally {
    loading.value = false
  }
}

const resetFilter = () => {
  filter.status = ''
  filter.mine = true
  filter.overdue = false
  filter.keyword = ''
  page.value = 1
  loadList()
}

const goDetail = (id: string) => navigateTo(`/ticket/${id}`)

const doBatchAction = async () => {
  batchLoading.value = true
  try {
    const { data } = await $api.post('/tickets/batch-action', {
      ids: selected.value.map(i => i.id),
      action: batchForm.action,
      opinion: batchForm.opinion
    })
    batchResult.value = data.data
    batchDialog.value = false
    batchResultDialog.value = true
    loadList()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '批量处理失败')
  } finally {
    batchLoading.value = false
  }
}

const retryFailedItems = async () => {
  if (retryableIds.value.length === 0) {
    ElMessage.warning('没有可重试的有效单据')
    return
  }
  batchLoading.value = true
  try {
    const { data } = await $api.post('/tickets/batch-action', {
      ids: retryableIds.value,
      action: batchForm.action,
      opinion: batchForm.opinion
    })
    batchResult.value = data.data
    batchResultDialog.value = true
    loadList()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '重试失败')
  } finally {
    batchLoading.value = false
  }
}

onMounted(loadList)
</script>
