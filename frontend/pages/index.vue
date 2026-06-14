<template>
  <div>
    <div class="actions-bar">
      <div class="filter-bar">
        <select v-model="filters.status" @change="loadData">
          <option value="">全部状态</option>
          <option value="pending_correction">待补正</option>
          <option value="under_review">复核中</option>
          <option value="completed">办结</option>
        </select>
        <input v-model="filters.borrower_name" placeholder="借款人" @keyup.enter="loadData" />
        <input v-model="filters.application_no" placeholder="申请编号" @keyup.enter="loadData" />
        <input v-model="filters.loan_contract_no" placeholder="合同编号" @keyup.enter="loadData" />
        <button class="btn btn-outline btn-sm" @click="loadData">搜索</button>
        <button class="btn btn-outline btn-sm" @click="loadData; loadQueueSummary()">刷新队列</button>
      </div>
      <button class="btn btn-primary" @click="showCreateModal = true" v-if="canCreate">新建申请</button>
    </div>

    <div v-if="auth.user" class="card">
      <div class="tabs queue-tabs">
        <div class="tab" :class="{ active: activeQueue === 'my_todo' }" @click="switchQueue('my_todo')">
          我的待办
          <span v-if="queueSummary.my_todo > 0" class="tab-badge badge-primary">{{ queueSummary.my_todo }}</span>
        </div>
        <div class="tab" :class="{ active: activeQueue === 'role_todo' }" @click="switchQueue('role_todo')">
          岗位队列
          <span v-if="queueSummary.role_todo > 0" class="tab-badge badge-blue">{{ queueSummary.role_todo }}</span>
        </div>
        <div class="tab" :class="{ active: activeQueue === 'all' }" @click="switchQueue('all')">
          全部申请
        </div>
        <div class="tab" :class="{ active: activeQueue === 'my_done' }" @click="switchQueue('my_done')">
          已办结
        </div>
        <div class="tab" :class="{ active: activeQueue === 'overdue' }" @click="switchQueue('overdue')">
          超时队列
          <span v-if="queueSummary.overdue > 0" class="tab-badge badge-danger">{{ queueSummary.overdue }}</span>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:40px"><input type="checkbox" v-model="selectAll" @change="toggleSelectAll" /></th>
              <th>申请编号</th>
              <th>借款人</th>
              <th>合同号/金额</th>
              <th>展期</th>
              <th>状态</th>
              <th>标签</th>
              <th>处理人</th>
              <th>时限</th>
              <th>可办动作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="app in applications" :key="app.id" :class="{ 'row-overdue': app.is_overdue }">
              <td><input type="checkbox" :value="app.id" v-model="selectedIds" /></td>
              <td>
                <NuxtLink :to="`/application/${app.id}`" class="link">{{ app.application_no }}</NuxtLink>
              </td>
              <td>{{ app.borrower_name }}</td>
              <td>
                <div class="cell-line">{{ app.loan_contract_no || '-' }}</div>
                <div class="cell-sub">{{ formatAmount(app.original_loan_amount) }}</div>
              </td>
              <td>{{ app.extension_months }}个月</td>
              <td><span :class="statusBadge(app.status)">{{ app.status_display }}</span></td>
              <td>
                <div class="tag-row">
                  <span v-if="app.is_overdue" class="tag tag-danger" :title="`已逾期${app.overdue_days}天`">
                    超时{{ app.overdue_days }}天
                  </span>
                  <span v-if="app.has_conflict" class="tag tag-warning" title="存在线上线下台账冲突">
                    台账冲突
                  </span>
                  <span v-if="app.unresolved_exceptions > 0" class="tag tag-material" :title="`${app.unresolved_exceptions}个未解决异常`">
                    {{ app.unresolved_exceptions }}个异常
                  </span>
                  <span v-if="!app.is_overdue && !app.has_conflict && app.unresolved_exceptions === 0" class="tag tag-ok">
                    正常
                  </span>
                </div>
              </td>
              <td>
                <div class="cell-line">{{ app.current_handler_name || '-' }}</div>
                <div class="cell-sub">创建: {{ app.created_by_name || '-' }}</div>
              </td>
              <td>
                <div class="cell-line" v-if="app.deadline_correction && app.status==='pending_correction'"
                     :class="{'text-danger': app.is_overdue}">
                  补正{{ relativeTime(app.deadline_correction) }}
                </div>
                <div class="cell-line" v-else-if="app.deadline_review && app.status==='under_review'"
                     :class="{'text-danger': app.is_overdue}">
                  审核{{ relativeTime(app.deadline_review) }}
                </div>
                <div class="cell-line" v-else-if="app.completed_at">
                  办结@{{ shortDate(app.completed_at) }}
                </div>
                <div class="cell-line" v-else>-</div>
              </td>
              <td>
                <div class="action-row">
                  <NuxtLink :to="`/application/${app.id}`" class="btn btn-outline btn-xs">详情</NuxtLink>
                  <button v-for="act in (app.available_actions || []).slice(0, 2)" :key="act.action"
                          class="btn btn-xs"
                          :class="act.action === 'approve' || act.action === 'submit' ? 'btn-primary' : 'btn-outline'"
                          @click.stop="quickAction(app, act)">
                    {{ act.label }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="applications.length === 0" class="empty-state">暂无数据</div>
      </div>

      <div class="pagination" v-if="totalPages > 1">
        <button :disabled="page <= 1" @click="page--; loadData()">上一页</button>
        <button v-for="p in displayPages" :key="p" :class="{ active: p === page }" @click="page = p; loadData()">{{ p }}</button>
        <button :disabled="page >= totalPages" @click="page++; loadData()">下一页</button>
        <span style="margin-left:12px;font-size:13px;color:var(--gray-500)">共 {{ total }} 条</span>
      </div>
    </div>

    <div v-if="selectedIds.length > 0" class="batch-bar card">
      <span>已选择 <b>{{ selectedIds.length }}</b> 条，
        可办动作：<b>{{ currentRoleBatchLabel }}</b></span>
      <button class="btn btn-outline btn-sm" @click="selectedIds = []">取消选择</button>
      <button class="btn btn-primary btn-sm" @click="showBatchModal = true">批量处理</button>
    </div>

    <div v-if="showCreateModal" class="modal-overlay" @click.self="showCreateModal = false">
      <div class="modal-content">
        <h3>新建展期申请</h3>
        <div v-if="createError" class="alert alert-error">{{ createError }}</div>
        <div class="form-row">
          <div class="form-group"><label>借款人名称</label><input v-model="createForm.borrower_name" /></div>
          <div class="form-group"><label>借款人证件号</label><input v-model="createForm.borrower_id_no" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>贷款合同号</label><input v-model="createForm.loan_contract_no" /></div>
          <div class="form-group"><label>原贷款金额</label><input v-model.number="createForm.original_loan_amount" type="number" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>原到期日</label><input v-model="createForm.original_maturity_date" type="date" /></div>
          <div class="form-group"><label>展期月数</label><input v-model.number="createForm.extension_months" type="number" /></div>
        </div>
        <div class="form-group"><label>展期原因</label><textarea v-model="createForm.extension_reason" rows="2"></textarea></div>
        <div class="form-group"><label>还款计划</label><textarea v-model="createForm.repayment_plan" rows="2"></textarea></div>
        <div class="form-group"><label>离线台账引用</label><input v-model="createForm.offline_ledger_ref" /></div>
        <div style="display:flex;gap:12px;justify-content:flex-end;margin-top:20px">
          <button class="btn btn-outline" @click="showCreateModal = false">取消</button>
          <button class="btn btn-primary" @click="handleCreate" :disabled="createLoading">{{ createLoading ? '创建中...' : '创建' }}</button>
        </div>
      </div>
    </div>

    <div v-if="showBatchModal" class="modal-overlay" @click.self="closeBatchModal">
      <div class="modal-content modal-lg">
        <h3>批量处理 (已选 {{ selectedIds.length }} 条)</h3>
        <div v-if="batchError" class="alert alert-error">{{ batchError }}</div>
        <div class="form-row">
          <div class="form-group">
            <label>操作类型</label>
            <select v-model="batchAction" @change="batchPrecheckResult = null; batchResults = []">
              <option v-for="a in availableBatchActions" :key="a.value" :value="a.value">{{ a.label }}</option>
            </select>
          </div>
          <div class="form-group" style="flex:0 0 auto">
            <label>&nbsp;</label>
            <button class="btn btn-outline btn-sm" @click="runPrecheck" :disabled="batchPrecheckLoading || batchExecuteLoading">
              {{ batchPrecheckLoading ? '预检中...' : '先预检' }}
            </button>
          </div>
        </div>
        <div class="form-group"><label>备注</label><textarea v-model="batchRemark" rows="2"></textarea></div>

        <div v-if="batchPrecheckResult" class="precheck-wrap">
          <h4>6 维预检结果
            <span class="precheck-summary">
              <span class="text-success">{{ batchPrecheckResult.can_process_count }} 笔可办</span>
              <span class="text-danger">{{ batchPrecheckResult.cannot_process_count }} 笔需处理</span>
            </span>
          </h4>
          <div class="precheck-list">
            <div v-for="item in (batchPrecheckResult.items || [])" :key="item.application_id"
                 class="precheck-item" :class="{'item-fail': !item.can_process, 'item-ok': item.can_process}">
              <div class="precheck-head">
                <b>{{ item.application_no }}</b> - {{ item.borrower_name }}
                <span :class="item.can_process ? 'badge badge-completed' : 'badge badge-pending'" style="margin-left:8px">
                  {{ item.can_process ? '可办理' : '需处理' }}
                </span>
              </div>
              <div class="precheck-checks">
                <span :class="['check-pill', item.handler ? 'ok' : 'fail']">处理人{{ item.handler ? '✓' : '✗' }}</span>
                <span :class="['check-pill', item.status ? 'ok' : 'fail']">状态{{ item.status ? '✓' : '✗' }}</span>
                <span :class="['check-pill', item.version ? 'ok' : 'fail']">版本{{ item.version ? '✓' : '✗' }}</span>
                <span :class="['check-pill', item.evidence ? 'ok' : 'fail']">证据{{ item.evidence ? '✓' : '✗' }}</span>
                <span :class="['check-pill', item.time_limit ? 'ok' : 'fail']">时限{{ item.time_limit ? '✓' : '✗' }}</span>
                <span :class="['check-pill', item.ledger ? 'ok' : 'fail']">台账{{ item.ledger ? '✓' : '✗' }}</span>
              </div>
              <div v-if="(item.material_errors || []).length" class="err-group err-material">
                <span class="err-label">材料:</span>
                <span v-for="(e, i) in item.material_errors" :key="i" class="err-line">{{ e.detail || e }}</span>
              </div>
              <div v-if="(item.permission_errors || []).length" class="err-group err-permission">
                <span class="err-label">权限:</span>
                <span v-for="(e, i) in item.permission_errors" :key="i" class="err-line">{{ e.detail || e }}</span>
              </div>
              <div v-if="(item.time_limit_errors || []).length" class="err-group err-timelimit">
                <span class="err-label">时限:</span>
                <span v-for="(e, i) in item.time_limit_errors" :key="i" class="err-line">{{ e.detail || e }}</span>
              </div>
              <div v-if="(item.status_errors || []).length" class="err-group err-status">
                <span class="err-label">状态:</span>
                <span v-for="(e, i) in item.status_errors" :key="i" class="err-line">{{ e.detail || e }}</span>
              </div>
            </div>
          </div>
        </div>

        <div style="display:flex;gap:12px;justify-content:flex-end;margin-top:20px">
          <button class="btn btn-outline" @click="closeBatchModal">取消</button>
          <button class="btn btn-primary" @click="handleBatch"
                  :disabled="batchExecuteLoading">
            {{ batchExecuteLoading ? '执行中...' : `执行 (${batchPrecheckResult?.can_process_count || selectedIds.length}笔)` }}
          </button>
        </div>

        <div v-if="batchResults.length > 0" class="result-wrap" style="margin-top:20px">
          <h4>执行结果</h4>
          <div class="result-list">
            <div v-for="r in batchResults" :key="r.id" class="result-item" :class="r.success ? 'ok' : 'fail'">
              <div class="result-head">
                <b>{{ r.application_no || '-' }}</b>
                <span v-if="r.action" class="pill pill-mini pill-blue">{{ actionLabel(r.action) || r.action }}</span>
                <span v-if="r.retry_of_id" class="pill pill-mini pill-warning">🔁 重试 #{{ r.retry_of_id }}</span>
                <span :class="r.success ? 'badge badge-completed' : 'badge badge-pending'">{{ r.success ? '成功' : '失败' }}</span>
                <span v-if="r.version_before !== r.version_after" class="pill-mini">
                  v{{ r.version_before }}→v{{ r.version_after }}
                </span>
                <a v-if="r.processing_record_id" :href="`/application/${r.application_id}#tab-records`" class="link-sm" target="_blank">📋 处理记录</a>
              </div>
              <div v-if="r.submitted_version || r.submitted_status || r.actual_version || r.actual_status" class="snap-bar">
                <span class="snap-label">📸 快照</span>
                <span class="snap-kv" :class="{'snap-diff': r.submitted_version && r.actual_version && r.submitted_version !== r.actual_version}">
                  页面 v{{ r.submitted_version || '?' }}
                  <template v-if="r.actual_version"> → 实际 v{{ r.actual_version }}</template>
                </span>
                <span class="snap-kv" :class="{'snap-diff': r.submitted_status && r.actual_status && r.submitted_status !== r.actual_status}">
                  页面「{{ r.submitted_status || '?' }}」
                  <template v-if="r.actual_status"> → 实际「{{ r.actual_status }}」</template>
                </span>
                <span v-if="(r.submitted_version && r.actual_version && r.submitted_version !== r.actual_version) || (r.submitted_status && r.actual_status && r.submitted_status !== r.actual_status)" class="pill pill-mini pill-danger snap-conflict">⚠️ 版本/状态冲突</span>
              </div>
              <template v-if="!r.success">
                <div v-if="(r.material_errors || []).length" class="err-group err-material">
                  <span class="err-label">材料:</span>
                  <span v-for="(e, i) in r.material_errors" :key="i" class="err-line">{{ e.detail || e }}</span>
                </div>
                <div v-if="(r.permission_errors || []).length" class="err-group err-permission">
                  <span class="err-label">权限:</span>
                  <span v-for="(e, i) in r.permission_errors" :key="i" class="err-line">{{ e.detail || e }}</span>
                </div>
                <div v-if="(r.time_limit_errors || []).length" class="err-group err-timelimit">
                  <span class="err-label">时限:</span>
                  <span v-for="(e, i) in r.time_limit_errors" :key="i" class="err-line">{{ e.detail || e }}</span>
                </div>
                <div v-if="(r.status_errors || []).length" class="err-group err-status">
                  <span class="err-label">状态:</span>
                  <span v-for="(e, i) in r.status_errors" :key="i" class="err-line">{{ e.detail || e }}</span>
                </div>
                <div v-if="r.error_detail && !hasAnyErrorArray(r)" class="err-group err-status">
                  <span class="err-line">{{ r.error_detail }}</span>
                </div>
                <button v-if="r.id && !r.success" class="btn btn-xs btn-outline" style="margin-top:6px"
                        @click="handleRetry(r)">
                  重试该条
                </button>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const auth = useAuth()
const api = useApi()
const router = useRouter()

const applications = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const activeQueue = ref('my_todo')
const selectAll = ref(false)
const selectedIds = ref<number[]>([])
const queueSummary = reactive({ my_todo: 0, my_done: 0, role_todo: 0, overdue: 0 })

const actionLabel = (a: string) => {
  const map: Record<string, string> = { submit: '提交', correct: '补正', review: '审核', approve: '复核', reject: '驳回', return_correction: '退回补正' }
  return map[a] || a
}

const filters = reactive({
  status: '',
  borrower_name: '',
  application_no: '',
  loan_contract_no: '',
})

const showCreateModal = ref(false)
const createLoading = ref(false)
const createError = ref('')
const createForm = reactive({
  borrower_name: '', borrower_id_no: '', loan_contract_no: '',
  original_loan_amount: 0, original_maturity_date: '', extension_months: 0,
  extension_reason: '', repayment_plan: '', offline_ledger_ref: '',
})

const showBatchModal = ref(false)
const batchLoading = ref(false)
const batchError = ref('')
const batchAction = ref('submit')
const batchRemark = ref('')
const batchResults = ref<any[]>([])
const batchPrecheckResult = ref<any>(null)
const batchPrecheckLoading = ref(false)
const batchExecuteLoading = ref(false)

const canCreate = computed(() => ['credit_officer', 'review_supervisor'].includes(auth.value.user?.role))

const currentRoleBatchLabel = computed(() => {
  const a = availableBatchActions.value.find(x => x.value === batchAction.value)
  return a?.label || '-'
})

const availableBatchActions = computed(() => {
  const role = auth.value.user?.role
  if (role === 'credit_officer') return [{ value: 'submit', label: '批量提交' }, { value: 'correct', label: '批量补正' }]
  if (role === 'review_supervisor') return [{ value: 'review', label: '批量审核' }, { value: 'return_correction', label: '批量退回补正' }]
  if (role === 'review_manager') return [{ value: 'approve', label: '批量复核通过' }, { value: 'reject', label: '批量驳回' }, { value: 'return_correction', label: '批量退回补正' }]
  return []
})

const totalPages = computed(() => Math.ceil(total.value / pageSize.value))
const displayPages = computed(() => {
  const pages: number[] = []
  const start = Math.max(1, page.value - 2)
  const end = Math.min(totalPages.value, page.value + 2)
  for (let i = start; i <= end; i++) pages.push(i)
  return pages
})

const statusBadge = (status: string) => {
  if (status === 'pending_correction') return 'badge badge-pending'
  if (status === 'under_review') return 'badge badge-review'
  if (status === 'completed') return 'badge badge-completed'
  return 'badge'
}

const formatAmount = (amount: number) => new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 }).format(amount || 0)

