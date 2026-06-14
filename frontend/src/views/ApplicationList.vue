<template>
  <div class="application-list-page">
    <div class="page-header">
      <div>
        <div class="page-title">申请列表</div>
        <div class="page-subtitle">管理所有补课申请和课时核销记录</div>
      </div>
      <div class="header-actions">
        <el-button :icon="Download" plain @click="handleExport">导出</el-button>
        <el-button type="primary" :icon="Plus" @click="openCreateDialog">
          新建申请
        </el-button>
      </div>
    </div>

    <div class="filter-card card-shadow filter-bar-compact">
      <el-form :inline="true" :model="filterForm" class="filter-form">
        <el-form-item label="责任人">
          <el-select
            v-model="filterForm.assigneeId"
            placeholder="全部班主任"
            clearable
            style="width: 160px"
          >
            <el-option
              v-for="item in teacherOptions"
              :key="item.id || item.value"
              :label="item.name || item.label"
              :value="item.id || item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="优先级">
          <el-select v-model="filterForm.priority" placeholder="全部" clearable style="width: 120px">
            <el-option label="高优先级" value="high" />
            <el-option label="中优先级" value="medium" />
            <el-option label="低优先级" value="low" />
          </el-select>
        </el-form-item>

        <el-form-item label="截止时间">
          <el-date-picker
            v-model="filterForm.deadlineRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="状态">
          <el-checkbox-group v-model="filterForm.statusList" class="status-check-group">
            <el-checkbox label="pending_submit">待提交</el-checkbox>
            <el-checkbox label="pending_accept">待接单</el-checkbox>
            <el-checkbox label="accepted">处理中</el-checkbox>
            <el-checkbox label="verified">待复核</el-checkbox>
            <el-checkbox label="returned">已退回</el-checkbox>
            <el-checkbox label="archived">已归档</el-checkbox>
            <el-checkbox label="rejected">已驳回</el-checkbox>
          </el-checkbox-group>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :icon="Search" @click="handleSearch">搜索</el-button>
          <el-button :icon="Refresh" @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <div class="filter-actions">
        <el-tag type="info" effect="plain">
          共 {{ totalCount }} 条记录
        </el-tag>
      </div>
    </div>

    <div class="table-card card-shadow" v-loading="loading">
      <el-table
        ref="tableRef"
        :data="tableData"
        style="width: 100%"
        :header-cell-style="{ background: '#fafafa', color: '#606266' }"
        @selection-change="handleSelectionChange"
        @row-dblclick="goToDetail"
        stripe
      >
        <el-table-column type="selection" width="50" />
        <el-table-column label="申请编号" width="140" prop="code" fixed="left">
          <template #default="{ row }">
            <span class="app-id-text">{{ row.code }}</span>
          </template>
        </el-table-column>
        <el-table-column label="学生信息" width="180">
          <template #default="{ row }">
            <div class="student-info">
              <el-avatar :size="36" :style="{ background: getAvatarColor(row.studentName) }">
                {{ (row.studentName || '学').charAt(0) }}
              </el-avatar>
              <div class="student-meta">
                <div class="student-name">{{ row.studentName }}</div>
                <div class="student-grade">{{ row.grade }} {{ row.className || '' }}</div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="课程" width="100" prop="courseType" />
        <el-table-column label="版本号" width="90">
          <template #default="{ row }">
            <el-tag type="info" size="small" effect="plain">v{{ row.version || 1 }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="100">
          <template #default="{ row }">
            <PriorityTag :priority="row.priority" />
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <StatusBadge :status="row.status" />
          </template>
        </el-table-column>
        <el-table-column label="截止时间" width="180">
          <template #default="{ row }">
            <DeadlineTag :deadline="row.deadline" />
          </template>
        </el-table-column>
        <el-table-column label="创建人" width="110">
          <template #default="{ row }">
            {{ row.creator?.name || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="班主任" width="110">
          <template #default="{ row }">
            {{ row.assignee?.name || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">
            {{ String(row.createdAt || '').slice(0, 16).replace('T', ' ') || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="goToDetail(row)">
              详情
            </el-button>
            <el-button
              v-if="canEdit(row)"
              type="success"
              link
              size="small"
              @click.stop="handleEdit(row)"
            >
              编辑
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrap">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="totalCount"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </div>

    <div class="float-action-bar" v-if="selectedCount > 0">
      <div class="bar-left">
        <el-checkbox
          v-model="allSelected"
          :indeterminate="isIndeterminate"
          @change="handleCheckAll"
        >
          <span class="select-tip">
            已选择 <span class="select-count">{{ selectedCount }}</span> 条
          </span>
        </el-checkbox>
        <el-divider direction="vertical" />
        <el-button link type="primary" @click="handleClearSelection">取消选择</el-button>
      </div>
      <div class="bar-right">
        <el-button type="primary" plain :icon="Check" @click="handleBatchAccept" :loading="batchLoading">
          批量接单
        </el-button>
        <el-button type="warning" plain :icon="RefreshLeft" @click="handleBatchReturn" :loading="batchLoading">
          批量退回
        </el-button>
        <el-button type="danger" plain :icon="Promotion" @click="handleBatchAdvanceOverdue" :loading="batchLoading">
          逾期批量推进
        </el-button>
        <el-button :icon="Download" plain type="success" @click="handleBatchExport">
          导出选中
        </el-button>
      </div>
    </div>

    <el-dialog
      v-model="dialogVisible"
      title="新建申请"
      width="900px"
      destroy-on-close
      :close-on-click-modal="false"
    >
      <div class="form-container">
        <el-form :model="createForm" :rules="createRules" ref="createFormRef" label-width="110px">
          <el-row :gutter="20">
            <el-col :span="12">
              <el-form-item label="学生姓名" prop="studentName">
                <el-input v-model="createForm.studentName" placeholder="请输入学生姓名" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="年级" prop="grade">
                <el-select v-model="createForm.grade" placeholder="请选择年级" style="width: 100%">
                  <el-option label="一年级" value="一年级" />
                  <el-option label="二年级" value="二年级" />
                  <el-option label="三年级" value="三年级" />
                  <el-option label="四年级" value="四年级" />
                  <el-option label="五年级" value="五年级" />
                  <el-option label="六年级" value="六年级" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="课程类型" prop="courseType">
                <el-select v-model="createForm.courseType" placeholder="请选择课程" style="width: 100%">
                  <el-option label="语文" value="语文" />
                  <el-option label="数学" value="数学" />
                  <el-option label="英语" value="英语" />
                  <el-option label="物理" value="物理" />
                  <el-option label="化学" value="化学" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="指派班主任" prop="assigneeId">
                <el-select v-model="createForm.assigneeId" placeholder="请选择班主任" style="width: 100%">
                  <el-option
                    v-for="item in teacherOptions"
                    :key="item.id || item.value"
                    :label="item.name || item.label"
                    :value="item.id || item.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="优先级" prop="priority">
                <el-select v-model="createForm.priority" placeholder="请选择" style="width: 100%">
                  <el-option label="高优先级" value="high" />
                  <el-option label="中优先级" value="medium" />
                  <el-option label="低优先级" value="low" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="截止日期" prop="deadline">
                <el-date-picker
                  v-model="createForm.deadline"
                  type="date"
                  value-format="YYYY-MM-DD"
                  style="width: 100%"
                  placeholder="请选择截止日期"
                />
              </el-form-item>
            </el-col>
            <el-col :span="24">
              <el-form-item label="申请原因" prop="reason">
                <el-input
                  v-model="createForm.reason"
                  type="textarea"
                  :rows="3"
                  placeholder="请输入申请原因"
                />
              </el-form-item>
            </el-col>
          </el-row>
        </el-form>
      </div>
      <template #footer>
        <div class="dialog-footer-actions">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" @click="handleCreateSubmit">提交申请</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Plus,
  Download,
  Search,
  Refresh,
  Check,
  RefreshLeft,
  Promotion
} from '@element-plus/icons-vue'
import {
  getApplicationList,
  createApplication,
  batchProcess,
  batchAdvanceOverdue,
  exportApplications
} from '@/api/applications'
import { getClassTeacherList } from '@/api/users'
import { useUserStore, ROLE_TYPES } from '@/stores/user'
import PriorityTag from '@/components/PriorityTag.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import DeadlineTag from '@/components/DeadlineTag.vue'

const router = useRouter()
const userStore = useUserStore()

const tableRef = ref(null)
const loading = ref(false)
const batchLoading = ref(false)
const dialogVisible = ref(false)
const selectedRows = ref([])
const teacherOptions = ref([])

const filterForm = reactive({
  assigneeId: '',
  priority: '',
  deadlineRange: [],
  statusList: []
})

const pagination = reactive({
  page: 1,
  pageSize: 10
})

const tableData = ref([])
const totalCount = ref(0)

const createFormRef = ref(null)
const createForm = reactive({
  studentName: '',
  grade: '',
  courseType: '',
  assigneeId: '',
  priority: 'medium',
  deadline: '',
  reason: ''
})

const createRules = {
  studentName: [{ required: true, message: '请输入学生姓名', trigger: 'blur' }],
  grade: [{ required: true, message: '请选择年级', trigger: 'change' }],
  courseType: [{ required: true, message: '请选择课程', trigger: 'change' }],
  priority: [{ required: true, message: '请选择优先级', trigger: 'change' }],
  deadline: [{ required: true, message: '请选择截止日期', trigger: 'change' }]
}

const selectedCount = computed(() => selectedRows.value.length)
const allSelected = ref(false)
const isIndeterminate = ref(false)

const avatarColors = [
  '#409eff', '#67c23a', '#e6a23c', '#f56c6c', '#909399',
  '#a0522d', '#8e44ad', '#16a085', '#d35400', '#2980b9'
]

const getAvatarColor = (name) => {
  if (!name) return '#409eff'
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return avatarColors[Math.abs(hash) % avatarColors.length]
}

const canEdit = (row) => {
  return userStore.currentRole === ROLE_TYPES.TEACHER_AFFAIRS &&
    ['pending_submit', 'returned'].includes(row.status)
}

const fetchTeachers = async () => {
  try {
    const res = await getClassTeacherList()
    const data = res.data || res.result || res
    teacherOptions.value = Array.isArray(data) ? data : (data.list || [])
  } catch (err) {
    console.error('获取班主任列表失败', err)
    teacherOptions.value = []
  }
}

const buildParams = () => {
  const params = {
    page: pagination.page,
    pageSize: pagination.pageSize
  }
  if (filterForm.assigneeId) params.assigneeId = filterForm.assigneeId
  if (filterForm.priority) params.priority = filterForm.priority
  if (filterForm.statusList && filterForm.statusList.length > 0) {
    params.statusList = filterForm.statusList.join(',')
  }
  if (filterForm.deadlineRange && filterForm.deadlineRange.length === 2) {
    params.deadlineStart = filterForm.deadlineRange[0]
    params.deadlineEnd = filterForm.deadlineRange[1]
  }
  return params
}

const fetchList = async () => {
  loading.value = true
  try {
    const params = buildParams()
    const res = await getApplicationList(params)
    const data = res.data || res.result || res
    let list = []
    let total = 0
    if (Array.isArray(data)) {
      list = data
      total = data.length
    } else {
      list = data.list || data.records || data.rows || []
      total = typeof data.total === 'number' ? data.total : (data.totalCount || list.length)
    }
    tableData.value = list
    totalCount.value = total
  } catch (err) {
    console.error('获取列表失败', err)
    tableData.value = []
    totalCount.value = 0
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  pagination.page = 1
  fetchList()
}

const handleReset = () => {
  filterForm.assigneeId = ''
  filterForm.priority = ''
  filterForm.deadlineRange = []
  filterForm.statusList = []
  pagination.page = 1
  fetchList()
}

const handleSelectionChange = (rows) => {
  selectedRows.value = rows
  const selCount = rows.length
  allSelected.value = selCount === tableData.value.length && selCount > 0
  isIndeterminate.value = selCount > 0 && selCount < tableData.value.length
}

const handleCheckAll = (checked) => {
  if (checked) {
    tableRef.value?.toggleAllSelection()
  } else {
    handleClearSelection()
  }
}

const handleClearSelection = () => {
  tableRef.value?.clearSelection()
}

const handlePageChange = (page) => {
  pagination.page = page
  fetchList()
}

const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  fetchList()
}

const goToDetail = (row) => {
  router.push(`/applications/${row.id}`)
}

const openCreateDialog = () => {
  Object.assign(createForm, {
    studentName: '',
    grade: '',
    courseType: '',
    assigneeId: '',
    priority: 'medium',
    deadline: '',
    reason: ''
  })
  dialogVisible.value = true
}

const handleEdit = (row) => {
  router.push(`/applications/${row.id}`)
}

const handleCreateSubmit = async () => {
  if (!createFormRef.value) return
  try {
    await createFormRef.value.validate()
    const payload = {
      studentName: createForm.studentName,
      grade: createForm.grade,
      courseType: createForm.courseType,
      assigneeId: createForm.assigneeId,
      priority: createForm.priority,
      deadline: createForm.deadline,
      reason: createForm.reason,
      originalDate: createForm.deadline,
      makeUpDate: createForm.deadline,
      startTime: '09:00',
      endTime: '10:30',
      creatorId: userStore.currentUser?.id || 1
    }
    const res = await createApplication(payload)
    ElMessage.success('创建申请成功')
    dialogVisible.value = false
    fetchList()
    const newId = res?.id
    if (newId) {
      router.push(`/applications/${newId}`)
    }
  } catch (err) {
    if (err !== false) {
      console.error('创建失败', err)
    }
  }
}

const classifyExceptionFromReason = (reason) => {
  const r = (reason || '').toLowerCase()
  if (r.includes('材料') || r.includes('证据') || r.includes('附件') || r.includes('凭证') || r.includes('证明') || r.includes('签字')) {
    return 'material'
  }
  if (r.includes('权限') || r.includes('角色') || r.includes('无权') || r.includes('越权')) {
    return 'permission'
  }
  if (r.includes('时间') || r.includes('逾期') || r.includes('截止') || r.includes('期限') || r.includes('超时')) {
    return 'time'
  }
  return 'status'
}

const handleBatchAccept = async () => {
  if (selectedCount.value === 0) return
  batchLoading.value = true
  try {
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    
    const idList = selectedRows.value.map(r => r.id)
    const items = selectedRows.value.map(r => ({
      id: r.id,
      version: r.version || 1,
      leaveProof: r.leaveProof || undefined,
      makeUpProof: r.makeUpProof || undefined,
      parentConfirm: r.parentConfirm,
      hoursUsed: r.hoursUsed || undefined
    }))
    const operatorData = {
      status: 'accepted',
      operatorId,
      version: 1,
      remark: '批量接单'
    }
    const res = await batchProcess({ idList, operatorData, items })
    const success = res?.success || []
    const failed = res?.failed || []
    
    if (success.length > 0) {
      ElMessage.success(`✅ 成功接单 ${success.length} 条：${success.map(s=>s.code).join(', ')}`)
    }
    if (failed.length > 0) {
      failed.slice(0, 4).forEach(f => {
        ElMessage.error(`❌ [${f.code || f.id}] ${f.errorCategory}：${f.errorMessage}`)
      })
      if (failed.length > 4) {
        ElMessage.warning(`...还有 ${failed.length - 4} 条未显示`)
      }
    }
    handleClearSelection()
    fetchList()
  } catch (err) {
    console.error('批量接单失败', err)
    ElMessage.error('批量接单失败，请重试')
  } finally {
    batchLoading.value = false
  }
}

const handleBatchReturn = async () => {
  if (selectedCount.value === 0) return
  try {
    const { value: reason } = await ElMessageBox.prompt(
      `请填写批量退回原因（${selectedCount.value} 条）`,
      '批量退回确认',
      {
        confirmButtonText: '确认退回',
        cancelButtonText: '取消',
        inputType: 'textarea',
        inputPlaceholder: '请输入退回原因（系统将自动分类）',
        inputValidator: (v) => !!v || '请填写退回原因'
      }
    )
    batchLoading.value = true
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    
    const idList = selectedRows.value.map(r => r.id)
    const items = selectedRows.value.map(r => ({
      id: r.id,
      version: r.version || 1,
      exceptionType: classifyExceptionFromReason(reason)
    }))
    const operatorData = {
      status: 'returned',
      operatorId,
      version: 1,
      remark: reason,
      exceptionType: classifyExceptionFromReason(reason)
    }
    const res = await batchProcess({ idList, operatorData, items })
    const success = res?.success || []
    const failed = res?.failed || []
    
    if (success.length > 0) {
      ElMessage.success(`✅ 成功退回 ${success.length} 条：${success.map(s=>s.code).join(', ')}`)
    }
    if (failed.length > 0) {
      failed.slice(0, 4).forEach(f => {
        ElMessage.error(`❌ [${f.code || f.id}] ${f.errorCategory}：${f.errorMessage}`)
      })
      if (failed.length > 4) {
        ElMessage.warning(`...还有 ${failed.length - 4} 条未显示`)
      }
    }
    handleClearSelection()
    fetchList()
  } catch (err) {
    if (err !== 'cancel' && err !== false) {
      console.error('批量退回失败', err)
      ElMessage.error('批量退回失败，请重试')
    }
  } finally {
    batchLoading.value = false
  }
}

const handleBatchAdvanceOverdue = async () => {
  try {
    await ElMessageBox.confirm(
      '系统将扫描所有逾期申请并逐条进行拦截验证，不会实际修改状态。确认继续？',
      '逾期批量推进（验证）',
      {
        type: 'warning',
        confirmButtonText: '开始扫描',
        cancelButtonText: '取消'
      }
    )
    batchLoading.value = true
    const operatorId = userStore.currentUser?.id || 2
    const res = await batchAdvanceOverdue({ operatorId })
    const list = Array.isArray(res) ? res : (res.data || res.result || res)
    const arr = Array.isArray(list) ? list : (list.list || [])
    if (arr.length === 0) {
      ElMessage.success('无逾期申请，全部正常')
    } else {
      ElMessage.warning(`扫描完成：${arr.length} 条逾期申请全部被拦截，请逐条处理时限问题`)
      arr.slice(0, 3).forEach(b => {
        ElMessage({ type: 'error', message: `${b.code || b.id}: ${b.blockedReason || '逾期拦截'}`, showClose: true })
      })
    }
    handleClearSelection()
    fetchList()
  } catch (err) {
    if (err !== 'cancel') {
      console.error('逾期批量推进失败', err)
      ElMessage.error('逾期批量推进失败，请重试')
    }
  } finally {
    batchLoading.value = false
  }
}

const handleExport = async () => {
  try {
    const params = buildParams()
    await exportApplications(params)
    ElMessage.success('正在导出全部数据...')
  } catch (err) {
    console.error('导出失败', err)
  }
}

const handleBatchExport = () => {
  ElMessage.success(`正在导出 ${selectedCount.value} 条数据...`)
}

onMounted(() => {
  fetchTeachers()
  fetchList()
})
</script>

<style scoped lang="scss">
.application-list-page {
  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 16px;

    .page-title {
      font-size: 22px;
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 4px;
    }

    .page-subtitle {
      font-size: 13px;
      color: #909399;
    }

    .header-actions {
      display: flex;
      gap: 10px;
    }
  }

  .filter-bar-compact {
    background: #fff;
    border-radius: 8px;
    padding: 16px 20px;
    margin-bottom: 16px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 16px;

    .filter-form {
      flex: 1;
      min-width: 0;
      margin: 0;

      :deep(.el-form-item) {
        margin-bottom: 0;
        margin-right: 16px;
      }
    }

    .status-check-group {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      max-width: 460px;
    }

    .filter-actions {
      display: flex;
      gap: 8px;
      padding-top: 2px;
    }
  }

  .table-card {
    background: #fff;
    border-radius: 8px;
    padding: 16px;
    margin-bottom: 80px;

    .app-id-text {
      font-family: 'SF Mono', Consolas, monospace;
      color: #409eff;
      font-weight: 500;
    }

    .student-info {
      display: flex;
      align-items: center;
      gap: 10px;

      .student-meta {
        .student-name {
          font-weight: 500;
          color: #303133;
          margin-bottom: 2px;
        }

        .student-grade {
          font-size: 12px;
          color: #909399;
        }
      }
    }

    .pagination-wrap {
      display: flex;
      justify-content: flex-end;
      padding-top: 20px;
    }
  }

  .float-action-bar {
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 28px;
    background: linear-gradient(135deg, #ffffff 0%, #f0f7ff 100%);
    border: 2px solid #409eff;
    border-radius: 50px;
    box-shadow: 0 8px 32px rgba(64, 158, 255, 0.25);
    min-width: 760px;

    .bar-left {
      display: flex;
      align-items: center;
      gap: 12px;

      .select-tip {
        color: #606266;

        .select-count {
          color: #409eff;
          font-weight: 700;
          font-size: 18px;
          margin: 0 2px;
        }
      }
    }

    .bar-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }
  }

  .form-container {
    .dialog-footer-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 16px;
      border-top: 1px solid #f0f0f0;
      margin-top: 12px;
    }
  }
}
</style>
