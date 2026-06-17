<template>
  <div class="task-list-page">
    <div class="page-header">
      <h2>促销任务列表</h2>
      <div class="header-actions">
        <el-button v-if="currentRole === 'buyer'" type="primary" @click="goToCreate">
          <el-icon><Plus /></el-icon>登记促销任务
        </el-button>
        <el-button @click="refreshList">
          <el-icon><Refresh /></el-icon>刷新
        </el-button>
      </div>
    </div>

    <el-card class="filter-card">
      <el-form :inline="true" :model="filterForm" @submit.prevent>
        <el-form-item label="状态">
          <el-select v-model="filterForm.status" placeholder="全部状态" clearable style="width: 140px">
            <el-option label="待分派" value="pending_assign" />
            <el-option label="已转办" value="assigned" />
            <el-option label="处理中" value="in_progress" />
            <el-option label="待复核" value="pending_review" />
            <el-option label="已回访" value="reviewed" />
            <el-option label="已退回" value="returned" />
            <el-option label="已归档" value="completed" />
          </el-select>
        </el-form-item>
        <el-form-item label="门店">
          <el-select v-model="filterForm.store" placeholder="全部门店" clearable style="width: 140px">
            <el-option v-for="s in stores" :key="s" :label="s" :value="s" />
          </el-select>
        </el-form-item>
        <el-form-item label="当前角色">
          <el-select v-model="filterForm.current_role" placeholder="全部" clearable style="width: 140px">
            <el-option label="采购员" value="buyer" />
            <el-option label="门店主管" value="store_manager" />
            <el-option label="区域督导" value="area_supervisor" />
          </el-select>
        </el-form-item>
        <el-form-item label="逾期级别">
          <el-select v-model="filterForm.overdue_level" placeholder="全部" clearable style="width: 140px">
            <el-option label="正常" value="normal" />
            <el-option label="临期" value="warning" />
            <el-option label="逾期" value="overdue" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键词">
          <el-input v-model="filterForm.keyword" placeholder="任务编号/标题" clearable style="width: 200px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="searchTasks">
            <el-icon><Search /></el-icon>搜索
          </el-button>
          <el-button @click="resetFilter">
            <el-icon><RefreshLeft /></el-icon>重置
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="table-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <el-checkbox v-model="isAllSelected" :indeterminate="isIndeterminate" @change="handleCheckAll">
            全选
          </el-checkbox>
          <span class="selected-count">已选 {{ selectedIds.length }} 项</span>
        </div>
        <div class="toolbar-right">
          <el-dropdown v-if="selectedIds.length > 0" @command="handleBatchAction">
            <el-button type="primary">
              批量操作 <el-icon class="el-icon--right"><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-if="currentRole === 'buyer'" command="assign">
                  批量分派
                </el-dropdown-item>
                <el-dropdown-item v-if="currentRole === 'store_manager'" command="submit-review">
                  批量提交复核
                </el-dropdown-item>
                <el-dropdown-item v-if="currentRole === 'area_supervisor'" command="review">
                  批量复核
                </el-dropdown-item>
                <el-dropdown-item v-if="currentRole === 'buyer'" command="archive">
                  批量归档
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>

      <el-table
        ref="tableRef"
        :data="taskList"
        stripe
        style="width: 100%"
        @selection-change="handleSelectionChange"
        @row-click="goToDetail"
        row-key="id"
      >
        <el-table-column type="selection" width="55" @click.stop />
        <el-table-column prop="task_no" label="任务编号" width="170" />
        <el-table-column prop="title" label="任务标题" min-width="200" show-overflow-tooltip />
        <el-table-column prop="category" label="品类" width="100" />
        <el-table-column prop="store" label="门店" width="120" />
        <el-table-column label="促销时间" width="200">
          <template #default="{ row }">
            <span>{{ row.start_date }} 至 {{ row.end_date }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)" size="small">
              {{ getStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="逾期级别" width="90">
          <template #default="{ row }">
            <el-tag v-if="row.overdue_level !== 'normal'" :type="getOverdueType(row.overdue_level)" size="small">
              {{ getOverdueLabel(row.overdue_level) }}
            </el-tag>
            <span v-else class="normal-text">正常</span>
          </template>
        </el-table-column>
        <el-table-column label="处理人" width="100">
          <template #default="{ row }">
            <span v-if="row.current_role === 'buyer'">{{ row.buyer_name || '-' }}</span>
            <span v-else-if="row.current_role === 'store_manager'">{{ row.store_manager_name || '-' }}</span>
            <span v-else-if="row.current_role === 'area_supervisor'">{{ row.area_supervisor_name || '-' }}</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="deadline" label="截止日期" width="120" />
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click.stop="goToDetail(row)">
              详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-dialog v-model="batchAssignVisible" title="批量分派" width="500px">
      <el-form :model="batchAssignForm" label-width="100px">
        <el-form-item label="门店主管">
          <el-select v-model="batchAssignForm.store_manager_id" placeholder="请选择门店主管" style="width: 100%">
            <el-option
              v-for="u in storeManagers"
              :key="u.id"
              :label="`${u.name} (${u.store || ''})`"
              :value="u.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="处理截止">
          <el-date-picker
            v-model="batchAssignForm.process_deadline"
            type="datetime"
            placeholder="选择截止时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="batchAssignForm.remark" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="batchAssignVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmBatchAssign">确认分派</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="batchResultVisible" title="批量操作结果" width="600px">
      <div class="batch-result">
        <p>成功: <span style="color: #67c23a; font-weight: 600">{{ batchResult.success_count }}</span> 个</p>
        <p>失败: <span style="color: #f56c6c; font-weight: 600">{{ batchResult.failed_count }}</span> 个</p>
        <el-table v-if="batchResult.failed_details?.length" :data="batchResult.failed_details" size="small" border>
          <el-table-column prop="task_id" label="任务ID" width="80" />
          <el-table-column prop="task_no" label="任务编号" width="170" />
          <el-table-column prop="reason" label="失败原因" />
        </el-table>
      </div>
      <template #footer>
        <el-button type="primary" @click="batchResultVisible = false">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref, reactive, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listTasks, listStores, batchOperation } from '../api/task'
import { listUsers as apiListUsers } from '../api/user'
import { useUserStore } from '../store/user'
import { storeToRefs } from 'pinia'
import { STATUS_MAP, OVERDUE_MAP } from '../utils/constants'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const { currentUser, currentRole } = storeToRefs(userStore)

const taskList = ref([])
const stores = ref([])
const storeManagers = ref([])
const selectedIds = ref([])
const isAllSelected = ref(false)
const isIndeterminate = ref(false)

const filterForm = reactive({
  status: '',
  store: '',
  current_role: '',
  overdue_level: '',
  keyword: ''
})

const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0
})

