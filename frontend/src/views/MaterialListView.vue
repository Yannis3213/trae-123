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
      v-model="createDialog.visible"
      title="新建材料单"
      width="800px"
      :close-on-click-modal="false"
    >
      <el-form ref="createFormRef" :model="createDialog.form" :rules="createRules" label-width="90px">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="案件号" prop="case_no">
              <el-input v-model="createDialog.form.case_no" placeholder="请输入案件号" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="截止时间" prop="deadline">
              <el-date-picker
                v-model="createDialog.form.deadline"
                type="datetime"
                placeholder="选择截止时间"
                value-format="YYYY-MM-DD HH:mm:ss"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="标题" prop="title">
          <el-input v-model="createDialog.form.title" placeholder="请输入标题" />
        </el-form-item>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="原告" prop="plaintiff">
              <el-input v-model="createDialog.form.plaintiff" placeholder="请输入原告" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="被告" prop="defendant">
              <el-input v-model="createDialog.form.defendant" placeholder="请输入被告" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="摘要" prop="brief">
          <el-input
            v-model="createDialog.form.brief"
            type="textarea"
            :rows="3"
            placeholder="请输入摘要"
          />
        </el-form-item>
        <el-divider content-position="left">证据清单</el-divider>
        <div class="evidence-toolbar">
          <el-button size="small" type="primary" :icon="Plus" @click="addEvidenceRow">
            添加证据
          </el-button>
        </div>
        <el-table :data="createDialog.form.evidence_list" border size="small">
          <el-table-column label="序号" type="index" width="60" align="center" />
          <el-table-column label="证据名称" min-width="180">
            <template #default="{ row }">
              <el-input v-model="row.name" size="small" placeholder="证据名称" />
            </template>
          </el-table-column>
          <el-table-column label="必填" width="80" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.required" />
            </template>
          </el-table-column>
          <el-table-column label="提供" width="80" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.provided" />
            </template>
          </el-table-column>
          <el-table-column label="核对" width="80" align="center">
            <template #default="{ row }">
              <el-switch v-model="row.verified" />
            </template>
          </el-table-column>
          <el-table-column label="备注" min-width="180">
            <template #default="{ row }">
              <el-input v-model="row.remark" size="small" placeholder="备注" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="80" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" @click="removeEvidenceRow($index)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-form>
      <template #footer>
        <el-button @click="createDialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="createDialog.submitting" @click="confirmCreate">提交</el-button>
      </template>
    </el-dialog>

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

    <el-dialog
      v-model="batchProcessDialog.visible"
      :title="batchProcessDialog.title"
      width="900px"
      :close-on-click-modal="false"
    >
      <el-steps :active="batchProcessDialog.step" finish-status="success" align-center>
        <el-step title="确认选中项" />
        <el-step title="输入处理意见" />
        <el-step title="确认提交" />
        <el-step title="执行结果" />
      </el-steps>

      <div class="batch-step-content">
        <div v-if="batchProcessDialog.step === 0">
          <el-alert
            title="将对以下选中的材料单执行批量操作"
            type="info"
            :closable="false"
            show-icon
            style="margin-bottom: 16px"
          />
          <el-table :data="batchProcessDialog.selectedRows" border size="small" max-height="360">
            <el-table-column label="ID" prop="id" width="80" />
            <el-table-column label="案件号" prop="case_no" width="150" />
            <el-table-column label="标题" prop="title" min-width="200" show-overflow-tooltip />
            <el-table-column label="状态" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="getStatusType(row.status)" effect="light" size="small">
                  {{ getStatusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="版本" prop="version" width="80" align="center" />
          </el-table>
        </div>

        <div v-if="batchProcessDialog.step === 1">
          <el-form :model="batchProcessDialog.form" label-width="80px">
            <el-form-item label="处理意见" required>
              <el-input
                v-model="batchProcessDialog.form.remark"
                type="textarea"
                :rows="5"
                placeholder="请输入处理意见（将应用于所有选中项）"
              />
            </el-form-item>
            <el-form-item v-if="batchProcessDialog.type === 'transfer'" label="处理人" required>
              <el-input v-model="batchProcessDialog.form.handler" placeholder="请输入处理人姓名" />
            </el-form-item>
          </el-form>
        </div>

        <div v-if="batchProcessDialog.step === 2">
          <el-alert
            title="请确认批量操作信息"
            type="warning"
            :closable="false"
            show-icon
            style="margin-bottom: 16px"
          />
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="操作类型">{{ batchProcessDialog.title }}</el-descriptions-item>
            <el-descriptions-item label="操作数量">{{ batchProcessDialog.selectedRows.length }} 条</el-descriptions-item>
            <el-descriptions-item label="处理意见">
              <div style="white-space: pre-wrap">{{ batchProcessDialog.form.remark }}</div>
            </el-descriptions-item>
            <el-descriptions-item v-if="batchProcessDialog.type === 'transfer'" label="处理人">
              {{ batchProcessDialog.form.handler }}
            </el-descriptions-item>
          </el-descriptions>
        </div>

        <div v-if="batchProcessDialog.step === 3">
          <el-row :gutter="16" style="margin-bottom: 16px">
            <el-col :span="8">
              <div class="result-stat total">
                <div class="stat-value">{{ batchProcessDialog.selectedRows.length }}</div>
                <div class="stat-label">总数</div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="result-stat success">
                <div class="stat-value">{{ batchProcessDialog.successList.length }}</div>
                <div class="stat-label">成功</div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="result-stat failed">
                <div class="stat-value">{{ batchProcessDialog.failedList.length }}</div>
                <div class="stat-label">失败</div>
              </div>
            </el-col>
          </el-row>
          <el-table :data="batchProcessDialog.resultList" border size="small" max-height="320">
            <el-table-column label="ID" prop="id" width="80" />
            <el-table-column label="案件号" prop="case_no" width="150" />
            <el-table-column label="状态" width="100" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.success" type="success" effect="light" size="small">成功</el-tag>
                <el-tag v-else type="danger" effect="light" size="small">失败</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="说明" min-width="300">
              <template #default="{ row }">
                <span v-if="row.success" style="color: #67C23A">操作成功</span>
                <span v-else style="color: #F56C6C">
                  [{{ row.error_code }}] {{ row.error_message }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" align="center" v-if="batchProcessDialog.failedList.length > 0">
              <template #default="{ row }">
                <el-button
                  v-if="!row.success"
                  link
                  type="primary"
                  size="small"
                  @click="retryBatchItem(row)"
                >重试</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>

      <template #footer>
        <div v-if="batchProcessDialog.step < 3">
          <el-button @click="batchProcessDialog.visible = false" v-if="batchProcessDialog.step === 0">取消</el-button>
          <el-button @click="batchPrevStep" v-if="batchProcessDialog.step > 0">上一步</el-button>
          <el-button type="primary" @click="batchNextStep">
            {{ batchProcessDialog.step === 2 ? '确认提交' : '下一步' }}
          </el-button>
        </div>
        <div v-else>
          <el-button type="primary" @click="closeBatchProcessDialog">完成</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted } from 'vue'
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
import * as XLSX from 'xlsx'
import { useUserStore } from '@/stores/user'
import { useMaterialStore } from '@/stores/material'
import { getStatusLabel, getStatusType, STATUS_OPTIONS } from '@/types'
import {
  getMaterialList,
  createMaterial,
  batchImportMaterial,
  batchProcessMaterial,
  supplementMaterial,
  transferMaterial,
  returnMaterial,
  reviewMaterial
} from '@/api/materials'

const router = useRouter()
const userStore = useUserStore()
const materialStore = useMaterialStore()

const tableRef = ref(null)
const createFormRef = ref(null)
const loading = ref(false)
const tableData = ref([])
const selectedIds = ref([])
const selectedRows = ref([])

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

const createDialog = reactive({
  visible: false,
  submitting: false,
  form: {
    case_no: '',
    title: '',
    plaintiff: '',
    defendant: '',
    brief: '',
    deadline: '',
    evidence_list: []
  }
})

const createRules = {
  case_no: [{ required: true, message: '请输入案件号', trigger: 'blur' }],
  title: [{ required: true, message: '请输入标题', trigger: 'blur' }],
  plaintiff: [{ required: true, message: '请输入原告', trigger: 'blur' }],
  defendant: [{ required: true, message: '请输入被告', trigger: 'blur' }],
  deadline: [{ required: true, message: '请选择截止时间', trigger: 'change' }]
}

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

const batchProcessDialog = reactive({
  visible: false,
  title: '',
  type: '',
  step: 0,
  selectedRows: [],
  form: {
    remark: '',
    handler: ''
  },
  submitting: false,
  resultList: [],
  successList: [],
  failedList: []
})

function formatTime(time) {
  if (!time) return ''
  return dayjs(time).format('YYYY-MM-DD HH:mm:ss')
}

function generateBatchNo() {
  return 'BATCH' + Date.now()
}

async function loadData() {
  loading.value = true
  try {
    const params = {
      status: searchForm.status || undefined,
      case_no: searchForm.case_no || undefined,
      batch_no: searchForm.batch_no || undefined,
      page: pagination.page,
      page_size: pagination.page_size
    }
    if (searchForm.dateRange && searchForm.dateRange.length === 2) {
      params.start_date = searchForm.dateRange[0]
      params.end_date = searchForm.dateRange[1]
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
  selectedRows.value = selection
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
  createDialog.visible = true
  createDialog.submitting = false
  createDialog.form = {
    case_no: '',
    title: '',
    plaintiff: '',
    defendant: '',
    brief: '',
    deadline: '',
    evidence_list: []
  }
  addEvidenceRow()
}

function addEvidenceRow() {
  createDialog.form.evidence_list.push({
    name: '',
    required: false,
    provided: false,
    verified: false,
    remark: ''
  })
}

function removeEvidenceRow(index) {
  createDialog.form.evidence_list.splice(index, 1)
}

async function confirmCreate() {
  if (!createFormRef.value) return
  try {
    await createFormRef.value.validate()
  } catch (e) {
    return
  }
  createDialog.submitting = true
  try {
    const data = {
      case_no: createDialog.form.case_no,
      title: createDialog.form.title,
      plaintiff: createDialog.form.plaintiff,
      defendant: createDialog.form.defendant,
      brief: createDialog.form.brief,
      deadline: createDialog.form.deadline,
      evidence_list: createDialog.form.evidence_list
    }
    await createMaterial(data)
    ElMessage.success('材料单创建成功')
    createDialog.visible = false
    loadData()
  } catch (e) {
    console.error(e)
  } finally {
    createDialog.submitting = false
  }
}

async function handleBatchImport(file) {
  try {
    const items = await parseExcel(file)
    if (!items || items.length === 0) {
      ElMessage.warning('Excel 文件中未解析到有效数据')
      return false
    }
    await ElMessageBox.confirm(
      `解析成功，共 ${items.length} 条数据，是否确认导入？`,
      '批量导入确认',
      { type: 'info', confirmButtonText: '确认导入', cancelButtonText: '取消' }
    )
    const batch_no = generateBatchNo()
    const importData = {
      batch_no,
      source: 'Excel导入',
      items
    }
    const res = await batchImportMaterial(importData)
    const result = {
      batch_no,
      source: 'Excel导入',
      file_name: file.name,
      import_time: new Date().toISOString(),
      total: items.length,
      success: res.success_count || 0,
      failed: res.failed_count || 0,
      warning: 0,
      success_list: res.success_list || [],
      failed_list: res.failed_list || [],
      items
    }
    localStorage.setItem('lastBatchImportResult', JSON.stringify(result))
    if (res.failed_count > 0) {
      ElMessage.warning(`导入完成：成功 ${res.success_count || 0} 条，失败 ${res.failed_count || 0} 条`)
    } else {
      ElMessage.success(`导入成功，共 ${res.success_count || items.length} 条`)
    }
    loadData()
    router.push('/batch-import')
  } catch (e) {
    if (e !== 'cancel') {
      console.error(e)
      ElMessage.error(e.message || '导入失败')
    }
  }
  return false
}

async function parseExcel(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result)
        const workbook = XLSX.read(data, { type: 'array' })
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
        const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 })
        if (jsonData.length < 2) {
          resolve([])
          return
        }
        const headers = jsonData[0]
        const headerMap = {}
        headers.forEach((h, i) => {
          const key = String(h || '').trim()
          headerMap[key] = i
        })
        const colMap = {
          case_no: headerMap['案件号'] ?? headerMap['case_no'] ?? 0,
          title: headerMap['标题'] ?? headerMap['title'] ?? 1,
          plaintiff: headerMap['原告'] ?? headerMap['plaintiff'] ?? 2,
          defendant: headerMap['被告'] ?? headerMap['defendant'] ?? 3,
          brief: headerMap['摘要'] ?? headerMap['brief'] ?? 4,
          deadline: headerMap['截止时间'] ?? headerMap['deadline'] ?? 5
        }
        const items = []
        for (let i = 1; i < jsonData.length; i++) {
          const row = jsonData[i]
          if (!row || row.length === 0 || !row[colMap.case_no]) continue
          let deadline = row[colMap.deadline]
          if (deadline) {
            if (typeof deadline === 'number') {
              deadline = XLSX.SSF.format('YYYY-MM-DD HH:mm:ss', deadline)
            } else {
              deadline = String(deadline).trim()
            }
          }
          items.push({
            case_no: String(row[colMap.case_no] || '').trim(),
            title: String(row[colMap.title] || '').trim(),
            plaintiff: String(row[colMap.plaintiff] || '').trim(),
            defendant: String(row[colMap.defendant] || '').trim(),
            brief: String(row[colMap.brief] || '').trim(),
            deadline: deadline || ''
          })
        }
        resolve(items)
      } catch (err) {
        reject(new Error('Excel 解析失败：' + err.message))
      }
    }
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsArrayBuffer(file)
  })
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
  batchProcessDialog.visible = true
  batchProcessDialog.title = titleMap[command] || '批量处理'
  batchProcessDialog.type = command
  batchProcessDialog.step = 0
  batchProcessDialog.selectedRows = [...selectedRows.value]
  batchProcessDialog.form = { remark: '', handler: '' }
  batchProcessDialog.resultList = []
  batchProcessDialog.successList = []
  batchProcessDialog.failedList = []
}

