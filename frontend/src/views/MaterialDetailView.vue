<template>
  <div class="page-container">
    <el-card class="page-card mb-20" shadow="never" v-loading="loading">
      <div class="detail-header">
        <div class="header-left">
          <el-button :icon="ArrowLeft" link @click="goBack">返回</el-button>
          <h2 class="detail-title">{{ detail.title }}</h2>
          <el-tag :type="getStatusType(detail.status)" effect="light" size="large">
            {{ getStatusLabel(detail.status) }}
          </el-tag>
        </div>
        <div class="header-right">
          <el-button :icon="Refresh" circle @click="loadDetail" />
          <el-button
            v-if="userStore.role === 'clerk' && detail.status === 'returned'"
            type="warning"
            :icon="Edit"
            @click="openProcess('supplement')"
          >补正</el-button>
          <el-button
            v-if="userStore.role === 'supervisor' && detail.status === 'pending'"
            type="primary"
            :icon="Right"
            @click="openProcess('transfer')"
          >转办</el-button>
          <el-button
            v-if="userStore.role === 'supervisor' && detail.status === 'pending'"
            type="danger"
            :icon="RefreshLeft"
            @click="openProcess('return')"
          >退回</el-button>
          <el-button
            v-if="userStore.role === 'reviewer' && detail.status === 'transferred'"
            type="success"
            :icon="Check"
            @click="openProcess('review')"
          >复核归档</el-button>
        </div>
      </div>
    </el-card>

    <el-row :gutter="20">
      <el-col :span="16">
        <el-card class="page-card mb-20" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18"><InfoFilled /></el-icon>
              <span>基本信息</span>
            </div>
          </template>
          <el-descriptions :column="2" border>
            <el-descriptions-item label="案件号">{{ detail.case_no }}</el-descriptions-item>
            <el-descriptions-item label="批次号">{{ detail.batch_no }}</el-descriptions-item>
            <el-descriptions-item label="标题" :span="2">{{ detail.title }}</el-descriptions-item>
            <el-descriptions-item label="原告">{{ detail.plaintiff }}</el-descriptions-item>
            <el-descriptions-item label="被告">{{ detail.defendant }}</el-descriptions-item>
            <el-descriptions-item label="当前处理人">{{ detail.current_handler_name }}</el-descriptions-item>
            <el-descriptions-item label="是否逾期">
              <el-tag :type="detail.is_overdue ? 'danger' : 'success'" effect="plain">
                {{ detail.is_overdue ? '逾期' : '正常' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatTime(detail.created_at) }}</el-descriptions-item>
            <el-descriptions-item label="截止时间">{{ formatTime(detail.deadline) }}</el-descriptions-item>
            <el-descriptions-item label="摘要" :span="2">{{ detail.brief }}</el-descriptions-item>
          </el-descriptions>
        </el-card>

        <el-card class="page-card mb-20" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18" color="#409EFF"><Tickets /></el-icon>
              <span>证据清单</span>
              <el-button size="small" type="primary" :icon="Check" @click="saveEvidence" style="margin-left: auto">保存证据</el-button>
            </div>
          </template>
          <el-table :data="evidenceList" border stripe>
            <el-table-column label="序号" type="index" width="60" align="center" />
            <el-table-column label="证据名称" prop="name" min-width="180" />
            <el-table-column label="是否必需" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="row.required ? 'danger' : 'info'" effect="plain">
                  {{ row.required ? '是' : '否' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="是否提供" width="100" align="center">
              <template #default="{ row }">
                <el-switch
                  v-model="row.provided"
                  active-text="是"
                  inactive-text="否"
                />
              </template>
            </el-table-column>
            <el-table-column label="是否核对" width="100" align="center">
              <template #default="{ row }">
                <el-switch
                  v-model="row.verified"
                  active-text="是"
                  inactive-text="否"
                />
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="180">
              <template #default="{ row }">
                <el-input
                  v-model="row.remark"
                  placeholder="请输入备注"
                  size="small"
                />
              </template>
            </el-table-column>
          </el-table>
        </el-card>

        <el-card class="page-card mb-20" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18" color="#67C23A"><Paperclip /></el-icon>
              <span>附件列表</span>
              <el-upload
                class="upload-inline"
                :show-file-list="false"
                :before-upload="handleUpload"
              >
                <el-button size="small" type="primary" :icon="UploadFilled">上传附件</el-button>
              </el-upload>
            </div>
          </template>
          <el-table :data="detail.attachments || []" border>
            <el-table-column label="序号" type="index" width="60" align="center" />
            <el-table-column label="文件名" prop="name" min-width="200" />
            <el-table-column label="文件大小" prop="size" width="100" align="center" />
            <el-table-column label="上传时间" prop="uploadTime" width="180" align="center">
              <template #default="{ row }">
                {{ formatTime(row.uploaded_at || row.uploadTime) }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="120" align="center">
              <template #default="{ row }">
                <el-button link type="primary" @click="handleDownload(row)">下载</el-button>
                <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>

        <el-card class="page-card mb-20" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18" color="#909399"><ChatDotRound /></el-icon>
              <span>审核备注</span>
            </div>
          </template>
          <el-table :data="auditNotes" border size="small" v-if="auditNotes.length > 0">
            <el-table-column label="序号" type="index" width="60" align="center" />
            <el-table-column label="操作人" prop="operator_name" width="100" />
            <el-table-column label="操作类型" prop="action" width="100" />
            <el-table-column label="备注内容" prop="content" min-width="300" />
            <el-table-column label="时间" prop="created_at" width="170">
              <template #default="{ row }">
                {{ formatTime(row.created_at) }}
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-else description="暂无审核备注" :image-size="60" />
        </el-card>
      </el-col>

      <el-col :span="8">
        <el-card class="page-card mb-20" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18" color="#F56C6C"><Clock /></el-icon>
              <span>处理时间线</span>
            </div>
          </template>
          <el-timeline>
            <el-timeline-item
              v-for="(record, index) in processingRecords"
              :key="index"
              :timestamp="formatTime(record.created_at)"
              :type="getTimelineType(index)"
              placement="top"
            >
              <div class="timeline-content">
                <div class="timeline-action">{{ record.action }}</div>
                <div class="timeline-operator">操作人：{{ record.operator_name }}</div>
                <div class="timeline-status" v-if="record.from_status || record.to_status">
                  {{ getStatusLabel(record.from_status) }} → {{ getStatusLabel(record.to_status) }}
                </div>
                <div class="timeline-version" v-if="record.version">版本：v{{ record.version }}</div>
                <div class="timeline-remark" v-if="record.remark">{{ record.remark }}</div>
              </div>
            </el-timeline-item>
          </el-timeline>
        </el-card>

        <el-card class="page-card" shadow="never">
          <template #header>
            <div class="card-header">
              <el-icon :size="18" color="#409EFF"><Location /></el-icon>
              <span>立案跟踪</span>
            </div>
          </template>
          <el-table :data="caseTracking" border size="small" v-if="caseTracking.length > 0">
            <el-table-column label="阶段" prop="stage" width="100" />
            <el-table-column label="状态" width="80" align="center">
              <template #default="{ row }">
                <el-tag :type="row.status === 'done' ? 'success' : 'warning'" effect="light" size="small">
                  {{ row.status === 'done' ? '完成' : '进行中' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="处理人" prop="handler" width="80" />
            <el-table-column label="时间" prop="time" width="140">
              <template #default="{ row }">
                {{ formatTime(row.time) }}
              </template>
            </el-table-column>
            <el-table-column label="备注" prop="remark" min-width="120" show-overflow-tooltip />
          </el-table>
          <el-empty v-else description="暂无立案跟踪记录" :image-size="60" />
        </el-card>
      </el-col>
    </el-row>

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
        <el-form-item v-if="processDialog.type === 'transfer'" label="处理人" required>
          <el-input v-model="processDialog.form.handler" placeholder="请输入处理人姓名" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="processDialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="processDialog.submitting" @click="confirmProcess">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  ArrowLeft,
  Edit,
  Right,
  RefreshLeft,
  Check,
  Refresh,
  InfoFilled,
  Tickets,
  Paperclip,
  UploadFilled,
  Clock,
  ChatDotRound,
  Location
} from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import { useUserStore } from '@/stores/user'
import { getStatusLabel, getStatusType } from '@/types'
import {
  getMaterialDetail,
  assignMaterial,
  updateEvidence,
  supplementMaterial,
  transferMaterial,
  returnMaterial,
  reviewMaterial
} from '@/api/materials'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const loading = ref(false)
const detail = ref({})
const evidenceList = ref([])
const processingRecords = ref([])
const auditNotes = ref([])
const caseTracking = ref([])

const processDialog = reactive({
  visible: false,
  title: '',
  type: '',
  submitting: false,
  form: {
    remark: '',
    handler: ''
  }
})

const timelineTypes = ['primary', 'success', 'warning', 'info', 'danger']

function formatTime(time) {
  if (!time) return ''
  return dayjs(time).format('YYYY-MM-DD HH:mm:ss')
}

function getTimelineType(index) {
  return timelineTypes[index % timelineTypes.length]
}

async function loadDetail() {
  loading.value = true
  try {
    const id = route.params.id
    const res = await getMaterialDetail(id)
    detail.value = res.material || {}
    evidenceList.value = res.evidence_list || []
    processingRecords.value = res.processing_records || []
    auditNotes.value = res.audit_notes || []
    caseTracking.value = res.case_tracking || []
  } catch (e) {
    console.error(e)
    ElMessage.error('加载详情失败')
  } finally {
    loading.value = false
  }
}

function goBack() {
  router.push('/materials')
}

async function saveEvidence() {
  try {
    const id = route.params.id
    await updateEvidence(id, evidenceList.value)
    ElMessage.success('证据保存成功')
    loadDetail()
  } catch (e) {
    console.error(e)
  }
}

async function handleUpload(file) {
  ElMessage.success(`附件 ${file.name} 上传成功`)
  if (!detail.value.attachments) {
    detail.value.attachments = []
  }
  detail.value.attachments.push({
    id: Date.now(),
    name: file.name,
    size: Math.round(file.size / 1024) + 'KB',
    uploaded_at: new Date().toISOString()
  })
  return false
}

function handleDownload(row) {
  ElMessage.info(`下载 ${row.name}`)
}

function handleDelete(row) {
  detail.value.attachments = detail.value.attachments.filter(f => f.id !== row.id)
  ElMessage.success('删除成功')
}

function openProcess(type) {
  const titleMap = {
    supplement: '补正材料',
    transfer: '转办处理',
    return: '退回补正',
    review: '复核归档'
  }
  processDialog.visible = true
  processDialog.title = titleMap[type] || '处理'
  processDialog.type = type
  processDialog.submitting = false
  processDialog.form = { remark: '', handler: '' }
}

async function confirmProcess() {
  if (!processDialog.form.remark) {
    ElMessage.warning('请输入处理意见')
    return
  }
  if (processDialog.type === 'transfer' && !processDialog.form.handler) {
    ElMessage.warning('请输入处理人')
    return
  }
  processDialog.submitting = true
  try {
    const id = route.params.id
    const version = detail.value.version || 1
    const data = {
      version,
      remark: processDialog.form.remark
    }
    if (processDialog.type === 'supplement') {
      data.evidence_list = evidenceList.value
      await supplementMaterial(id, data)
    } else if (processDialog.type === 'transfer') {
      data.handler = processDialog.form.handler
      await transferMaterial(id, data)
    } else if (processDialog.type === 'return') {
      await returnMaterial(id, data)
    } else if (processDialog.type === 'review') {
      await reviewMaterial(id, data)
    } else if (processDialog.type === 'assign') {
      data.handler = processDialog.form.handler
      await assignMaterial(id, data)
    }
    ElMessage.success(`${processDialog.title}操作成功`)
    processDialog.visible = false
    loadDetail()
    window.dispatchEvent(new CustomEvent('global-refresh-materials'))
    window.dispatchEvent(new CustomEvent('global-refresh-statistics'))
  } catch (e) {
    console.error(e)
  } finally {
    processDialog.submitting = false
  }
}

function handleGlobalRefresh() {
  loadDetail()
}

onMounted(() => {
  loadDetail()
  window.addEventListener('global-refresh-detail', handleGlobalRefresh)
})

onUnmounted(() => {
  window.removeEventListener('global-refresh-detail', handleGlobalRefresh)
})
</script>

<style scoped>
.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-title {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
  margin: 0;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.upload-inline {
  margin-left: auto;
}

.timeline-content {
  padding: 8px 0;
}

.timeline-action {
  font-weight: 600;
  color: #303133;
  font-size: 14px;
}

.timeline-operator {
  font-size: 12px;
  color: #606266;
  margin-top: 4px;
}

.timeline-status {
  font-size: 12px;
  color: #409EFF;
  margin-top: 4px;
}

.timeline-version {
  font-size: 12px;
  color: #67C23A;
  margin-top: 2px;
}

.timeline-remark {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
  background: #f5f7fa;
  padding: 6px 10px;
  border-radius: 4px;
}
</style>
