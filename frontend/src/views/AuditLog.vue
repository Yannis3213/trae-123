<template>
  <div class="audit-log-page">
    <div class="page-header">
      <h2>
        <el-icon><List /></el-icon>
        审计轨迹
      </h2>
      <el-button type="primary" @click="loadAuditLogs">
        <el-icon><Refresh /></el-icon>刷新
      </el-button>
    </div>

    <el-card class="filter-card" shadow="never">
      <el-form :inline="true" :model="filterForm" label-width="80px" class="filter-form">
        <el-form-item label="任务编号">
          <el-input
            v-model="filterForm.task_no"
            placeholder="输入任务编号"
            clearable
            style="width: 200px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item label="操作人">
          <el-input
            v-model="filterForm.operator_name"
            placeholder="输入操作人"
            clearable
            style="width: 140px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item label="角色">
          <el-select v-model="filterForm.operator_role" placeholder="全部" clearable style="width: 130px">
            <el-option label="采购员" value="buyer" />
            <el-option label="门店主管" value="store_manager" />
            <el-option label="区域督导" value="area_supervisor" />
          </el-select>
        </el-form-item>
        <el-form-item label="操作类型">
          <el-select v-model="filterForm.action" placeholder="全部" clearable style="width: 140px">
            <el-option v-for="(label, key) in ACTION_MAP" :key="key" :label="label" :value="key" />
          </el-select>
        </el-form-item>
        <el-form-item label="操作日期">
          <el-date-picker
            v-model="filterForm.dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始"
            end-placeholder="结束"
            value-format="YYYY-MM-DD"
            style="width: 260px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">
            <el-icon><Search /></el-icon>查询
          </el-button>
          <el-button @click="handleReset">
            <el-icon><RefreshLeft /></el-icon>重置
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="table-card">
      <div class="card-header">
        <div class="card-title">全量审计记录</div>
        <div class="card-stats">
          <el-tag type="info" size="small">共 {{ pagination.total }} 条</el-tag>
        </div>
      </div>

      <el-table :data="logList" stripe style="width: 100%" v-loading="loading">
        <el-table-column label="序号" type="index" width="70" align="center" />
        <el-table-column label="任务编号" width="160">
          <template #default="{ row }">
            <el-link
              v-if="row.task_no"
              type="primary"
              :underline="false"
              @click="goTaskDetail(row.task_id)"
            >
              <el-icon><Document /></el-icon>
              {{ row.task_no }}
            </el-link>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作人" width="160">
          <template #default="{ row }">
            <div class="operator-cell">
              <el-avatar
                :size="28"
                :style="{ backgroundColor: getRoleColor(row.operator_role) }"
                class="avatar"
              >
                {{ row.operator_name.charAt(0) }}
              </el-avatar>
              <div class="operator-info">
                <div class="operator-name">{{ row.operator_name }}</div>
                <el-tag size="small" effect="plain" :type="getRoleTagType(row.operator_role)">
                  {{ getRoleLabel(row.operator_role) }}
                </el-tag>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作类型" width="110">
          <template #default="{ row }">
            <el-tag
              size="small"
              effect="dark"
              :style="{ backgroundColor: getActionColor(row.action), borderColor: getActionColor(row.action) }"
            >
              {{ getActionLabel(row.action) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态变更" width="230">
          <template #default="{ row }">
            <div class="status-change">
              <el-tag
                v-if="row.from_status"
                :type="getStatusType(row.from_status)"
                effect="plain"
                size="small"
              >
                {{ getStatusLabel(row.from_status) }}
              </el-tag>
              <el-icon v-if="row.from_status" class="arrow-right"><Right /></el-icon>
              <el-tag :type="getStatusType(row.to_status)" size="small">
                {{ getStatusLabel(row.to_status) }}
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注说明" min-width="220" show-overflow-tooltip />
        <el-table-column label="证据材料" width="100" align="center">
          <template #default="{ row }">
            <div class="evidence-cell">
              <el-link
                v-if="row.evidence_url"
                type="primary"
                :href="row.evidence_url"
                target="_blank"
                :underline="false"
              >
                <el-icon><Paperclip /></el-icon>
                查看
              </el-link>
              <el-tag v-else size="small" type="info" effect="plain">无</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="证据ID" width="80" align="center">
          <template #default="{ row }">
            <span v-if="row.evidence_id" class="evidence-id">#{{ row.evidence_id }}</span>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作时间" width="170">
          <template #default="{ row }">
            <div class="time-cell">
              <el-icon><Clock /></el-icon>
              {{ row.created_at }}
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { listAllAuditLogs } from '../api/task'
import {
  STATUS_MAP,
  ROLE_MAP,
  ROLE_COLOR_MAP,
  ACTION_MAP,
  ACTION_COLOR_MAP
} from '../utils/constants'

const router = useRouter()

const logList = ref([])
const loading = ref(false)
const filterForm = reactive({
  task_no: '',
  operator_name: '',
  operator_role: '',
  action: '',
  dateRange: []
})

const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0
})