const batchAssignVisible = ref(false)
const batchAssignForm = reactive({
  store_manager_id: null,
  process_deadline: '',
  remark: ''
})

const batchResultVisible = ref(false)
const batchResult = reactive({
  success_count: 0,
  failed_count: 0,
  failed_details: []
})

const getStatusLabel = (status) => STATUS_MAP[status]?.label || status
const getStatusType = (status) => STATUS_MAP[status]?.type || 'info'
const getOverdueLabel = (level) => OVERDUE_MAP[level]?.label || level
const getOverdueType = (level) => OVERDUE_MAP[level]?.type || 'info'

const loadTasks = async () => {
  try {
    const params = {
      ...filterForm,
      page: pagination.page,
      page_size: pagination.pageSize
    }
    Object.keys(params).forEach(key => {
      if (!params[key]) delete params[key]
    })
    const res = await listTasks(params)
    taskList.value = res.data?.list || []
    pagination.total = res.data?.total || 0
  } catch (e) {
    console.error('加载任务列表失败', e)
  }
}

const loadStores = async () => {
  try {
    const res = await listStores()
    stores.value = res.data || []
  } catch (e) {
    console.error('加载门店列表失败', e)
  }
}

const loadStoreManagers = async () => {
  try {
    const res = await apiListUsers('store_manager')
    storeManagers.value = res.data || []
  } catch (e) {
    console.error('加载门店主管列表失败', e)
  }
}