function batchPrevStep() {
  if (batchProcessDialog.step > 0) {
    batchProcessDialog.step--
  }
}

function batchNextStep() {
  if (batchProcessDialog.step === 1) {
    if (!batchProcessDialog.form.remark) {
      ElMessage.warning('请输入处理意见')
      return
    }
    if (batchProcessDialog.type === 'transfer' && !batchProcessDialog.form.handler) {
      ElMessage.warning('请输入处理人')
      return
    }
  }
  if (batchProcessDialog.step === 2) {
    executeBatchProcess()
    return
  }
  batchProcessDialog.step++
}

async function executeBatchProcess() {
  batchProcessDialog.submitting = true
  try {
    const actionMap = {
      transfer: 'transfer',
      return: 'return',
      review: 'review'
    }
    const items = batchProcessDialog.selectedRows.map(row => ({
      id: row.id,
      action: actionMap[batchProcessDialog.type],
      version: row.version || 1,
      remark: batchProcessDialog.form.remark,
      handler: batchProcessDialog.form.handler || undefined
    }))
    const res = await batchProcessMaterial({ items })
    const resultList = batchProcessDialog.selectedRows.map(row => {
      const resItem = (res.results || []).find(r => r.id === row.id)
      if (resItem) {
        return {
          id: row.id,
          case_no: row.case_no,
          success: resItem.success,
          error_code: resItem.error_code,
          error_message: resItem.error_message
        }
      }
      return {
        id: row.id,
        case_no: row.case_no,
        success: false,
        error_code: 'UNKNOWN',
        error_message: '未知错误'
      }
    })
    batchProcessDialog.resultList = resultList
    batchProcessDialog.successList = resultList.filter(r => r.success)
    batchProcessDialog.failedList = resultList.filter(r => !r.success)
    batchProcessDialog.step = 3
  } catch (e) {
    console.error(e)
    const resultList = batchProcessDialog.selectedRows.map(row => ({
      id: row.id,
      case_no: row.case_no,
      success: false,
      error_code: 'ERROR',
      error_message: e.message || '批量处理请求失败'
    }))
    batchProcessDialog.resultList = resultList
    batchProcessDialog.successList = []
    batchProcessDialog.failedList = resultList
    batchProcessDialog.step = 3
  } finally {
    batchProcessDialog.submitting = false
  }
}

