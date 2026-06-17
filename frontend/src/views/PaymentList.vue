<template>
  <div class="page-container">
    <div class="page-header">
      <div>
        <h2 class="page-title">付款申请单</h2>
        <el-tag size="small" type="info" effect="plain" style="margin-top: 6px">当前视角：{{ userStore.userRoleLabel }}</el-tag>
      </div>
      <div class="header-actions">
        <el-button type="primary" :icon="Upload" @click="handleMockImport">模拟批量导入</el-button>
      </div>
    </div>

    <el-row :gutter="16" style="margin-bottom: 16px">
      <el-col :span="4">
        <div class="stat-card" style="border-top: 3px solid #e6a23c" @click="switchTab('pending_assignment')">
          <div class="stat-label">待分派</div>
          <div class="stat-value" style="color: #e6a23c">{{ statistics.pending_assignment || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card" style="border-top: 3px solid #409eff" @click="switchTab('transferred')">
          <div class="stat-label">已转办</div>
          <div class="stat-value" style="color: #409eff">{{ statistics.transferred || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card" style="border-top: 3px solid #67c23a" @click="switchTab('revisited')">
          <div class="stat-label">已回访</div>
          <div class="stat-value" style="color: #67c23a">{{ statistics.revisited || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card" style="border-top: 3px solid #f56c6c">
          <div class="stat-label">异常事项</div>
          <div class="stat-value" style="color: #f56c6c">{{ abnormal.total || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="3">
        <div class="stat-card" style="border-top: 3px solid #e6a23c">
          <div class="stat-label">逾期</div>
          <div class="stat-value" style="color: #e6a23c; font-size: 22px">{{ abnormal.overdue || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="3">
        <div class="stat-card" style="border-top: 3px solid #f56c6c">
          <div class="stat-label">缺证据</div>
          <div class="stat-value" style="color: #f56c6c; font-size: 22px">{{ abnormal.evidence_missing || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card" style="border-top: 3px solid #e6a23c">
          <div class="stat-label">待补正</div>
          <div class="stat-value" style="color: #e6a23c; font-size: 22px">{{ abnormal.need_rectify || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card" style="border-top: 3px solid #909399">
          <div class="stat-label">版本冲突</div>
          <div class="stat-value" style="color: #909399; font-size: 22px">{{ abnormal.version_conflict || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card" style="border-top: 3px solid #8c6d1f">
          <div class="stat-label">导入异常</div>
          <div class="stat-value" style="color: #8c6d1f; font-size: 22px">{{ abnormal.import_failed || 0 }}</div>
        </div>
      </el-col>
    </el-row>

    <div class="card-section">
      <div class="tab-action-bar">
        <el-input
          v-model="keyword"
          placeholder="搜索申请单号/申请人/合同号/收款方"
          :prefix-icon="Search"
          clearable
          style="width: 320px"
          @clear="loadList"
          @keyup.enter="loadList"
        />
        <el-button :icon="Search" type="primary" @click="loadList">搜索</el-button>
      </div>

      <el-tabs v-model="activeTab" @tab-change="handleTabChange">
        <el-tab-pane label="待分派" name="pending_assignment" />
        <el-tab-pane label="已转办" name="transferred" />
        <el-tab-pane label="已回访" name="revisited" />
      </el-tabs>

      <el-table :data="list" v-loading="loading" stripe style="width: 100%">
        <el-table-column prop="application_no" label="申请单号" width="180" fixed>
          <template #default="{ row }">
            <el-link type="primary" @click="goDetail(row.id)">{{ row.application_no }}</el-link>
          </template>
        </el-table-column>
        <el-table-column prop="applicant_name" label="申请人" width="100" />
        <el-table-column prop="applicant_department" label="申请部门" width="120" />
        <el-table-column prop="payment_amount" label="付款金额" width="140">
          <template #default="{ row }">
            <span style="font-weight: 600; color: #f56c6c">¥{{ Number(row.payment_amount).toLocaleString() }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="contract_no" label="合同号" width="150" />
        <el-table-column prop="payee_name" label="收款单位" width="160" />
        <el-table-column label="当前阶段" width="110">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ stageLabel(row.current_stage) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常标记" width="200">
          <template #default="{ row }">
            <div style="display: flex; gap: 4px; flex-wrap: wrap">
              <el-tag v-if="row.is_overdue" size="small" type="danger" effect="dark">逾期</el-tag>
              <el-tag v-if="row.evidence_missing" size="small" type="warning" effect="dark">缺证据</el-tag>
              <el-tag v-if="row.need_rectify" size="small" type="warning">待补正</el-tag>
              <el-tag v-if="row.has_version_conflict" size="small" type="danger">版本冲突</el-tag>
              <el-tag v-if="row.failed_reason" size="small" type="info">导入异常</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="170">
          <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="goDetail(row.id)">查看详情</el-button>
            <el-button
              v-if="canAssign(row)"
              size="small"
              type="primary"
              link
              @click="openAssign(row)"
            >分派</el-button>
            <el-button
              v-if="canRectify(row)"
              size="small"
              type="warning"
              link
              @click="goRectify(row.id)"
            >补正</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div style="margin-top: 16px; display: flex; justify-content: flex-end">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="size"
          :page-sizes="[10, 20, 50]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @current-change="loadList"
          @size-change="loadList"
        />
      </div>
    </div>

    <el-dialog v-model="assignDialog" title="分派处理人" width="480px">
      <el-form :model="assignForm" label-width="80px">
        <el-form-item label="申请单号">
          <span>{{ assignRow?.application_no }}</span>
        </el-form-item>
        <el-form-item label="分派给" required>
          <el-select v-model="assignForm.assigned_to" placeholder="请选择处理人" style="width: 100%">
            <el-option
              v-for="u in accountants"
              :key="u.id"
              :label="`${u.name} (${roleLabel(u.role)})`"
              :value="u.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="assignForm.remark" type="textarea" :rows="3" placeholder="请输入分派备注（选填）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="assignDialog = false">取消</el-button>
        <el-button type="primary" :loading="assignLoading" @click="submitAssign">确定分派</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Upload } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { useSystemStore } from '@/stores/system'
import { getPayments, getUsers, assignPayment, mockBatchImport } from '@/api'
import {
  PaymentStatusLabel, PaymentStatusType,
  ProcessStageLabel, UserRoleLabel
} from '@/types'

const router = useRouter()
const userStore = useUserStore()
const systemStore = useSystemStore()

const loading = ref(false)
const list = ref([])
const total = ref(0)
const page = ref(1)
const size = ref(10)
const keyword = ref('')
const activeTab = ref('pending_assignment')
const statistics = ref({})
const abnormal = ref({ total: 0, overdue: 0, need_rectify: 0, version_conflict: 0, evidence_missing: 0, import_failed: 0 })

const accountants = ref([])
const assignDialog = ref(false)
const assignLoading = ref(false)
const assignRow = ref(null)
const assignForm = reactive({ assigned_to: null, remark: '' })

const statusLabel = (s) => PaymentStatusLabel[s] || s
const statusType = (s) => PaymentStatusType[s] || 'info'
const stageLabel = (s) => ProcessStageLabel[s] || s
const roleLabel = (r) => UserRoleLabel[r] || r
const formatDate = (d) => d ? d.replace('T', ' ').substring(0, 16) : ''

const switchTab = (tab) => {
  if (activeTab.value === tab) return
  activeTab.value = tab
  page.value = 1
  loadList()
}

const loadList = async () => {
  loading.value = true
  try {
    const res = await getPayments({
      status: activeTab.value,
      keyword: keyword.value,
      page: page.value,
      size: size.value
    })
    list.value = res.list
    total.value = res.total
    statistics.value = res.statistics || {}
    if (res.abnormal) {
      abnormal.value = { ...abnormal.value, ...res.abnormal }
    }
  } finally {
    loading.value = false
  }
}

const handleTabChange = () => {
  page.value = 1
  loadList()
}

const goDetail = (id) => router.push(`/payments/${id}`)
const goRectify = (id) => router.push(`/rectify?id=${id}`)

const canAssign = (row) => {
  return userStore.userRole === 'reimbursement_staff' && row.status === 'pending_assignment'
}

const canRectify = (row) => {
  return (row.need_rectify || row.evidence_missing || row.failed_reason) &&
         userStore.userRole === 'reimbursement_staff'
}

const openAssign = async (row) => {
  assignRow.value = row
  assignForm.assigned_to = null
  assignForm.remark = ''
  if (accountants.value.length === 0) {
    accountants.value = await getUsers()
  }
  assignDialog.value = true
}

const submitAssign = async () => {
  if (!assignForm.assigned_to) {
    ElMessage.warning('请选择处理人')
    return
  }
  assignLoading.value = true
  try {
    await assignPayment(assignRow.value.id, assignForm)
    ElMessage.success('分派成功')
    assignDialog.value = false
    loadList()
  } finally {
    assignLoading.value = false
  }
}

const handleMockImport = async () => {
  await ElMessageBox.confirm(
    '将模拟导入一批付款申请单（包含成功和失败的样例），是否继续？',
    '模拟批量导入',
    { type: 'info' }
  )
  const res = await mockBatchImport()
  ElMessage.success(`导入完成：成功 ${res.success} 条，失败 ${res.failed} 条`)
  loadList()
  setTimeout(() => router.push(`/imports/${res.batch_id}`), 1000)
}

onMounted(async () => {
  await systemStore.ensureLoaded()
  activeTab.value = systemStore.roleDefault(userStore.userRole) || 'pending_assignment'
  await loadList()
})
</script>
