<template>
  <div>
    <h2 style="margin-bottom:20px;font-size:20px">批量处理中心</h2>

    <div class="tabs">
      <div class="tab" :class="{ active: activeTab === 'precheck' }" @click="activeTab = 'precheck'; loadAppsForBatch()">批量预检</div>
      <div class="tab" :class="{ active: activeTab === 'process' }" @click="activeTab = 'process'; loadAppsForBatch()">批量执行</div>
      <div class="tab" :class="{ active: activeTab === 'results' }" @click="activeTab = 'results'; loadResults()">处理结果</div>
      <div class="tab" :class="{ active: activeTab === 'import' }" @click="activeTab = 'import'">批次导入</div>
      <div class="tab" :class="{ active: activeTab === 'batches' }" @click="activeTab = 'batches'; loadBatches()">导入记录</div>
    </div>

    <div v-if="activeTab === 'precheck' || activeTab === 'process'" class="card">
      <h3>选择申请进行 {{ activeTab === 'precheck' ? '批量预检' : '批量操作' }}</h3>
      <div v-if="processError" class="alert alert-error" style="margin-top:12px">{{ processError }}</div>
      <div v-if="processSuccess" class="alert alert-success" style="margin-top:12px">{{ processSuccess }}</div>
      <div class="actions-bar">
        <div class="filter-bar">
          <select v-model="filterStatus" @change="loadAppsForBatch">
            <option value="">全部状态</option>
            <option value="pending_correction">待补正</option>
            <option value="under_review">复核中</option>
          </select>
          <button class="btn btn-outline btn-sm" @click="loadAppsForBatch">刷新列表</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:40px"><input type="checkbox" v-model="selectAll" @change="toggleSelectAll" /></th>
              <th>申请编号</th>
              <th>借款人</th>
              <th>状态</th>
              <th>版本</th>
              <th>处理人</th>
              <th>时限</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in batchApps" :key="a.id" :class="{'row-overdue': a.is_overdue}">
              <td><input type="checkbox" :value="a.id" v-model="selectedIds" /></td>
              <td>
                <div style="font-weight:500">{{ a.application_no }}</div>
                <div style="font-size:11px;color:#6b7280;margin-top:2px">{{ a.loan_contract_no }}</div>
              </td>
              <td>{{ a.borrower_name }}</td>
              <td>
                <span :class="statusBadge(a.status)">{{ a.status_display }}</span>
                <span v-if="a.has_conflict" class="pill pill-warning" style="margin-left:4px">台账</span>
              </td>
              <td>v{{ a.version }}</td>
              <td>{{ a.current_handler_name }}</td>
              <td>
                <span v-if="a.is_overdue" class="pill pill-danger">逾期{{a.overdue_days}}天</span>
                <span v-else class="pill pill-blue">
                  {{ shortDate(a.status==='pending_correction' ? a.deadline_correction : a.deadline_review) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="selectedIds.length > 0" style="margin-top:16px;padding:14px;background:#f9fafb;border-radius:8px">
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <span style="font-weight:500">已选 {{ selectedIds.length }} 条</span>
          <select v-model="batchAction">
            <option v-for="a in availableActions" :key="a.value" :value="a.value">{{ a.label }}</option>
          </select>
          <input v-model="batchRemark" placeholder="批量备注（执行时有效）" style="flex:1;min-width:200px" />
          <template v-if="activeTab === 'precheck'">
            <button class="btn btn-outline" @click="handleBatchPrecheck" :disabled="precheckLoading">
              {{ precheckLoading ? '预检中...' : '🔍 批量预检' }}
            </button>
          </template>
          <template v-else>
            <button class="btn btn-outline" @click="handleBatchPrecheck" :disabled="precheckLoading">
              {{ precheckLoading ? '预检中...' : '先预检' }}
            </button>
            <button class="btn btn-primary" @click="handleBatchProcess" :disabled="processLoading">
              {{ processLoading ? '处理中...' : '执行批量操作' }}
            </button>
          </template>
        </div>
      </div>

      <div v-if="precheckResults.length > 0" style="margin-top:16px">
        <h4 style="margin-bottom:12px">
          📋 预检结果
          <span class="badge badge-completed" style="margin-left:8px">可执行 {{ canProcessCount }}/{{ precheckResults.length }}</span>
          <span class="badge badge-danger" style="margin-left:4px">不可执行 {{ cannotProcessCount }}</span>
        </h4>
        <div class="precheck-list">
          <div v-for="p in precheckResults" :key="p.application_id" class="precheck-item" :class="{'precheck-ok': p.can_process, 'precheck-fail': !p.can_process}">
            <div class="precheck-item-head">
              <div>
                <b>{{ p.application_no || ('申请#' + p.application_id) }}</b>
                <span class="badge" :class="p.can_process ? 'badge-completed' : 'badge-danger'" style="margin-left:8px">
                  {{ p.can_process ? '可执行' : '被拦截' }}
                </span>
              </div>
              <div class="check-pills">
                <span class="check-pill" :class="p.handler ? 'ok' : 'fail'">处理人{{ p.handler ? '✓' : '✗' }}</span>
                <span class="check-pill" :class="p.status ? 'ok' : 'fail'">状态{{ p.status ? '✓' : '✗' }}</span>
                <span class="check-pill" :class="p.version ? 'ok' : 'fail'">版本{{ p.version ? '✓' : '✗' }}</span>
                <span class="check-pill" :class="p.evidence ? 'ok' : 'fail'">证据{{ p.evidence ? '✓' : '✗' }}</span>
                <span class="check-pill" :class="p.time_limit ? 'ok' : 'fail'">时限{{ p.time_limit ? '✓' : '✗' }}</span>
                <span class="check-pill" :class="p.ledger ? 'ok' : 'fail'">台账{{ p.ledger ? '✓' : '✗' }}</span>
              </div>
            </div>
            <div v-if="!p.can_process" class="precheck-item-errs">
              <div v-if="(p.material_errors || []).length" class="err-group err-material">
                <span class="err-label">材料:</span>
                <span v-for="(e,i) in p.material_errors" :key="i">{{ e.detail || e }}{{ i < p.material_errors.length-1 ? '，' : '' }}</span>
              </div>
              <div v-if="(p.permission_errors || []).length" class="err-group err-permission">
                <span class="err-label">权限:</span>
                <span v-for="(e,i) in p.permission_errors" :key="i">{{ e.detail || e }}{{ i < p.permission_errors.length-1 ? '，' : '' }}</span>
              </div>
              <div v-if="(p.time_limit_errors || []).length" class="err-group err-timelimit">
                <span class="err-label">时限:</span>
                <span v-for="(e,i) in p.time_limit_errors" :key="i">{{ e.detail || e }}{{ i < p.time_limit_errors.length-1 ? '，' : '' }}</span>
              </div>
              <div v-if="(p.status_errors || []).length" class="err-group err-status">
                <span class="err-label">状态:</span>
                <span v-for="(e,i) in p.status_errors" :key="i">{{ e.detail || e }}{{ i < p.status_errors.length-1 ? '，' : '' }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="batchResults.length > 0" style="margin-top:16px">
        <h4 style="margin-bottom:12px">
          🎯 执行结果
          <span class="badge badge-completed" style="margin-left:8px">成功 {{ successCount }}/{{ batchResults.length }}</span>
          <span class="badge badge-danger" style="margin-left:4px">失败 {{ failCount }}</span>
        </h4>
        <div class="result-list">
          <div v-for="r in batchResults" :key="r.id" class="result-item" :class="{'ok': r.success, 'fail': !r.success}">
            <div class="result-head">
              <div>
                <span :class="r.success ? 'badge badge-completed' : 'badge badge-danger'">{{ r.success ? '成功' : '失败' }}</span>
                <b style="margin-left:8px">{{ r.application_no }}</b>
                <span v-if="r.action" class="pill pill-mini pill-blue" style="margin-left:6px">{{ actionLabel(r.action) || r.action }}</span>
                <span v-if="r.retry_of_id" class="pill pill-mini pill-warning" style="margin-left:6px" :title="'重试第' + r.retry_of_id + '号结果'">🔁 重试 #{{ r.retry_of_id }}</span>
                <span v-if="r.success && r.version_before !== undefined" class="pill pill-mini pill-blue">v{{ r.version_before }}→v{{ r.version_after }}</span>
                <a v-if="r.processing_record_id" :href="`/application/${r.application_id}#tab-records`" class="link-sm" target="_blank" style="margin-left:8px">📋 处理记录</a>
              </div>
              <div v-if="!r.success">
                <button class="btn btn-outline btn-sm" @click="retryOne(r.id)">重试该条</button>
              </div>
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
            <div v-if="!r.success" class="result-body">
              <div style="margin-bottom:4px;font-size:12px;color:#6b7280">{{ r.error_detail || r.detail }}</div>
              <div v-if="(r.material_errors || []).length" class="err-group err-material">
                <span class="err-label">材料:</span>
                <ul><li v-for="(e,i) in r.material_errors" :key="i">{{ e.detail || e }}</li></ul>
              </div>
              <div v-if="(r.permission_errors || []).length" class="err-group err-permission">
                <span class="err-label">权限:</span>
                <ul><li v-for="(e,i) in r.permission_errors" :key="i">{{ e.detail || e }}</li></ul>
              </div>
              <div v-if="(r.time_limit_errors || []).length" class="err-group err-timelimit">
                <span class="err-label">时限:</span>
                <ul><li v-for="(e,i) in r.time_limit_errors" :key="i">{{ e.detail || e }}</li></ul>
              </div>
              <div v-if="(r.status_errors || []).length" class="err-group err-status">
                <span class="err-label">状态:</span>
                <ul><li v-for="(e,i) in r.status_errors" :key="i">{{ e.detail || e }}</li></ul>
              </div>
            </div>
            <div v-if="r.success && r.processing_record_id" class="result-body">
              <span style="font-size:12px;color:#6b7280">处理记录#{{ r.processing_record_id }} · 处理人: {{ r.operator_name }} · {{ formatTime(r.created_at) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="activeTab === 'results'" class="card">
      <h3>批量处理结果查询</h3>
      <div class="filter-bar" style="margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <input v-model="resultBatchNo" placeholder="批次号模糊搜索" style="flex:1;min-width:200px" />
        <select v-model="resultFilter" style="width:120px">
          <option value="">全部结果</option>
          <option value="success">仅成功</option>
          <option value="fail">仅失败</option>
        </select>
        <button class="btn btn-outline btn-sm" @click="loadResults">查询</button>
      </div>
      <div v-if="batchResultList.length === 0" class="empty-state">暂无结果记录</div>
      <div v-else class="result-list result-list-all">
        <div v-for="r in batchResultList" :key="r.id" class="result-item" :class="{'ok': r.success, 'fail': !r.success}">
          <div class="result-head">
            <div style="flex-wrap:wrap;display:flex;align-items:center;gap:8px">
              <span :class="r.success ? 'badge badge-completed' : 'badge badge-danger'">{{ r.success ? '成功' : '失败' }}</span>
              <b>{{ r.application_no }}</b>
              <span v-if="r.action" class="pill pill-mini pill-blue" style="margin-left:4px">{{ actionLabel(r.action) || r.action }}</span>
              <span class="pill pill-mini" style="background:#f3f4f6;color:#374151">批次#{{ r.batch_no }}</span>
              <span v-if="r.retry_of_id" class="pill pill-mini pill-warning" :title="'重试#' + r.retry_of_id">🔁 重试 #{{ r.retry_of_id }}</span>
              <span v-if="r.success && r.version_before !== undefined" class="pill pill-mini pill-blue">v{{ r.version_before }}→v{{ r.version_after }}</span>
              <a v-if="r.processing_record_id" :href="`/application/${r.application_id}#tab-records`" class="link-sm" target="_blank">📋 处理记录</a>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:12px;color:#6b7280">{{ formatTime(r.created_at) }}</span>
              <button v-if="!r.success" class="btn btn-outline btn-sm" @click="retryOne(r.id)">重试</button>
            </div>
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
          <div v-if="!r.success" class="result-body">
            <div v-if="(r.material_errors || []).length" class="err-group err-material">
              <span class="err-label">材料:</span>
              <ul><li v-for="(e,i) in r.material_errors" :key="i">{{ e.detail || e }}</li></ul>
            </div>
            <div v-if="(r.permission_errors || []).length" class="err-group err-permission">
              <span class="err-label">权限:</span>
              <ul><li v-for="(e,i) in r.permission_errors" :key="i">{{ e.detail || e }}</li></ul>
            </div>
            <div v-if="(r.time_limit_errors || []).length" class="err-group err-timelimit">
              <span class="err-label">时限:</span>
              <ul><li v-for="(e,i) in r.time_limit_errors" :key="i">{{ e.detail || e }}</li></ul>
            </div>
            <div v-if="(r.status_errors || []).length" class="err-group err-status">
              <span class="err-label">状态:</span>
              <ul><li v-for="(e,i) in r.status_errors" :key="i">{{ e.detail || e }}</li></ul>
            </div>
            <div v-if="(!r.material_errors?.length && !r.permission_errors?.length && !r.time_limit_errors?.length && !r.status_errors?.length)" style="font-size:12px;color:#6b7280;padding:8px;background:#fffbeb;border-radius:6px">
              {{ r.error_detail || r.detail || '未知错误' }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="activeTab === 'import'" class="card">
      <h3>批次导入</h3>
      <div v-if="importError" class="alert alert-error" style="margin-top:12px">{{ importError }}</div>
      <div v-if="importSuccess" class="alert alert-success" style="margin-top:12px">{{ importSuccess }}</div>
      <div class="form-row">
        <div class="form-group"><label>批次号</label><input v-model="importForm.batch_no" placeholder="例：BATCH-2025-001" /></div>
        <div class="form-group"><label>来源</label>
          <select v-model="importForm.source">
            <option value="offline_ledger">离线台账</option>
            <option value="online_system">线上系统</option>
            <option value="other">其他</option>
          </select>
        </div>
      </div>
      <div class="form-group"><label>申请数据 (JSON数组格式)</label>
        <textarea v-model="importFormJson" rows="8" placeholder='[{"borrower_name":"深圳XX科技有限公司","borrower_id_no":"91440300MA5XXXXX","loan_contract_no":"LOAN-SZ-2025-0001","original_loan_amount":500000,"original_maturity_date":"2026-06-30","extension_months":6,"extension_reason":"受季节性资金周转影响申请展期","repayment_plan":"按月付息到期还本","offline_ledger_ref":"LEDGER-001"}]'></textarea>
      </div>
      <div style="display:flex;gap:12px;align-items:center;margin-top:12px">
        <button class="btn btn-primary" @click="handleImport" :disabled="importLoading">
          {{ importLoading ? '导入中...' : '执行导入' }}
        </button>
        <button class="btn btn-outline btn-sm" @click="fillSampleImport">填充示例数据</button>
      </div>
    </div>

    <div v-if="activeTab === 'batches'" class="card">
      <h3>导入记录</h3>
      <table v-if="importBatches.length > 0" style="margin-top:12px">
        <thead><tr><th>批次号</th><th>来源</th><th>总数</th><th>成功</th><th>失败</th><th>操作人</th><th>导入时间</th></tr></thead>
        <tbody>
          <tr v-for="b in importBatches" :key="b.id">
            <td style="font-weight:500">{{ b.batch_no }}</td>
            <td>{{ b.source_display || b.source }}</td>
            <td>{{ b.total_count }}</td>
            <td style="color:var(--success)">{{ b.success_count }}</td>
            <td style="color:var(--danger)">{{ b.fail_count }}</td>
            <td>{{ b.operator_name }}</td>
            <td>{{ formatTime(b.imported_at) }}</td>
          </tr>
        </tbody>
      </table>
      <div v-else class="empty-state">暂无导入记录</div>
    </div>
  </div>
</template>

<script setup lang="ts">
const auth = useAuth()
const api = useApi()
const router = useRouter()

const actionLabel = (a: string) => {
  const map: Record<string, string> = { submit: '提交', correct: '补正', review: '审核', approve: '复核', reject: '驳回', return_correction: '退回补正' }
  return map[a] || a
}

const activeTab = ref('precheck')

const filterStatus = ref('')
const batchApps = ref<any[]>([])
const selectAll = ref(false)
const selectedIds = ref<number[]>([])
const batchAction = ref('submit')
const batchRemark = ref('')
const processLoading = ref(false)
const precheckLoading = ref(false)
const processError = ref('')
const processSuccess = ref('')
const batchResults = ref<any[]>([])
const precheckResults = ref<any[]>([])

const availableActions = computed(() => {
  const role = auth.value.user?.role
  if (role === 'credit_officer') return [{ value: 'submit', label: '批量提交审核' }, { value: 'correct', label: '批量保存补正' }]
  if (role === 'review_supervisor') return [{ value: 'review', label: '批量审核通过' }, { value: 'return_correction', label: '批量退回补正' }]
  if (role === 'review_manager') return [{ value: 'approve', label: '批量复核归档' }, { value: 'reject', label: '批量驳回' }, { value: 'return_correction', label: '批量退回补正' }]
  return []
})
watch(availableActions, (acts) => {
  const first = acts[0]
  if (first && !selectedIds.value.length) batchAction.value = first.value
}, { immediate: true })

const canProcessCount = computed(() => precheckResults.value.filter(p => p.can_process).length)
const cannotProcessCount = computed(() => precheckResults.value.length - canProcessCount.value)
const successCount = computed(() => batchResults.value.filter(r => r.success).length)
const failCount = computed(() => batchResults.value.length - successCount.value)

const resultBatchNo = ref('')
const resultFilter = ref('')
const batchResultList = ref<any[]>([])

const importForm = reactive({ batch_no: '', source: 'offline_ledger' })
const importFormJson = ref('')
const importLoading = ref(false)
const importError = ref('')
const importSuccess = ref('')
const importBatches = ref<any[]>([])

const statusBadge = (s: string) => s === 'pending_correction' ? 'badge badge-pending' : s === 'under_review' ? 'badge badge-review' : 'badge badge-completed'
const shortDate = (t: string) => t ? t.slice(0, 10) : '-'
const formatTime = (t: string) => t ? new Date(t).toLocaleString('zh-CN') : '-'

const toggleSelectAll = () => { selectedIds.value = selectAll.value ? batchApps.value.map(a => a.id) : [] }

const loadAppsForBatch = async () => {
  const params: any = { page_size: 100 }
  if (filterStatus.value) params.status = filterStatus.value
  const { data } = await api.listApplications(params)
  if (data) batchApps.value = data.items
}

const handleBatchPrecheck = async () => {
  if (!selectedIds.value.length) return
  precheckLoading.value = true
  precheckResults.value = []
  processError.value = ''
  processSuccess.value = ''
  const snaps = batchApps.value
    .filter((a: any) => selectedIds.value.includes(a.id))
    .map((a: any) => ({ application_id: a.id, version: a.version, status: a.status }))
  const { data, error } = await api.batchPrecheck({
    application_ids: selectedIds.value,
    action: batchAction.value,
    application_snapshots: snaps,
  })
  precheckLoading.value = false
  if (error) { processError.value = error.detail || '批量预检失败'; return }
  precheckResults.value = data.items || []
  processSuccess.value = `预检完成: ${canProcessCount.value}条可执行, ${cannotProcessCount.value}条被拦截 (共${precheckResults.value.length}条)`
}

const handleBatchProcess = async () => {
  if (!selectedIds.value.length) return
  processLoading.value = true
  processError.value = ''
  processSuccess.value = ''
  batchResults.value = []
  precheckResults.value = []
  const snaps = batchApps.value
    .filter((a: any) => selectedIds.value.includes(a.id))
    .map((a: any) => ({ application_id: a.id, version: a.version, status: a.status }))
  const { data, error } = await api.batchProcess({
    application_ids: selectedIds.value,
    action: batchAction.value,
    remark: batchRemark.value,
    application_snapshots: snaps,
  })
  processLoading.value = false
  if (error) { processError.value = error.detail || '批量处理失败'; return }
  batchResults.value = data.items || []
  processSuccess.value = `执行完成: 成功${successCount.value}条, 失败${failCount.value}条 (共${batchResults.value.length}条)`
  selectedIds.value = []
  selectAll.value = false
  await loadAppsForBatch()
}

const retryOne = async (batchResultId: number) => {
  if (!confirm(`确定重试该条批量结果#${batchResultId}？系统会根据最新版本和状态重新走6维校验。`)) return
  processLoading.value = true
  const { data, error } = await api.retryBatchResult(batchResultId)
  processLoading.value = false
  if (error) { processError.value = '重试失败: ' + (error.detail || '未知错误'); return }
  processSuccess.value = `重试完成: ${data.success ? '成功！版本 v' + data.version_before + '→v' + data.version_after : '仍失败：' + (data.error_detail || data.detail)}`
  if (activeTab.value === 'results') await loadResults()
  if (activeTab.value === 'process' || activeTab.value === 'precheck') {
    await loadAppsForBatch()
    // 如果是批量页，插入最新结果到顶部
    if (data) batchResults.value.unshift(data)
  }
}

const loadResults = async () => {
  const params: any = { page_size: 200 }
  if (resultBatchNo.value) params.batch_no = resultBatchNo.value
  if (resultFilter.value) params.success = resultFilter.value === 'success' ? 'true' : 'false'
  const { data } = await api.listBatchResults(params)
  if (data) batchResultList.value = data.items
}

const fillSampleImport = () => {
  importForm.batch_no = 'BATCH-TEST-' + Date.now().toString().slice(-6)
  importFormJson.value = JSON.stringify([
    {
      borrower_name: '示例导入-深圳甲公司', borrower_id_no: '91440300MA5SAMPLE1',
      loan_contract_no: 'LOAN-SZ-TEST-001', original_loan_amount: 300000,
      original_maturity_date: '2026-03-31', extension_months: 6,
      extension_reason: '示例：受春节资金回笼周期影响申请展期',
      repayment_plan: '按月付息到期还本', offline_ledger_ref: 'LEDGER-SAMPLE-001',
    },
    {
      borrower_name: '示例导入-广州乙公司', borrower_id_no: '91440100MA5SAMPLE2',
      loan_contract_no: 'LOAN-GZ-TEST-002', original_loan_amount: 800000,
      original_maturity_date: '2026-05-15', extension_months: 3,
      extension_reason: '示例：下游客户延期付款',
      repayment_plan: '按季付息到期还本', offline_ledger_ref: 'LEDGER-SAMPLE-002',
    }
  ], null, 2)
}

const handleImport = async () => {
  if (!importForm.batch_no) { importError.value = '请填写批次号'; return }
  importLoading.value = true
  importError.value = ''
  importSuccess.value = ''
  let applications
  try { applications = JSON.parse(importFormJson.value) }
  catch { importError.value = 'JSON格式错误，请检查'; importLoading.value = false; return }
  const { data, error } = await api.importBatch({
    batch_no: importForm.batch_no, source: importForm.source, applications,
  })
  importLoading.value = false
  if (error) { importError.value = error.detail || '导入失败'; return }
  importSuccess.value = `🎉 导入完成: 成功${data.success_count}条, 失败${data.fail_count}条 (批次号: ${data.batch_no})`
  importForm.batch_no = ''
  importFormJson.value = ''
  await loadAppsForBatch()
  await loadBatches()
}

const loadBatches = async () => {
  const { data } = await api.listImportBatches()
  if (data) importBatches.value = data
}

onMounted(() => {
  if (!auth.value.isLoggedIn) { router.push('/login'); return }
  loadAppsForBatch()
})
</script>

<style scoped>
.row-overdue { background: #fff7f7; }
.row-overdue td:first-child { border-left: 3px solid #fecaca; }

.pill { padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 500; display:inline-block; }
.pill-danger { background: #fee2e2; color: #991b1b; }
.pill-warning { background: #fef3c7; color: #92400e; }
.pill-blue { background: #dbeafe; color: #1e40af; }
.pill-mini { padding: 1px 6px; font-size: 10px; }

.precheck-list { display: flex; flex-direction: column; gap: 10px; max-height: 500px; overflow-y: auto; padding: 4px; }
.precheck-item { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; }
.precheck-item.precheck-ok { border-color: #bbf7d0; background: #f0fdf4; }
.precheck-item.precheck-fail { border-color: #fecaca; background: #fff7f7; }
.precheck-item-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.check-pills { display: flex; flex-wrap: wrap; gap: 5px; }
.check-pill { padding: 2px 10px; border-radius: 10px; font-size: 11px; font-weight: 500; }
.check-pill.ok { background: #dcfce7; color: #166534; }
.check-pill.fail { background: #fee2e2; color: #991b1b; }
.precheck-item-errs { margin-top: 8px; display: flex; flex-direction: column; gap: 5px; }

.err-group { margin-top: 4px; padding: 6px 10px; border-radius: 6px; font-size: 12px; }
.err-group.err-material { background: #f0f9ff; border-left: 3px solid #0284c7; }
.err-group.err-permission { background: #faf5ff; border-left: 3px solid #9333ea; }
.err-group.err-timelimit { background: #fffbeb; border-left: 3px solid #d97706; }
.err-group.err-status { background: #fef2f2; border-left: 3px solid #dc2626; }
.err-label { font-weight: 600; margin-right: 6px; font-size: 11px; }
.err-group ul { margin: 2px 0 0; padding-left: 16px; }
.err-group li { color: #374151; margin-bottom: 1px; }

.result-list { display: flex; flex-direction: column; gap: 10px; max-height: 560px; overflow-y: auto; padding: 4px; }
.result-list-all { max-height: 70vh; }
.result-item { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; }
.result-item.ok { border-color: #bbf7d0; background: linear-gradient(90deg, #f0fdf4, #fff); }
.result-item.fail { border-color: #fecaca; background: linear-gradient(90deg, #fff7f7, #fff); }
.result-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.result-body { margin-top: 8px; padding-top: 8px; border-top: 1px dashed #e5e7eb; display: flex; flex-direction: column; gap: 4px; }

.snap-bar { margin-top: 8px; padding: 6px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.snap-label { font-weight: 600; color: #475569; }
.snap-kv { padding: 2px 8px; background: #fff; border: 1px solid #cbd5e1; border-radius: 4px; color: #334155; }
.snap-kv.snap-diff { border-color: #fca5a5; background: #fef2f2; color: #991b1b; font-weight: 600; }
.snap-conflict { margin-left: auto; }

.link-sm { font-size: 12px; color: #1d4ed8; text-decoration: none; }
.link-sm:hover { text-decoration: underline; }
</style>
