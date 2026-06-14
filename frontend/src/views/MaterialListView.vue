<template>
  <div class="page-container">
    <el-card class="page-card mb-20" shadow="never">
      <el-form :inline="true" :model="searchForm" class="search-form">
        <el-form-item label="状态">
          <el-select
            v-model="searchForm.status"
            placeholder="请选择状态"
            clearable
            style="width: 160px"
          >
            <el-option
              v-for="item in statusOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="案件号">
          <el-input
            v-model="searchForm.case_no"
            placeholder="请输入案件号"
            clearable
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="批次号">
          <el-input
            v-model="searchForm.batch_no"
            placeholder="请输入批次号"
            clearable
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="创建时间">
          <el-date-picker
            v-model="searchForm.dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="page-card" shadow="never">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <el-button
            type="primary"
            :icon="Plus"
            @click="handleCreate"
            v-if="userStore.role === 'clerk'"
          >
            新建材料单
          </el-button>
          <el-upload
            class="upload-btn"
            :show-file-list="false"
            :before-upload="handleBatchImport"
            accept=".xlsx,.xls"
          >
            <el-button type="success" :icon="UploadFilled">批量导入</el-button>
          </el-upload>
          <el-dropdown
            trigger="click"
            @command="handleBatchProcess"
            :disabled="selectedIds.length === 0"
          >
            <el-button type="warning" :icon="Operation">
              批量处理
              <el-icon class="el-icon--right"><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="transfer" v-if="userStore.role === 'supervisor'">批量转办</el-dropdown-item>
                <el-dropdown-item command="return" v-if="userStore.role === 'supervisor'">批量退回</el-dropdown-item>
                <el-dropdown-item command="review" v-if="userStore.role === 'reviewer'">批量复核归档</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <span v-if="selectedIds.length > 0" class="selected-info">
            已选择 {{ selectedIds.length }} 项
          </span>
        </div>
        <div class="toolbar-right">
          <el-button :icon="Refresh" circle @click="loadData" />
        </div>
      </div>

      <el-table
        ref="tableRef"
        :data="tableData"
        v-loading="loading"
        border
        stripe
        style="width: 100%"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="50" align="center" />
        <el-table-column label="案件号" prop="case_no" width="160" />
        <el-table-column label="标题" prop="title" min-width="220" show-overflow-tooltip />
        <el-table-column label="原告" prop="plaintiff" width="100" />
        <el-table-column label="被告" prop="defendant" width="140" show-overflow-tooltip />
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)" effect="light">
              {{ getStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="当前处理人" prop="current_handler_name" width="110" />
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">
            {{ formatTime(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="截止时间" width="170">
          <template #default="{ row }">
            {{ formatTime(row.deadline) }}
          </template>
        </el-table-column>
        <el-table-column label="是否逾期" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.is_overdue ? 'danger' : 'success'" effect="plain">
              {{ row.is_overdue ? '逾期' : '正常' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleView(row)">查看</el-button>
            <el-button
              v-if="userStore.role === 'clerk' && row.status === 'returned'"
              link
              type="warning"
              @click="handleSupplement(row)"
            >补正</el-button>
            <el-button
              v-if="userStore.role === 'supervisor' && row.status === 'pending'"
              link
              type="primary"
              @click="handleTransfer(row)"
            >转办</el-button>
            <el-button
              v-if="userStore.role === 'supervisor' && row.status === 'pending'"
              link
              type="danger"
              @click="handleReturn(row)"
            >退回</el-button>
            <el-button
              v-if="userStore.role === 'reviewer' && row.status === 'transferred'"
              link
              type="success"
              @click="handleReview(row)"
            >复核归档</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.page_size"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-dialog
      v-model="processDialog.visible"
      :title="processDialog.title"
      width="500px"
    >
      <el-form :model="processDialog.form" label-width="80px">
        <el-form-item label="处理意见" required>
          <el-input
            v-model="processDialog.form.remark"
            type="textarea"
            :rows="4"
            placeholder="请输入处理意见"
          />
        </el-form-item>
        <el-form-item v-if="processDialog.type === 'transfer'" label="处理人">
          <el-input v-model="processDialog.form.handler" placeholder="请输入处理人姓名" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="processDialog.visible = false">取消</el-button>
        <el-button type="primary" @click="confirmProcess">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Plus,
  UploadFilled,
  Operation,
  ArrowDown,
  Refresh
} from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import { useUserStore } from '@/stores/user'
import { getStatusLabel, getStatusType, STATUS_OPTIONS } from '@/types'
import {
  getMaterialList,
  supplementMaterial,
  transferMaterial,
  returnMaterial,
  reviewMaterial
} from '@/api/materials'

const router = useRouter()
const userStore = useUserStore()

const tableRef = ref(null)
const loading = ref(false)
const tableData = ref([])
const selectedIds = ref([])

const searchForm = reactive({
  status: '',
  case_no: '',
  batch_no: '',
  dateRange: []
})

const pagination = reactive({
  page: 1,
  page_size: 10,
  total: 0
})

const statusOptions = STATUS_OPTIONS

const processDialog = reactive({
  visible: false,
  title: '',
  type: '',
  ids: [],
  row: null,
  form: {
    remark: '',
    handler: ''
  }
})

function formatTime(time) {
  if (!time) return ''
  return dayjs(time).format('YYYY-MM-DD HH:mm:ss')
}

async function loadData() {
  loading.value = true
  try {
    const params = {
      status: searchForm.status || undefined,
      batch_no: searchForm.batch_no || undefined,
      page: pagination.page,
      page_size: pagination.page_size
    }
    const res = await getMaterialList(params)
    tableData.value = res.items || []
    pagination.total = res.total || 0
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  pagination.page = 1
  loadData()
}

function handleReset() {
  searchForm.status = ''
  searchForm.case_no = ''
  searchForm.batch_no = ''
  searchForm.dateRange = []
  pagination.page = 1
  loadData()
}

function handleSelectionChange(selection) {
  selectedIds.value = selection.map(item => item.id)
}

function handleSizeChange(size) {
  pagination.page = 1
  pagination.page_size = size
  loadData()
}

function handlePageChange(page) {
  pagination.page = page
  loadData()
}

function handleView(row) {
  router.push(`/materials/${row.id}`)
}

function handleCreate() {
  ElMessage.info('新建材料单功能')
}

async function handleBatchImport(file) {
  try {
    await ElMessageBox.confirm(`确定导入文件：${file.name}？`, '批量导入', {
      type: 'info'
    })
    ElMessage.success('批量导入任务已提交，请前往批量导入结果查看')
    router.push('/batch-import')
  } catch (e) {
    console.log('取消导入')
  }
  return false
}

function handleBatchProcess(command) {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请先选择要处理的项')
    return
  }
  const titleMap = {
    transfer: '批量转办',
    return: '批量退回',
    review: '批量复核归档'
  }
  processDialog.visible = true
  processDialog.title = titleMap[command] || '批量处理'
  processDialog.type = command
  processDialog.ids = [...selectedIds.value]
  processDialog.row = null
  processDialog.form = { remark: '', handler: '' }
}

function handleSupplement(row) {
  openProcessDialog('补正材料', 'supplement', [row.id], row)
}

function handleTransfer(row) {
  openProcessDialog('转办', 'transfer', [row.id], row)
}

function handleReturn(row) {
  openProcessDialog('退回补正', 'return', [row.id], row)
}

function handleReview(row) {
  openProcessDialog('复核归档', 'review', [row.id], row)
}

function openProcessDialog(title, type, ids, row) {
  processDialog.visible = true
  processDialog.title = title
  processDialog.type = type
  processDialog.ids = ids
  processDialog.row = row
  processDialog.form = { remark: '', handler: '' }
}

async function confirmProcess() {
  if (!processDialog.form.remark) {
    ElMessage.warning('请输入处理意见')
    return
  }
  try {
    const id = processDialog.ids[0]
    const version = processDialog.row?.version || 1
    const data = {
      version,
      remark: processDialog.form.remark
    }
    if (processDialog.type === 'supplement') {
      data.evidence_list = []
      await supplementMaterial(id, data)
    } else if (processDialog.type === 'transfer') {
      await transferMaterial(id, data)
    } else if (processDialog.type === 'return') {
      await returnMaterial(id, data)
    } else if (processDialog.type === 'review') {
      await reviewMaterial(id, data)
    }
    ElMessage.success(`${processDialog.title}操作成功`)
    processDialog.visible = false
    if (tableRef.value) tableRef.value.clearSelection()
    selectedIds.value = []
    loadData()
  } catch (e) {
    console.error(e)
  }
}

onMounted(() => {
  loadData()
})
</script>

<style scoped>
.search-form {
  display: flex;
  flex-wrap: wrap;
}

.table-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.selected-info {
  color: #909399;
  font-size: 14px;
}

.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.upload-btn :deep(.el-upload) {
  display: inline-flex;
}
</style>
