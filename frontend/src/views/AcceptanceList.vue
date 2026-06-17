<template>
  <div>
    <div class="stats-row mb-20">
      <el-card v-for="stat in statCards" :key="stat.key" class="stat-card" :body-style="{ padding: '20px' }">
        <div class="stat-content" @click="quickFilter(stat)">
          <el-icon :size="32" :color="stat.color"><component :is="stat.icon" /></el-icon>
          <div class="stat-info">
            <div class="stat-value" :style="{ color: stat.color }">{{ stats[stat.key] || 0 }}</div>
            <div class="stat-label">{{ stat.label }}</div>
          </div>
        </div>
      </el-card>
    </div>

    <el-card class="card-shadow mb-20" :body-style="{ padding: '20px' }">
      <div class="flex-between mb-16">
        <h3>药材验收单列表</h3>
        <div>
          <el-button type="primary" :icon="Plus" @click="showCreate = true">新建验收单</el-button>
          <el-button :icon="Download" @click="handleExport" class="mr-8">导出CSV</el-button>
          <el-button :icon="Refresh" @click="loadData">刷新</el-button>
        </div>
      </div>

      <el-form :inline="true" class="mb-16">
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部" clearable style="width: 140px" @change="loadData">
            <el-option label="待分派" value="待分派" />
            <el-option label="已转办" value="已转办" />
            <el-option label="已回访" value="已回访" />
          </el-select>
        </el-form-item>
        <el-form-item label="当前角色">
          <el-select v-model="filters.current_role" placeholder="全部" clearable style="width: 180px" @change="loadData">
            <el-option label="药材验收登记员" value="药材验收登记员" />
            <el-option label="药材验收审核主管" value="药材验收审核主管" />
            <el-option label="中医馆复核负责人" value="中医馆复核负责人" />
          </el-select>
        </el-form-item>
        <el-form-item label="异常">
          <el-select v-model="abnormalFilter" placeholder="全部" clearable style="width: 140px" @change="applyAbnormalFilter">
            <el-option label="仅逾期" value="overdue" />
            <el-option label="仅临期" value="expiring" />
            <el-option label="异常单据" value="abnormal" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input v-model="filters.keyword" placeholder="单号/药材/批次/供应商" clearable style="width: 240px" @keyup.enter="loadData" />
        </el-form-item>
      </el-form>

      <div class="batch-bar mb-16" v-if="selectedIds.length > 0">
        <span>已选择 <b>{{ selectedIds.length }}</b> 条</span>
        <el-button size="small" type="primary" @click="showBatchStatus('待分派')">批量分派</el-button>
        <el-button size="small" type="warning" @click="showBatchStatus('已转办')">批量转办</el-button>
        <el-button size="small" type="success" @click="showBatchStatus('已回访')">批量回访</el-button>
        <el-button size="small" @click="clearSelection">取消选择</el-button>
      </div>

      <el-tabs v-model="activeGroup" @tab-change="handleGroupChange">
        <el-tab-pane label="全部" name="all" />
        <el-tab-pane :label="`逾期 (${grouped.overdue.length})`" name="overdue" />
        <el-tab-pane :label="`临期 (${grouped.expiring.length})`" name="expiring" />
        <el-tab-pane :label="`正常 (${grouped.normal.length})`" name="normal" />
      </el-tabs>

      <el-table
        :data="displayList"
        @selection-change="handleSelectionChange"
        row-key="id"
        stripe
        style="width: 100%"
      >
        <el-table-column type="selection" width="50" />
        <el-table-column label="验收单号" prop="order_no" width="170">
          <template #default="{ row }">
            <el-link type="primary" @click="goDetail(row.id)">{{ row.order_no }}</el-link>
          </template>
        </el-table-column>
        <el-table-column label="药材名称" prop="herb_name" width="120" />
        <el-table-column label="批次号" prop="batch_no" width="140" />
        <el-table-column label="数量" width="100">
          <template #default="{ row }">{{ row.quantity }} {{ row.unit }}</template>
        </el-table-column>
        <el-table-column label="供应商" prop="supplier" show-overflow-tooltip />
        <el-table-column label="入库日期" width="120">
          <template #default="{ row }">{{ formatDate(row.incoming_date) }}</template>
        </el-table-column>
        <el-table-column label="预计完成" width="120">
          <template #default="{ row }">
            <span :class="{ danger: row.is_overdue, warning: row.is_expiring && !row.is_overdue }">
              {{ formatDate(row.expected_date) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" effect="light">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="当前角色" prop="current_role" width="150">
          <template #default="{ row }">
            <el-tag size="small">{{ row.current_role }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常" width="100">
          <template #default="{ row }">
            <span v-if="row.is_overdue"><el-tag type="danger" size="small">逾期</el-tag></span>
            <span v-else-if="row.is_expiring"><el-tag type="warning" size="small">临期</el-tag></span>
            <span v-else-if="!row.evidence_complete"><el-tag type="info" size="small">缺证据</el-tag></span>
            <span v-else-if="row.correction_count > 0"><el-tag type="warning" size="small">补正{{ row.correction_count }}</el-tag></span>
            <span v-else><el-tag type="success" size="small">正常</el-tag></span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="goDetail(row.id)">详情</el-button>
            <template v-if="row.status === '待分派'">
              <el-button size="small" type="warning" link @click="showSingleStatus(row, '已转办')">转办</el-button>
            </template>
            <template v-else-if="row.status === '已转办'">
              <el-button size="small" type="success" link @click="showSingleStatus(row, '已回访')">回访</el-button>
              <el-button size="small" type="danger" link @click="showSingleStatus(row, '待分派')">退回</el-button>
            </template>
            <template v-else-if="row.status === '已回访'">
              <el-button size="small" type="warning" link @click="showSingleStatus(row, '已转办')">退回补正</el-button>
            </template>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="showCreate" title="新建药材验收单" width="600px" @closed="resetCreateForm">
      <el-form :model="createForm" :rules="createRules" ref="createFormRef" label-width="110px">
        <el-form-item label="药材名称" prop="herb_name">
          <el-input v-model="createForm.herb_name" placeholder="如：当归" />
        </el-form-item>
        <el-form-item label="批次号" prop="batch_no">
          <el-input v-model="createForm.batch_no" placeholder="如：DG20260501" />
        </el-form-item>
        <el-form-item label="数量" prop="quantity">
          <el-input-number v-model="createForm.quantity" :min="1" :max="9999" />
          <el-select v-model="createForm.unit" style="margin-left: 8px; width: 100px">
            <el-option label="kg" value="kg" />
            <el-option label="g" value="g" />
            <el-option label="箱" value="箱" />
            <el-option label="包" value="包" />
          </el-select>
        </el-form-item>
        <el-form-item label="供应商">
          <el-input v-model="createForm.supplier" placeholder="如：甘肃岷县药材合作社" />
        </el-form-item>
        <el-form-item label="入库日期" prop="incoming_date">
          <el-date-picker v-model="createForm.incoming_date" type="datetime" placeholder="选择入库日期" style="width: 100%" />
        </el-form-item>
        <el-form-item label="预计完成日期">
          <el-date-picker v-model="createForm.expected_date" type="date" placeholder="选择预计完成日期" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreate = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">提交</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showStatusDialog" :title="`状态变更 - ${statusForm.target_status}`" width="500px">
      <el-form label-width="90px">
        <el-form-item label="目标状态">
          <el-tag :type="statusType(statusForm.target_status)">{{ statusForm.target_status }}</el-tag>
        </el-form-item>
        <el-form-item label="操作人">
          <el-input v-model="statusForm.operator_name" disabled />
        </el-form-item>
        <el-form-item label="角色">
          <el-input v-model="statusForm.operator_role" disabled />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="statusForm.remark" type="textarea" :rows="3" placeholder="请输入备注说明（可选）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showStatusDialog = false">取消</el-button>
        <el-button type="primary" @click="submitStatus">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Download, Refresh, Document, Tickets, Clock, Warning, CircleCheck, DataLine } from '@element-plus/icons-vue'
import { api } from '@/api'
import { useStore } from '@/store'

const router = useRouter()
const { state } = useStore()

const filters = reactive({ status: '', current_role: '', keyword: '' })
const abnormalFilter = ref('')
const selectedIds = ref([])
const displayList = ref([])
const grouped = reactive({ overdue: [], expiring: [], normal: [] })
const activeGroup = ref(localStorage.getItem('acceptance_active_group') || 'all')
const stats = reactive({ total: 0, pending: 0, transferred: 0, visited: 0, overdue: 0, expiring: 0, abnormal: 0 })

const showCreate = ref(false)
const createFormRef = ref(null)
const createForm = reactive({
  herb_name: '', batch_no: '', quantity: 1, unit: 'kg',
  supplier: '', incoming_date: new Date(), expected_date: null
})
const createRules = {
  herb_name: [{ required: true, message: '请输入药材名称', trigger: 'blur' }],
  batch_no: [{ required: true, message: '请输入批次号', trigger: 'blur' }],
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }],
  incoming_date: [{ required: true, message: '请选择入库日期', trigger: 'change' }]
}

