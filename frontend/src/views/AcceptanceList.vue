<template>
  <div>
    <div class="role-banner mb-16">
      <el-icon><UserFilled /></el-icon>
      <span>当前登录：<b>{{ state.user?.full_name }}</b>（{{ state.user?.role }}）</span>
      <el-tag size="small" type="primary" style="margin-left: 10px">{{ roleAction }}</el-tag>
    </div>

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
          <el-button v-if="canCreate" type="primary" :icon="Plus" @click="showCreate = true">新建验收单</el-button>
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
        <el-button v-if="canBatch('转办')" size="small" type="primary" @click="showBatchStatus('转办')">批量转办</el-button>
        <el-button v-if="canBatch('回访')" size="small" type="warning" @click="showBatchStatus('回访')">批量回访</el-button>
        <el-button v-if="canBatch('回退登记员')" size="small" type="danger" @click="showBatchStatus('回退登记员')">批量回退</el-button>
        <el-button v-if="canBatch('退回补正')" size="small" type="warning" @click="showBatchStatus('退回补正')">批量退回补正</el-button>
        <el-button v-if="canBatch('归档')" size="small" type="success" @click="showBatchStatus('归档')">批量归档</el-button>
        <el-button size="small" @click="clearSelection">取消选择</el-button>
      </div>

      <el-tabs v-model="activeGroup" @tab-change="handleGroupChange">
        <el-tab-pane label="全部" name="all" />
        <el-tab-pane :label="`逾期 (${grouped.overdue.length})`" name="overdue" />
        <el-tab-pane :label="`临期 (${grouped.expiring.length})`" name="expiring" />
        <el-tab-pane :label="`正常 (${grouped.normal.length})`" name="normal" />
      </el-tabs>

      <el-table
        :data="currentDisplayList"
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
            <el-tag size="small" :type="row.current_role === state.user?.role ? 'primary' : ''">{{ row.current_role }}</el-tag>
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
        <el-table-column label="操作" width="300" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="goDetail(row.id)">详情</el-button>
            <template v-if="row.status === '待分派'">
              <el-button v-if="canTransition(row.status, '已转办')" size="small" type="warning" link @click="showSingleStatus(row, '已转办')">转办</el-button>
              <el-button v-if="canDoctorConfirm" size="small" type="success" link @click="showDoctorConfirm(row)">医师确认</el-button>
            </template>
            <template v-else-if="row.status === '已转办'">
              <el-button v-if="canTransition(row.status, '已回访')" size="small" type="success" link @click="showSingleStatus(row, '已回访')">回访</el-button>
              <el-button v-if="canTransition(row.status, '待分派')" size="small" type="danger" link @click="showSingleStatus(row, '待分派')">回退</el-button>
              <el-button v-if="canReturnCorrection(row.status)" size="small" type="warning" link @click="showReturnCorrection(row)">退回补正</el-button>
              <el-button v-if="canPharmacyConfirm" size="small" type="success" link @click="showPharmacyConfirm(row)">药房确认</el-button>
            </template>
            <template v-else-if="row.status === '已回访'">
              <el-button v-if="canReturnCorrection(row.status)" size="small" type="warning" link @click="showReturnCorrection(row)">退回补正</el-button>
              <el-button v-if="canArchive" size="small" type="primary" link @click="showArchive(row)">归档</el-button>
              <el-button v-if="canPharmacyConfirm" size="small" type="success" link @click="showPharmacyConfirm(row)">药房确认</el-button>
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

    <el-dialog v-model="showStatusDialog" :title="statusDialogTitle" width="520px">
      <el-form label-width="100px">
        <el-form-item label="验收单号">
          <el-tag v-if="statusForm.singleRow">{{ statusForm.singleRow.order_no }}</el-tag>
          <span v-else>共 {{ statusForm.ids.length }} 条</span>
        </el-form-item>
        <el-form-item label="目标状态">
          <el-tag :type="statusType(statusForm.target_status)">{{ statusForm.target_status }}</el-tag>
        </el-form-item>
        <el-form-item label="操作人">
          <el-input v-model="statusForm.operator_name" disabled />
        </el-form-item>
        <el-form-item label="角色">
          <el-input v-model="statusForm.operator_role" disabled />
        </el-form-item>
        <el-form-item label="操作类型">
          <el-tag type="primary">{{ statusForm.action_type }}</el-tag>
        </el-form-item>
        <el-form-item label="备注说明" :required="statusForm.remark_required">
          <el-input v-model="statusForm.remark" type="textarea" :rows="3" :placeholder="statusForm.remark_placeholder" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showStatusDialog = false">取消</el-button>
        <el-button type="primary" @click="submitStatus">确认{{ statusForm.action_type }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, provide, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Download, Refresh, Document, Tickets, Clock, Warning, CircleCheck, DataLine, UserFilled } from '@element-plus/icons-vue'
import { api } from '@/api'
import { useStore } from '@/store'

const router = useRouter()
const route = useRoute()
const { state } = useStore()