async function retryBatchItem(row) {
  try {
    const data = {
      version: row.version || (batchProcessDialog.selectedRows.find(r => r.id === row.id)?.version) || 1,
      remark: batchProcessDialog.form.remark
    }
    if (batchProcessDialog.type === 'transfer') {
      data.handler = batchProcessDialog.form.handler
      await transferMaterial(row.id, data)
    } else if (batchProcessDialog.type === 'return') {
      await returnMaterial(row.id, data)
    } else if (batchProcessDialog.type === 'review') {
      await reviewMaterial(row.id, data)
    }
    const item = batchProcessDialog.resultList.find(r => r.id === row.id)
    if (item) {
      item.success = true
      item.error_code = undefined
      item.error_message = undefined
    }
    batchProcessDialog.successList = batchProcessDialog.resultList.filter(r => r.success)
    batchProcessDialog.failedList = batchProcessDialog.resultList.filter(r => !r.success)
    ElMessage.success(`ID ${row.id} 重试成功`)
  } catch (e) {
    console.error(e)
    const item = batchProcessDialog.resultList.find(r => r.id === row.id)
    if (item) {
      item.success = false
      item.error_code = e.code || 'ERROR'
      item.error_message = e.message || '重试失败'
    }
    ElMessage.error(`ID ${row.id} 重试失败：${e.message || '未知错误'}`)
  }
}