const searchTasks = () => {
  pagination.page = 1
  loadTasks()
}

const resetFilter = () => {
  filterForm.status = ''
  filterForm.store = ''
  filterForm.current_role = ''
  filterForm.overdue_level = ''
  filterForm.keyword = ''
  pagination.page = 1
  loadTasks()
}

const refreshList = () => {
  loadTasks()
  ElMessage.success('已刷新')
}

const handleSelectionChange = (selection) => {
  selectedIds.value = selection.map(item => item.id)
  isAllSelected.value = selection.length === taskList.value.length && selection.length > 0
  isIndeterminate.value = selection.length > 0 && selection.length < taskList.value.length
}

const handleCheckAll = (val) => {
  const table = document.querySelector('.el-table__body-wrapper')
  if (val) {
    selectedIds.value = taskList.value.map(item => item.id)
  } else {
    selectedIds.value = []
  }
}

const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  loadTasks()
}

const handlePageChange = (page) => {
  pagination.page = page
  loadTasks()
}

const goToCreate = () => {
  router.push('/tasks/create')
}

const goToDetail = (row) => {
  router.push(`/tasks/${row.id}`)
}

const handleBatchAction = async (command) => {
  if (command === 'assign') {
    loadStoreManagers()
    batchAssignVisible.value = true
  } else if (command === 'review') {
    await ElMessageBox.confirm(
      `确定要批量复核选中的 ${selectedIds.value.length} 个任务吗？`,
      '批量复核',
      { type: 'warning' }
    )
    executeBatchOperation('review')
  } else if (command === 'archive') {
    await ElMessageBox.confirm(
      `确定要批量归档选中的 ${selectedIds.value.length} 个任务吗？`,
      '批量归档',
      { type: 'warning' }
    )
    executeBatchOperation('archive')
  } else if (command === 'submit-review') {
    await ElMessageBox.confirm(
      `确定要批量提交复核选中的 ${selectedIds.value.length} 个任务吗？`,
      '批量提交',
      { type: 'warning' }
    )
    executeBatchOperation('submit-review')
  }
}

const confirmBatchAssign = async () => {
  if (!batchAssignForm.store_manager_id) {
    ElMessage.warning('请选择门店主管')
    return
  }
  if (!batchAssignForm.process_deadline) {
    ElMessage.warning('请选择处理截止时间')
    return
  }
  batchAssignVisible.value = false
  executeBatchOperation('assign', {
    store_manager_id: batchAssignForm.store_manager_id,
    process_deadline: batchAssignForm.process_deadline
  })
}

const executeBatchOperation = async (action, extra = {}) => {
  try {
    const data = {
      task_ids: selectedIds.value,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      action,
      ...extra
    }
    const res = await batchOperation(data)
    Object.assign(batchResult, res.data)
    batchResultVisible.value = true
    loadTasks()
    selectedIds.value = []
  } catch (e) {
    console.error('批量操作失败', e)
  }
}

watch(() => route.query, (query) => {
  if (query.status) {
    filterForm.status = query.status
  }
  if (query.overdue_level) {
    filterForm.overdue_level = query.overdue_level
  }
  pagination.page = 1
  loadTasks()
}, { immediate: true })

onMounted(() => {
  loadStores()
})
</script>

<style scoped>
.task-list-page {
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
.table-card {
  margin-bottom: 0;
}
.table-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid #ebeef5;
}
.toolbar-left {
  display: flex;
  align-items: center;
  gap: 16px;
}
.selected-count {
  color: #909399;
  font-size: 14px;
}
.normal-text {
  color: #909399;
  font-size: 12px;
}
.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
.batch-result p {
  margin: 0 0 12px 0;
}
</style>