const ROLE_PERMISSIONS = {
  '接诊助理': {
    can_create: true,
    can_edit: true,
    allowed_actions: [],
    allowed_batch_actions: [],
  },
  '药材验收登记员': {
    can_create: true,
    can_edit: true,
    allowed_actions: ['转办', '回退登记员', '补正提交'],
    allowed_batch_actions: ['转办', '回退登记员', '补正提交'],
    can_resolve_correction: true
  },
  '药材验收审核主管': {
    can_create: false,
    can_edit: true,
    allowed_actions: ['回访', '回退登记员', '退回补正'],
    allowed_batch_actions: ['回访', '回退登记员', '退回补正'],
    can_resolve_correction: false
  },
  '中医馆复核负责人': {
    can_create: false,
    can_edit: true,
    allowed_actions: ['退回补正', '归档'],
    allowed_batch_actions: ['退回补正', '归档'],
    can_resolve_correction: false
  },
  '坐诊医师': {
    can_create: false,
    can_edit: false,
    allowed_actions: ['医师确认'],
    allowed_batch_actions: [],
  },
  '药房管理员': {
    can_create: false,
    can_edit: false,
    allowed_actions: ['药房确认'],
    allowed_batch_actions: [],
  }
}

const currentRolePerm = computed(() => {
  return ROLE_PERMISSIONS[state.user?.role] || {}
})

const roleAction = computed(() => {
  const map = {
    '接诊助理': '负责登记入库',
    '药材验收登记员': '负责补正、分派',
    '药材验收审核主管': '负责办理、审核',
    '中医馆复核负责人': '负责归档、复核',
    '坐诊医师': '负责医师确认',
    '药房管理员': '负责药房确认'
  }
  return map[state.user?.role] || ''
})

const canCreate = computed(() => currentRolePerm.value.can_create)
const canDoctorConfirm = computed(() => currentRolePerm.value.allowed_actions?.includes('医师确认'))
const canPharmacyConfirm = computed(() => currentRolePerm.value.allowed_actions?.includes('药房确认'))
const canArchive = computed(() => currentRolePerm.value.allowed_actions?.includes('归档'))
const canResolveCorrection = computed(() => currentRolePerm.value.can_resolve_correction)

const ACTION_TARGET_MAP = {
  '转办': ['待分派', '已转办'],
  '回访': ['已转办', '已回访'],
  '回退登记员': ['已转办', '待分派'],
  '退回补正': [['已转办', '已转办'], ['已回访', '已回访'], ['已回访', '已转办']],
  '补正提交': [['待分派', '待分派'], ['已转办', '已转办'], ['已回访', '已回访']],
  '归档': ['已回访', '已回访'],
  '医师确认': ['待分派', '待分派'],
  '药房确认': [['已转办', '已转办'], ['已回访', '已回访']]
}

const canTransition = (from, to) => {
  const actions = currentRolePerm.value.allowed_actions || []
  return actions.some(action => {
    const map = ACTION_TARGET_MAP[action]
    if (!map) return false
    if (Array.isArray(map[0])) {
      return map.some(([f, t]) => f === from && t === to)
    }
    return map[0] === from && map[1] === to
  })
}

const canBatch = (action_type) => {
  const allowed = currentRolePerm.value.allowed_batch_actions || []
  return allowed.includes(action_type)
}

const canReturnCorrection = (status) => {
  const actions = currentRolePerm.value.allowed_actions || []
  if (!actions.includes('退回补正')) return false
  const map = ACTION_TARGET_MAP['退回补正']
  return map.some(([f, t]) => f === status)
}

const canAddCorrection = computed(() => {
  const actions = currentRolePerm.value.allowed_actions || []
  return actions.includes('退回补正') || actions.includes('补正提交')
})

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
  target_status: '',
  operator_name: '',
  operator_role: '',
  remark: '',
  remark_required: false,
  remark_placeholder: '',
  action_type: '',
  ids: [],
  singleRow: null
})

const statusDialogTitle = computed(() => {
  if (statusForm.ids.length > 1) {
    return `批量${statusForm.action_type} - ${statusForm.target_status}`
  }
  return `${statusForm.action_type} - ${statusForm.target_status}`
})