const getStatusLabel = (status) => (status && STATUS_MAP[status]) ? STATUS_MAP[status].label : status || ''
const getStatusType = (status) => (status && STATUS_MAP[status]) ? STATUS_MAP[status].type : 'info'
const getRoleLabel = (role) => ROLE_MAP[role] || role
const getRoleColor = (role) => ROLE_COLOR_MAP[role] || '#909399'
const getRoleTagType = (role) => {
  const map = {
    buyer: 'primary',
    store_manager: 'warning',
    area_supervisor: 'success'
  }
  return map[role] || 'info'
}
const getActionLabel = (action) => ACTION_MAP[action] || action
const getActionColor = (action) => ACTION_COLOR_MAP[action] || '#409eff'

const goTaskDetail = (taskId) => {
  router.push(`/tasks/${taskId}`)
}

const buildQueryParams = () => {
  const params = {
    page: pagination.page,
    page_size: pagination.pageSize
  }
  if (filterForm.task_no) params.task_no = filterForm.task_no
  if (filterForm.operator_name) params.operator_name = filterForm.operator_name
  if (filterForm.operator_role) params.operator_role = filterForm.operator_role
  if (filterForm.action) params.action = filterForm.action
  if (filterForm.dateRange && filterForm.dateRange.length === 2) {
    params.date_from = filterForm.dateRange[0]
    params.date_to = filterForm.dateRange[1]
  }
  return params
}

const loadAuditLogs = async () => {
  loading.value = true
  try {
    const params = buildQueryParams()
    const res = await listAllAuditLogs(params)
    if (res && res.code === 0) {
      logList.value = res.data.list || []
      pagination.total = res.data.total || 0
    } else {
      logList.value = []
      pagination.total = 0
    }
  } catch (e) {
    console.error('加载审计日志失败', e)
    logList.value = []
    pagination.total = 0
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  pagination.page = 1
  loadAuditLogs()
}

const handleReset = () => {
  filterForm.task_no = ''
  filterForm.operator_name = ''
  filterForm.operator_role = ''
  filterForm.action = ''
  filterForm.dateRange = []
  pagination.page = 1
  loadAuditLogs()
}

const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  loadAuditLogs()
}

const handlePageChange = (page) => {
  pagination.page = page
  loadAuditLogs()
}

onMounted(() => {
  loadAuditLogs()
})
</script>

<style scoped>
.audit-log-page {
  padding: 0;
}
.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}
.page-header h2 {
  margin: 0;
  color: #2b5f3e;
  display: flex;
  align-items: center;
  gap: 8px;
}
.filter-card {
  margin-bottom: 16px;
  border-radius: 10px;
}
.filter-form {
  display: flex;
  flex-wrap: wrap;
  row-gap: 12px;
}
.table-card {
  border-radius: 10px;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid #f0f0f0;
}
.card-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.operator-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}
.avatar {
  color: #fff;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.operator-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.operator-name {
  font-size: 13px;
  font-weight: 500;
  color: #303133;
}
.status-change {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.arrow-right {
  color: #c0c4cc;
  font-size: 14px;
}
.evidence-cell {
  display: flex;
  align-items: center;
  justify-content: center;
}
.evidence-id {
  font-family: monospace;
  font-size: 12px;
  color: #409eff;
  background: #ecf5ff;
  padding: 2px 6px;
  border-radius: 4px;
}
.muted {
  color: #c0c4cc;
}
.time-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #606266;
}
.pagination-wrapper {
  margin-top: 24px;
  display: flex;
  justify-content: flex-end;
}
</style>