const switchQueue = (q: string) => {
  activeQueue.value = q
  page.value = 1
  loadData()
}

const toggleSelectAll = () => {
  selectedIds.value = selectAll.value ? applications.value.map(a => a.id) : []
}

const loadQueueSummary = async () => {
  const { data } = await api.queueSummary()
  if (data) Object.assign(queueSummary, data)
}

const loadData = async () => {
  const params: any = { page: page.value, page_size: pageSize.value }
  if (filters.status) params.status = filters.status
  if (filters.borrower_name) params.borrower_name = filters.borrower_name
  if (filters.application_no) params.application_no = filters.application_no
  if (filters.loan_contract_no) params.loan_contract_no = filters.loan_contract_no
  if (activeQueue.value !== 'all') params.queue = activeQueue.value
  const { data, error } = await api.listApplications(params)
  if (data) {
    applications.value = data.items || []
    total.value = data.total || 0
    if (data.queue_summary) Object.assign(queueSummary, data.queue_summary)
  }
}

const quickAction = async (app: any, act: any) => {
  if (confirm(`确认对 [${app.application_no}] 执行 [${act.label}] ?`)) {
    const { error } = await api.workflowAction(app.id, {
      action: act.action,
      version: app.version,
      status: app.status,
      remark: '列表快速办理',
    })
    if (error) {
      const msg = [
        ...(error.material_errors || []).map((e: any) => '[材料]' + (e.detail || e)),
        ...(error.permission_errors || []).map((e: any) => '[权限]' + (e.detail || e)),
        ...(error.time_limit_errors || []).map((e: any) => '[时限]' + (e.detail || e)),
        ...(error.status_errors || []).map((e: any) => '[状态]' + (e.detail || e)),
      ].join('\n') || error.detail || '操作失败'
      alert(msg)
    } else {
      loadData()
    }
  }
}