const currentDisplayList = computed(() => {
  if (activeGroup.value === 'all') return displayList.value
  if (activeGroup.value === 'overdue') return grouped.overdue
  if (activeGroup.value === 'expiring') return grouped.expiring
  if (activeGroup.value === 'normal') return grouped.normal
  return displayList.value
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

const reloadList = () => {
  loadData()
}

provide('reloadList', reloadList)

const handleSelectionChange = (rows) => {
  selectedIds.value = rows.map(r => r.id)
}
const clearSelection = () => { selectedIds.value = [] }

const showSingleStatus = (row, target) => {
  const actionMap = {
    '待分派→已转办': '转办',
    '已转办→已回访': '回访',
    '已转办→待分派': '回退登记员',
    '已回访→已转办': '退回补正'
  }
  statusForm.target_status = target
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.ids = [row.id]
  statusForm.singleRow = row
  statusForm.remark = ''
  statusForm.action_type = actionMap[`${row.status}→${target}`] || '状态变更'
  statusForm.remark_required = target === row.status
  statusForm.remark_placeholder = statusForm.remark_required ? '请填写备注说明（必填）' : '请输入备注说明（可选）'
  showStatusDialog.value = true
}

const showBatchStatus = (action_type) => {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请先选择单据')
    return
  }
  const actionTargetMap = {
    '转办': '已转办',
    '回访': '已回访',
    '回退登记员': '待分派',
    '退回补正': '已转办',
    '补正提交': '待分派',
    '归档': '已回访'
  }
  statusForm.target_status = actionTargetMap[action_type] || '已转办'
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.ids = [...selectedIds.value]
  statusForm.singleRow = null
  statusForm.remark = action_type === '退回补正' ? '退回补正：材料不完整，请补充' : ''
  statusForm.action_type = action_type
  statusForm.remark_required = ['退回补正', '补正提交', '归档'].includes(action_type)
  statusForm.remark_placeholder = statusForm.remark_required
    ? `请填写${action_type}说明（必填）`
    : '批量操作备注（可选）'
  showStatusDialog.value = true
}

const showReturnCorrection = (row) => {
  const targetMap = {
    '已转办': '已转办',
    '已回访': '已转办'
  }
  statusForm.target_status = targetMap[row.status] || row.status
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.ids = [row.id]
  statusForm.singleRow = row
  statusForm.remark = row.status === '已回访'
    ? '复核退回，需补正：'
    : '退回补正：'
  statusForm.action_type = '退回补正'
  statusForm.remark_required = true
  statusForm.remark_placeholder = row.status === '已回访'
    ? '请填写复核退回补正的具体原因（必填，将写入异常原因）'
    : '请填写退回补正的原因（必填）'
  showStatusDialog.value = true
}

const showDoctorConfirm = (row) => {
  statusForm.target_status = row.status
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.ids = [row.id]
  statusForm.singleRow = row
  statusForm.remark = '医师确认：该批次药材符合处方使用标准，同意验收'
  statusForm.action_type = '医师确认'
  statusForm.remark_required = true
  statusForm.remark_placeholder = '请填写医师确认意见（必填）'
  showStatusDialog.value = true
}

const showPharmacyConfirm = (row) => {
  statusForm.target_status = row.status
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.ids = [row.id]
  statusForm.singleRow = row
  statusForm.remark = '药房确认：已验收入库'
  statusForm.action_type = '药房确认'
  statusForm.remark_required = true
  statusForm.remark_placeholder = '请填写药房确认意见（必填）'
  showStatusDialog.value = true
}

const showArchive = (row) => {
  statusForm.target_status = row.status
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.ids = [row.id]
  statusForm.singleRow = row
  statusForm.remark = '归档完成：全部流程核对无误，正式归档'
  statusForm.action_type = '归档'
  statusForm.remark_required = true
  statusForm.remark_placeholder = '请填写归档说明（必填）'
  showStatusDialog.value = true
}

const submitStatus = async () => {
  if (statusForm.remark_required && !statusForm.remark) {
    ElMessage.warning('请填写备注说明')
    return
  }

  if (statusForm.ids.length === 1) {
    await api.updateStatus(statusForm.ids[0], {
      target_status: statusForm.target_status,
      operator_name: statusForm.operator_name,
      operator_role: statusForm.operator_role,
      remark: statusForm.remark,
      action_type: statusForm.action_type
    })
    ElMessage.success(`${statusForm.action_type}成功`)
  } else {
    try {
      const res = await api.batchUpdateStatus({
        ids: statusForm.ids,
        target_status: statusForm.target_status,
        operator_name: statusForm.operator_name,
        operator_role: statusForm.operator_role,
        remark: statusForm.remark,
        action_type: statusForm.action_type
      })
      if (res.failed_ids && res.failed_ids.length > 0) {
        const lines = res.failed_ids.map(f => `  · 单据${f.id}：${f.reason}`).join('\n')
        ElMessageBox.alert(
          `成功 ${res.success_count} 条，失败 ${res.failed_ids.length} 条：\n${lines}`,
          '批量部分完成',
          { type: 'warning', confirmButtonText: '知道了' }
        )
      } else {
        ElMessage.success(res.message)
      }
    } catch (e) {
      const detail = e?.response?.data?.detail
      if (detail && typeof detail === 'object' && detail.failed_ids && detail.failed_ids.length > 0) {
        const lines = detail.failed_ids.map(f => `  · 单据${f.id}：${f.reason}`).join('\n')
        ElMessageBox.alert(
          `批量${statusForm.action_type}失败：全部 ${detail.failed_ids.length} 条无可执行项。\n\n明细：\n${lines}`,
          '批量失败',
          { type: 'error', confirmButtonText: '知道了' }
        )
      }
    }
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

watch(() => route.query, (q) => {
  if (q.refresh === '1') {
    router.replace({ query: {} })
    loadData()
  }
}, { immediate: true })

onMounted(() => {
  if (!route.query.refresh) {
    loadData()
  }
})
</script>

<style scoped>
.role-banner {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  padding: 12px 20px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.role-banner b {
  color: #fff;
}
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
.mb-16 { margin-bottom: 16px; }
.mb-20 { margin-bottom: 20px; }
.mr-8 { margin-right: 8px; }
</style>
