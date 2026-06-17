<template>
  <div class="audit-log-page">
    <div class="page-header">
      <h2>审计轨迹</h2>
      <el-button @click="loadLogs">
        <el-icon><Refresh /></el-icon>刷新
      </el-button>
    </div>

    <el-card class="filter-card">
      <el-form :inline="true" :model="filterForm" @submit.prevent>
        <el-form-item label="任务编号">
          <el-input v-model="filterForm.task_no" placeholder="请输入任务编号" clearable style="width: 180px" />
        </el-form-item>
        <el-form-item label="操作人">
          <el-input v-model="filterForm.operator_name" placeholder="请输入操作人" clearable style="width: 140px" />
        </el-form-item>
        <el-form-item label="操作类型">
          <el-select v-model="filterForm.action" placeholder="全部类型" clearable style="width: 140px">
            <el-option label="创建" value="create" />
            <el-option label="分派" value="assign" />
            <el-option label="处理" value="process" />
            <el-option label="提交复核" value="submit" />
            <el-option label="复核" value="review" />
            <el-option label="退回" value="return" />
            <el-option label="归档" value="archive" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="searchLogs">
            <el-icon><Search /></el-icon>搜索
          </el-button>
          <el-button @click="resetFilter">
            <el-icon><RefreshLeft /></el-icon>重置
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card>
      <el-table :data="logList" stripe style="width: 100%">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="task_id" label="任务ID" width="80" />
        <el-table-column label="操作人" width="120">
          <template #default="{ row }">
            <div class="operator-cell">
              <span>{{ row.operator_name }}</span>
              <el-tag size="small" type="info">{{ getRoleLabel(row.operator_role) }}</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作类型" width="100">
          <template #default="{ row }">
            <el-tag :type="getActionType(row.action)" size="small">
              {{ getActionLabel(row.action) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态变更" width="200">
          <template #default="{ row }">
            <span v-if="row.from_status" class="status-text">
              {{ getStatusLabel(row.from_status) }}
            </span>
            <el-icon v-if="row.from_status" class="arrow-icon"><ArrowRight /></el-icon>
            <el-tag :type="getStatusType(row.to_status)" size="small">
              {{ getStatusLabel(row.to_status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="200" show-overflow-tooltip />
        <el-table-column prop="evidence_url" label="证据" width="100">
          <template #default="{ row }">
            <el-link v-if="row.evidence_url" type="primary" :href="row.evidence_url" target="_blank">
              查看
            </el-link>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="操作时间" width="180" />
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
import { getTaskAuditLogs } from '../api/task'
import { STATUS_MAP, ROLE_MAP, ACTION_MAP } from '../utils/constants'

const logList = ref([])
const filterForm = reactive({
  task_no: '',
  operator_name: '',
  action: ''
})

const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0
})

const getStatusLabel = (status) => status ? (STATUS_MAP[status]?.label || status) : ''
const getStatusType = (status) => status ? (STATUS_MAP[status]?.type || 'info') : 'info'
const getRoleLabel = (role) => role ? (ROLE_MAP[role] || role) : ''
const getActionLabel = (action) => action ? (ACTION_MAP[action] || action) : ''

const getActionType = (action) => {
  const map = {
    create: 'primary',
    assign: 'warning',
    process: 'primary',
    submit: 'warning',
    review: 'success',
    return: 'danger',
    archive: 'info',
    correct: 'warning'
  }
  return map[action] || 'primary'
}

const loadLogs = async () => {
  try {
    logList.value = []
    pagination.total = 0
  } catch (e) {
    console.error('加载审计日志失败', e)
  }
}

const searchLogs = () => {
  pagination.page = 1
  loadLogs()
}

const resetFilter = () => {
  filterForm.task_no = ''
  filterForm.operator_name = ''
  filterForm.action = ''
  pagination.page = 1
  loadLogs()
}

const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  loadLogs()
}

const handlePageChange = (page) => {
  pagination.page = page
  loadLogs()
}

onMounted(() => {
  loadLogs()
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
}
.filter-card {
  margin-bottom: 16px;
}
.operator-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}
.status-text {
  color: #909399;
  font-size: 12px;
}
.arrow-icon {
  margin: 0 6px;
  color: #c0c4cc;
  font-size: 12px;
}
.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