const showStatusDialog = ref(false)
const statusForm = reactive({
  target_status: '', operator_name: '', operator_role: '', remark: '', ids: [], singleRow: null
})

const statCards = [
  { key: 'total', label: '全部单据', icon: Tickets, color: '#409EFF' },
  { key: 'pending', label: '待分派', icon: Clock, color: '#E6A23C' },
  { key: 'transferred', label: '已转办', icon: Document, color: '#909399' },
  { key: 'visited', label: '已回访', icon: CircleCheck, color: '#67C23A' },
  { key: 'overdue', label: '逾期', icon: Warning, color: '#F56C6C' },
  { key: 'abnormal', label: '异常', icon: DataLine, color: '#F56C6C' }
]

const statusType = (s) => ({ '待分派': 'warning', '已转办': 'info', '已回访': 'success' }[s] || '')

const formatDate = (d) => d ? new Date(d).toLocaleDateString('zh-CN') : '-'

const goDetail = (id) => router.push(`/acceptance/${id}`)

const applyAbnormalFilter = () => {
  const v = abnormalFilter.value
  filters.is_overdue = v === 'overdue' ? true : undefined
  filters.is_expiring = v === 'expiring' ? true : undefined
  loadData()
}

const quickFilter = (stat) => {
  if (stat.key === 'overdue') {
    activeGroup.value = 'overdue'
  } else if (stat.key === 'pending') {
    filters.status = '待分派'
    activeGroup.value = 'all'
    loadData()
  } else if (stat.key === 'transferred') {
    filters.status = '已转办'
    activeGroup.value = 'all'
    loadData()
  } else if (stat.key === 'visited') {
    filters.status = '已回访'
    activeGroup.value = 'all'
    loadData()
  } else if (stat.key === 'abnormal') {
    abnormalFilter.value = 'abnormal'
    applyAbnormalFilter()
  }
}

