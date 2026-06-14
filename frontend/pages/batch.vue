<template>
  <div>
    <h2 style="margin-bottom:20px;font-size:20px">批量处理</h2>

    <div class="tabs">
      <div class="tab" :class="{ active: activeTab === 'process' }" @click="activeTab = 'process'">批量操作</div>
      <div class="tab" :class="{ active: activeTab === 'results' }" @click="activeTab = 'results'; loadResults()">处理结果</div>
      <div class="tab" :class="{ active: activeTab === 'import' }" @click="activeTab = 'import'">批次导入</div>
      <div class="tab" :class="{ active: activeTab === 'batches' }" @click="activeTab = 'batches'; loadBatches()">导入记录</div>
    </div>

    <div v-if="activeTab === 'process'" class="card">
      <h3>选择申请进行批量处理</h3>
      <div v-if="processError" class="alert alert-error" style="margin-top:12px">{{ processError }}</div>
      <div v-if="processSuccess" class="alert alert-success" style="margin-top:12px">{{ processSuccess }}</div>
      <div class="actions-bar">
        <div class="filter-bar">
          <select v-model="filterStatus" @change="loadAppsForBatch">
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
              <th><input type="checkbox" v-model="selectAll" @change="toggleSelectAll" /></th>
              <th>申请编号</th>
              <th>借款人</th>
              <th>状态</th>
              <th>处理人</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in batchApps" :key="a.id">
              <td><input type="checkbox" :value="a.id" v-model="selectedIds" /></td>
              <td>{{ a.application_no }}</td>
              <td>{{ a.borrower_name }}</td>
              <td><span :class="a.status === 'pending_correction' ? 'badge badge-pending' : 'badge badge-review'">{{ a.status_display }}</span></td>
              <td>{{ a.current_handler_name }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="selectedIds.length > 0" style="margin-top:16px;display:flex;gap:12px;align-items:center">
        <span>已选 {{ selectedIds.length }} 条</span>
        <select v-model="batchAction">
          <option v-for="a in availableActions" :key="a.value" :value="a.value">{{ a.label }}</option>
        </select>
        <input v-model="batchRemark" placeholder="批量备注" style="flex:1" />
        <button class="btn btn-primary" @click="handleBatchProcess" :disabled="processLoading">
          {{ processLoading ? '处理中...' : '执行批量操作' }}
        </button>
      </div>
      <div v-if="batchResults.length > 0" style="margin-top:16px">
        <h4>批量处理结果</h4>
        <table style="margin-top:8px">
          <thead><tr><th>申请编号</th><th>结果</th><th>错误类型</th><th>详情</th></tr></thead>
          <tbody>
            <tr v-for="r in batchResults" :key="r.id">
              <td>{{ r.application_no || '-' }}</td>
              <td :class="r.success ? 'batch-result-success' : 'batch-result-fail'">{{ r.success ? '成功' : '失败' }}</td>
              <td>{{ r.error_type || '-' }}</td>
              <td>{{ r.error_detail || '-' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="activeTab === 'results'" class="card">
      <h3>批量处理结果</h3>
      <div class="filter-bar" style="margin-bottom:12px">
        <input v-model="resultBatchNo" placeholder="批次号" />
        <button class="btn btn-outline btn-sm" @click="loadResults">查询</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>批次号</th><th>申请编号</th><th>结果</th><th>错误类型</th><th>详情</th><th>时间</th></tr></thead>
          <tbody>
            <tr v-for="r in batchResultList" :key="r.id">
              <td>{{ r.batch_no }}</td>
              <td>{{ r.application_no || '-' }}</td>
              <td :class="r.success ? 'batch-result-success' : 'batch-result-fail'">{{ r.success ? '成功' : '失败' }}</td>
              <td>{{ r.error_type || '-' }}</td>
              <td>{{ r.error_detail || '-' }}</td>
              <td>{{ new Date(r.created_at).toLocaleString('zh-CN') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="activeTab === 'import'" class="card">
      <h3>批次导入</h3>
      <div v-if="importError" class="alert alert-error" style="margin-top:12px">{{ importError }}</div>
      <div v-if="importSuccess" class="alert alert-success" style="margin-top:12px">{{ importSuccess }}</div>
      <div class="form-row">
        <div class="form-group"><label>批次号</label><input v-model="importForm.batch_no" /></div>
        <div class="form-group"><label>来源</label>
          <select v-model="importForm.source">
            <option value="offline_ledger">离线台账</option>
            <option value="online_system">线上系统</option>
            <option value="other">其他</option>
          </select>
        </div>
      </div>
      <div class="form-group"><label>申请数据 (JSON格式)</label><textarea v-model="importFormJson" rows="8" placeholder='[{"borrower_name":"测试公司","borrower_id_no":"91440300XX","loan_contract_no":"LOAN-001","original_loan_amount":100000,"original_maturity_date":"2026-12-31","extension_months":3,"extension_reason":"资金周转","repayment_plan":"按月付息","offline_ledger_ref":"LEDGER-001"}]'></textarea></div>
      <button class="btn btn-primary" @click="handleImport" :disabled="importLoading">{{ importLoading ? '导入中...' : '执行导入' }}</button>
    </div>

    <div v-if="activeTab === 'batches'" class="card">
      <h3>导入记录</h3>
      <table v-if="importBatches.length > 0">
        <thead><tr><th>批次号</th><th>来源</th><th>总数</th><th>成功</th><th>失败</th><th>操作人</th><th>导入时间</th></tr></thead>
        <tbody>
          <tr v-for="b in importBatches" :key="b.id">
            <td>{{ b.batch_no }}</td>
            <td>{{ b.source }}</td>
            <td>{{ b.total_count }}</td>
            <td style="color:var(--success)">{{ b.success_count }}</td>
            <td style="color:var(--danger)">{{ b.fail_count }}</td>
            <td>{{ b.operator_name }}</td>
            <td>{{ new Date(b.imported_at).toLocaleString('zh-CN') }}</td>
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

const activeTab = ref('process')

const filterStatus = ref('pending_correction')
const batchApps = ref<any[]>([])
const selectAll = ref(false)
const selectedIds = ref<number[]>([])
const batchAction = ref('submit')
const batchRemark = ref('')
const processLoading = ref(false)
const processError = ref('')
const processSuccess = ref('')
const batchResults = ref<any[]>([])

const availableActions = computed(() => {
  const role = auth.value.user?.role
  if (role === 'credit_officer') return [{ value: 'submit', label: '批量提交' }, { value: 'correct', label: '批量补正' }]
  if (role === 'review_supervisor') return [{ value: 'review', label: '批量审核' }, { value: 'return_correction', label: '批量退回' }]
  if (role === 'review_manager') return [{ value: 'approve', label: '批量复核' }, { value: 'reject', label: '批量驳回' }]
  return []
})

const resultBatchNo = ref('')
const batchResultList = ref<any[]>([])

const importForm = reactive({ batch_no: '', source: 'offline_ledger' })
const importFormJson = ref('')
const importLoading = ref(false)
const importError = ref('')
const importSuccess = ref('')
const importBatches = ref<any[]>([])

const toggleSelectAll = () => {
  selectedIds.value = selectAll.value ? batchApps.value.map(a => a.id) : []
}

const loadAppsForBatch = async () => {
  const { data } = await api.listApplications({ status: filterStatus.value, page_size: 100 })
  if (data) batchApps.value = data.items
}

const handleBatchProcess = async () => {
  processLoading.value = true
  processError.value = ''
  processSuccess.value = ''
  batchResults.value = []
  const { data, error } = await api.batchProcess({
    application_ids: selectedIds.value,
    action: batchAction.value,
    remark: batchRemark.value,
  })
  processLoading.value = false
  if (error) {
    processError.value = error.detail || '批量处理失败'
    return
  }
  const successCount = data.items.filter((r: any) => r.success).length
  const failCount = data.items.filter((r: any) => !r.success).length
  processSuccess.value = `批量处理完成: 成功${successCount}条, 失败${failCount}条`
  batchResults.value = data.items
  selectedIds.value = []
  selectAll.value = false
  await loadAppsForBatch()
}

const loadResults = async () => {
  const params: any = {}
  if (resultBatchNo.value) params.batch_no = resultBatchNo.value
  const { data } = await api.listBatchResults(params)
  if (data) batchResultList.value = data.items
}

const handleImport = async () => {
  importLoading.value = true
  importError.value = ''
  importSuccess.value = ''
  let applications
  try {
    applications = JSON.parse(importFormJson.value)
  } catch {
    importError.value = 'JSON格式错误'
    importLoading.value = false
    return
  }
  const { data, error } = await api.importBatch({
    batch_no: importForm.batch_no,
    source: importForm.source,
    applications,
  })
  importLoading.value = false
  if (error) {
    importError.value = error.detail || '导入失败'
    return
  }
  importSuccess.value = `导入完成: 成功${data.success_count}条, 失败${data.fail_count}条`
  importForm.batch_no = ''
  importFormJson.value = ''
}

const loadBatches = async () => {
  const { data } = await api.listImportBatches()
  if (data) importBatches.value = data
}

onMounted(() => {
  if (!auth.value.isLoggedIn) {
    router.push('/login')
    return
  }
  loadAppsForBatch()
})
</script>