function closeBatchProcessDialog() {
  batchProcessDialog.visible = false
  if (tableRef.value) tableRef.value.clearSelection()
  selectedIds.value = []
  selectedRows.value = []
  loadData()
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
    selectedRows.value = []
    loadData()
  } catch (e) {
    console.error(e)
  }
}

function handleGlobalRefresh() {
  loadData()
}

onMounted(() => {
  loadData()
  materialStore.$onAction?.(({ name }) => {
    if (name === 'triggerRefresh') {
      loadData()
    }
  })
  window.addEventListener('global-refresh-materials', handleGlobalRefresh)
})

onUnmounted(() => {
  window.removeEventListener('global-refresh-materials', handleGlobalRefresh)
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

.evidence-toolbar {
  margin-bottom: 12px;
}

.batch-step-content {
  margin-top: 24px;
  min-height: 400px;
}

.result-stat {
  padding: 20px;
  border-radius: 8px;
  text-align: center;
  color: #fff;
}

.result-stat.total {
  background: linear-gradient(135deg, #667eea, #764ba2);
}

.result-stat.success {
  background: linear-gradient(135deg, #11998e, #38ef7d);
}

.result-stat.failed {
  background: linear-gradient(135deg, #eb3349, #f45c43);
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
}

.stat-label {
  font-size: 13px;
  opacity: 0.9;
  margin-top: 4px;
}
</style>