const handleGroupChange = () => {
  localStorage.setItem('acceptance_active_group', activeGroup.value)
}

const loadData = async () => {
  const params = { ...filters }
  if (abnormalFilter.value === 'abnormal') params.abnormal = true
  const [listData, statData, groupedData] = await Promise.all([
    api.listAcceptances(params),
    api.getStatistics(),
    api.listAcceptancesGrouped()
  ])
  displayList.value = listData
  Object.assign(stats, statData)
  Object.assign(grouped, groupedData)
}

const computeDisplay = computed(() => {
  if (activeGroup.value === 'all') return displayList.value
  return grouped[activeGroup.value] || []
})

watch(activeGroup, () => {})

const handleSelectionChange = (rows) => {
  selectedIds.value = rows.map(r => r.id)
}
const clearSelection = () => { selectedIds.value = [] }

const showSingleStatus = (row, target) => {
  statusForm.target_status = target
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.ids = [row.id]
  statusForm.singleRow = row
  statusForm.remark = ''
  showStatusDialog.value = true
}

const showBatchStatus = (target) => {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请先选择单据')
    return
  }
  statusForm.target_status = target
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.ids = [...selectedIds.value]
  statusForm.singleRow = null
  statusForm.remark = ''
  showStatusDialog.value = true
}

const submitStatus = async () => {
  if (statusForm.ids.length === 1) {
    await api.updateStatus(statusForm.ids[0], {
      target_status: statusForm.target_status,
      operator_name: statusForm.operator_name,
      operator_role: statusForm.operator_role,
      remark: statusForm.remark
    })
    ElMessage.success('状态更新成功')
  } else {
    const res = await api.batchUpdateStatus({
      ids: statusForm.ids,
      target_status: statusForm.target_status,
      operator_name: statusForm.operator_name,
      operator_role: statusForm.operator_role,
      remark: statusForm.remark
    })
    ElMessage.success(res.message)
  }
  showStatusDialog.value = false
  selectedIds.value = []
  loadData()
}

const resetCreateForm = () => {
  Object.assign(createForm, {
    herb_name: '', batch_no: '', quantity: 1, unit: 'kg',
    supplier: '', incoming_date: new Date(), expected_date: null
  })
  createFormRef.value?.resetFields()
}

const submitCreate = async () => {
  await createFormRef.value?.validate()
  const data = { ...createForm, created_by: state.user?.full_name }
  await api.createAcceptance(data)
  ElMessage.success('创建成功')
  showCreate.value = false
  loadData()
}

const handleExport = () => {
  api.exportCsv()
  ElMessage.success('导出任务已发起')
}

onMounted(loadData)
</script>

<style scoped>
.stats-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
}
.stat-card {
  cursor: pointer;
  transition: transform 0.2s;
}
.stat-card:hover {
  transform: translateY(-2px);
}
.stat-content {
  display: flex;
  align-items: center;
  gap: 16px;
}
.stat-info {
  flex: 1;
}
.stat-value {
  font-size: 28px;
  font-weight: bold;
  line-height: 1.2;
}
.stat-label {
  font-size: 13px;
  color: #909399;
  margin-top: 4px;
}
.batch-bar {
  background: #ecf5ff;
  padding: 10px 16px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 10px;
}
.danger { color: #F56C6C; font-weight: 500; }
.warning { color: #E6A23C; font-weight: 500; }
</style>