const handleCreate = async () => {
  createLoading.value = true
  createError.value = ''
  const { data, error } = await api.createApplication({
    ...createForm,
    original_loan_amount: Number(createForm.original_loan_amount),
  })
  createLoading.value = false
  if (error) { createError.value = error.detail || '创建失败'; return }
  showCreateModal.value = false
  Object.assign(createForm, { borrower_name: '', borrower_id_no: '', loan_contract_no: '', original_loan_amount: 0, original_maturity_date: '', extension_months: 0, extension_reason: '', repayment_plan: '', offline_ledger_ref: '' })
  loadData()
  loadQueueSummary()
}

const closeBatchModal = () => {
  showBatchModal.value = false
  batchPrecheckResult.value = null
  batchResults.value = []
  batchError.value = ''
}

const runPrecheck = async () => {
  batchPrecheckLoading.value = true
  batchError.value = ''
  const snaps = applications.value
    .filter((a: any) => selectedIds.value.includes(a.id))
    .map((a: any) => ({ application_id: a.id, version: a.version, status: a.status }))
  const { data, error } = await api.batchPrecheck({
    application_ids: selectedIds.value,
    action: batchAction.value,
    application_snapshots: snaps,
  })
  batchPrecheckLoading.value = false
  if (error) { batchError.value = error.detail || '预检失败'; return }
  batchPrecheckResult.value = data
}

