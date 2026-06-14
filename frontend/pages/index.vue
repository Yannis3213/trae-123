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
      </div>
      <button class="btn btn-primary" @click="showCreateModal = true" v-if="canCreate">新建申请</button>
    </div>

    <div v-if="auth.user" class="card">
      <div class="tabs">
        <div class="tab" :class="{ active: activeTab === 'my' }" @click="switchTab('my')">
          我的待办
        </div>
        <div class="tab" :class="{ active: activeTab === 'all' }" @click="switchTab('all')">
          全部申请
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th><input type="checkbox" v-model="selectAll" @change="toggleSelectAll" /></th>
              <th>申请编号</th>
              <th>借款人</th>
              <th>合同编号</th>
              <th>贷款金额</th>
              <th>展期月数</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>创建人</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="app in applications" :key="app.id">
              <td><input type="checkbox" :value="app.id" v-model="selectedIds" /></td>
              <td>
                <NuxtLink :to="`/application/${app.id}`" class="link">{{ app.application_no }}</NuxtLink>
              </td>
              <td>{{ app.borrower_name }}</td>
              <td>{{ app.loan_contract_no }}</td>
              <td>{{ formatAmount(app.original_loan_amount) }}</td>
              <td>{{ app.extension_months }}个月</td>
              <td><span :class="statusBadge(app.status)">{{ app.status_display }}</span></td>
              <td>{{ app.current_handler_name || '-' }}</td>
              <td>{{ app.created_by_name || '-' }}</td>
              <td>
                <NuxtLink :to="`/application/${app.id}`" class="btn btn-outline btn-sm">办理</NuxtLink>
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
      <span>已选择 {{ selectedIds.length }} 条</span>
      <button class="btn btn-primary btn-sm" @click="showBatchModal = true">批量处理</button>
      <button class="btn btn-outline btn-sm" @click="selectedIds = []">取消选择</button>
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

    <div v-if="showBatchModal" class="modal-overlay" @click.self="showBatchModal = false">
      <div class="modal-content">
        <h3>批量处理 ({{ selectedIds.length }}条)</h3>
        <div v-if="batchError" class="alert alert-error">{{ batchError }}</div>
        <div class="form-group">
          <label>操作</label>
          <select v-model="batchAction">
            <option v-for="a in availableBatchActions" :key="a.value" :value="a.value">{{ a.label }}</option>
          </select>
        </div>
        <div class="form-group"><label>备注</label><textarea v-model="batchRemark" rows="2"></textarea></div>
        <div style="display:flex;gap:12px;justify-content:flex-end;margin-top:20px">
          <button class="btn btn-outline" @click="showBatchModal = false">取消</button>
          <button class="btn btn-primary" @click="handleBatch" :disabled="batchLoading">{{ batchLoading ? '处理中...' : '执行' }}</button>
        </div>
        <div v-if="batchResults.length > 0" style="margin-top:16px">
          <h4>处理结果</h4>
          <table style="margin-top:8px">
            <thead><tr><th>申请编号</th><th>结果</th><th>原因</th></tr></thead>
            <tbody>
              <tr v-for="r in batchResults" :key="r.id">
                <td>{{ r.application_no || '-' }}</td>
                <td :class="r.success ? 'batch-result-success' : 'batch-result-fail'">{{ r.success ? '成功' : '失败' }}</td>
                <td>{{ r.error_detail || '-' }}</td>
              </tr>
            </tbody>
          </table>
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
const activeTab = ref('my')
const selectAll = ref(false)
const selectedIds = ref<number[]>([])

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
  borrower_name: '',
  borrower_id_no: '',
  loan_contract_no: '',
  original_loan_amount: 0,
  original_maturity_date: '',
  extension_months: 0,
  extension_reason: '',
  repayment_plan: '',
  offline_ledger_ref: '',
})

const showBatchModal = ref(false)
const batchLoading = ref(false)
const batchError = ref('')
const batchAction = ref('submit')
const batchRemark = ref('')
const batchResults = ref<any[]>([])

const canCreate = computed(() => ['credit_officer', 'review_supervisor'].includes(auth.value.user?.role))

const availableBatchActions = computed(() => {
  const role = auth.value.user?.role
  if (role === 'credit_officer') return [{ value: 'submit', label: '批量提交' }, { value: 'correct', label: '批量补正' }]
  if (role === 'review_supervisor') return [{ value: 'review', label: '批量审核' }, { value: 'return_correction', label: '批量退回补正' }]
  if (role === 'review_manager') return [{ value: 'approve', label: '批量复核通过' }, { value: 'reject', label: '批量驳回' }, { value: 'return_correction', label: '批量退回补正' }]
  return []
})

const totalPages = computed(() => Math.ceil(total.value / pageSize.value))
const displayPages = computed(() => {
  const pages = []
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

const formatAmount = (amount: number) => {
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' }).format(amount)
}

const switchTab = (tab: string) => {
  activeTab.value = tab
  page.value = 1
  loadData()
}

const toggleSelectAll = () => {
  selectedIds.value = selectAll.value ? applications.value.map(a => a.id) : []
}

const loadData = async () => {
  const params: any = { page: page.value, page_size: pageSize.value }
  if (filters.status) params.status = filters.status
  if (filters.borrower_name) params.borrower_name = filters.borrower_name
  if (filters.application_no) params.application_no = filters.application_no
  if (filters.loan_contract_no) params.loan_contract_no = filters.loan_contract_no
  if (activeTab.value === 'my' && auth.value.user) {
    params.current_handler = auth.value.user.id
  }
  const { data, error } = await api.listApplications(params)
  if (data) {
    applications.value = data.items
    total.value = data.total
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
  if (error) {
    createError.value = error.detail || '创建失败'
    return
  }
  showCreateModal.value = false
  Object.assign(createForm, { borrower_name: '', borrower_id_no: '', loan_contract_no: '', original_loan_amount: 0, original_maturity_date: '', extension_months: 0, extension_reason: '', repayment_plan: '', offline_ledger_ref: '' })
  loadData()
}

const handleBatch = async () => {
  batchLoading.value = true
  batchError.value = ''
  batchResults.value = []
  const { data, error } = await api.batchProcess({
    application_ids: selectedIds.value,
    action: batchAction.value,
    remark: batchRemark.value,
  })
  batchLoading.value = false
  if (error) {
    batchError.value = error.detail || '批量处理失败'
    return
  }
  batchResults.value = data.items
  selectedIds.value = []
  selectAll.value = false
  loadData()
}

onMounted(() => {
  if (!auth.value.isLoggedIn) {
    router.push('/login')
    return
  }
  loadData()
})

watch(() => auth.value.user, () => { if (auth.value.isLoggedIn) loadData() })
</script>

<style scoped>
.link { color: var(--primary); text-decoration: none; font-weight: 500; }
.link:hover { text-decoration: underline; }
.batch-bar { display: flex; align-items: center; gap: 12px; }
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.modal-content { background: #fff; border-radius: 12px; padding: 24px; width: 640px; max-height: 80vh; overflow-y: auto; }
.modal-content h3 { font-size: 18px; font-weight: 600; margin-bottom: 16px; }
</style>