const hasAnyErrorArray = (r: any) => {
  return (r.material_errors?.length || 0) + (r.permission_errors?.length || 0)
       + (r.time_limit_errors?.length || 0) + (r.status_errors?.length || 0) > 0
}

const handleBatch = async () => {
  batchExecuteLoading.value = true
  batchError.value = ''
  batchResults.value = []
  const snaps = applications.value
    .filter((a: any) => selectedIds.value.includes(a.id))
    .map((a: any) => ({ application_id: a.id, version: a.version, status: a.status }))
  const { data, error } = await api.batchProcess({
    application_ids: selectedIds.value,
    action: batchAction.value,
    remark: batchRemark.value,
    application_snapshots: snaps,
  })
  batchExecuteLoading.value = false
  if (error) { batchError.value = error.detail || '批量处理失败'; return }
  batchResults.value = data.items || []
  selectedIds.value = []
  selectAll.value = false
  loadData()
  loadQueueSummary()
}

const handleRetry = async (r: any) => {
  if (!r.id) return
  if (!confirm(`确认重试 ${r.application_no} ?`)) return
  const { data, error } = await api.retryBatchResult(r.id)
  if (error) { alert('重试失败: ' + (error.detail || '')); return }
  const idx = batchResults.value.findIndex(x => x.id === r.id)
  if (idx >= 0 && data) batchResults.value.splice(idx, 1, { ...data, retry_of_id: r.id })
  loadData()
  loadQueueSummary()
}

const shortDate = (iso: string) => iso ? iso.slice(0, 10) : ''

const relativeTime = (iso: string) => {
  if (!iso) return '-'
  const target = new Date(iso).getTime()
  const now = Date.now()
  const diffDay = Math.round((target - now) / (24 * 3600 * 1000))
  if (Math.abs(diffDay) === 0) return '今天到期'
  return diffDay > 0 ? `${diffDay}天后到期` : `逾期${Math.abs(diffDay)}天`
}

onMounted(() => {
  if (!auth.value.isLoggedIn) { router.push('/login'); return }
  loadQueueSummary()
  loadData()
})

watch(() => auth.value.user, () => {
  if (auth.value.isLoggedIn) {
    loadQueueSummary()
    loadData()
  }
})
</script>

<style scoped>
.link { color: var(--primary); text-decoration: none; font-weight: 500; }
.link:hover { text-decoration: underline; }
.batch-bar { display: flex; align-items: center; gap: 12px; }
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.modal-content { background: #fff; border-radius: 12px; padding: 24px; width: 640px; max-height: 85vh; overflow-y: auto; }
.modal-content.modal-lg { width: 820px; }
.modal-content h3 { font-size: 18px; font-weight: 600; margin-bottom: 16px; }
.modal-content h4 { font-size: 14px; font-weight: 600; margin: 12px 0 8px; color: #334155; }

.queue-tabs .tab-badge { margin-left: 6px; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; }
.tab-badge.badge-primary { background: #2563eb; color: #fff; }
.tab-badge.badge-blue { background: #0ea5e9; color: #fff; }
.tab-badge.badge-danger { background: #dc2626; color: #fff; }

.data-table td { vertical-align: top; }
.cell-line { font-size: 13px; font-weight: 500; color: #1f2937; }
.cell-sub { font-size: 11px; color: #6b7280; margin-top: 2px; }
.row-overdue { background: #fff1f2; }
.row-overdue:hover { background: #ffe4e6; }
.text-danger { color: #dc2626; font-weight: 500; }
.text-success { color: #16a34a; font-weight: 500; }

.tag-row { display: flex; flex-wrap: wrap; gap: 4px; max-width: 180px; }
.tag { padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 500; white-space: nowrap; }
.tag-ok { background: #dcfce7; color: #166534; }
.tag-danger { background: #fee2e2; color: #991b1b; }
.tag-warning { background: #fef3c7; color: #92400e; }
.tag-material { background: #e0f2fe; color: #075985; }

.action-row { display: flex; flex-wrap: wrap; gap: 4px; max-width: 210px; }

.precheck-wrap .precheck-summary { margin-left: 8px; font-size: 12px; font-weight: 500; }
.precheck-wrap .precheck-summary span { margin-right: 12px; }
.precheck-list { display: flex; flex-direction: column; gap: 8px; max-height: 320px; overflow-y: auto; }
.precheck-item { border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; }
.precheck-item.item-fail { border-color: #fecaca; background: #fff7f7; }
.precheck-item.item-ok { border-color: #bbf7d0; background: #f0fdf4; }
.precheck-head { font-size: 13px; margin-bottom: 6px; }
.precheck-checks { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 4px; }
.check-pill { padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 500; }
.check-pill.ok { background: #dcfce7; color: #166534; }
.check-pill.fail { background: #fee2e2; color: #991b1b; }

.err-group { margin-top: 4px; padding: 4px 8px; border-radius: 6px; font-size: 12px; }
.err-group.err-material { background: #f0f9ff; border-left: 3px solid #0284c7; }
.err-group.err-permission { background: #faf5ff; border-left: 3px solid #9333ea; }
.err-group.err-timelimit { background: #fffbeb; border-left: 3px solid #d97706; }
.err-group.err-status { background: #fef2f2; border-left: 3px solid #dc2626; }
.err-label { font-weight: 600; margin-right: 6px; display: inline-block; }
.err-line { margin-right: 10px; color: #374151; }

.result-list { display: flex; flex-direction: column; gap: 8px; max-height: 320px; overflow-y: auto; }
.result-item { border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; }
.result-item.ok { border-color: #bbf7d0; background: #f0fdf4; }
.result-item.fail { border-color: #fecaca; background: #fff7f7; }
.result-head { font-size: 13px; margin-bottom: 4px; display: flex; align-items: center; gap: 8px; }
.pill-mini { padding: 2px 8px; border-radius: 10px; font-size: 11px; background: #e0e7ff; color: #3730a3; }
.pill-danger { background: #fee2e2; color: #991b1b; }

.snap-bar { margin-top: 4px 0 4px; padding: 4px 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.snap-label { font-weight: 600; color: #475569; }
.snap-kv { padding: 1px 6px; background: #fff; border: 1px solid #cbd5e1; border-radius: 4px; color: #334155; }
.snap-kv.snap-diff { border-color: #fca5a5; background: #fef2f2; color: #991b1b; font-weight: 600; }
.snap-conflict { margin-left: auto; }

.link-sm { font-size: 12px; color: #1d4ed8; text-decoration: none; margin-left: auto; }
.link-sm:hover { text-decoration: underline; }
</style>
