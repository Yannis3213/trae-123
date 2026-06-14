<template>
  <div class="receipt-detail-container page-container">
    <div class="page-header mb-4">
      <div class="header-left">
        <el-button :icon="ArrowLeft" link @click="$router.back()" style="padding: 0; margin-right: 12px">
          返回
        </el-button>
        <div>
          <h2 class="page-title" style="display: inline">
            领取单详情
            <el-tag
              v-if="detail"
              :type="StatusMap[detail.status]?.type"
              effect="light"
              :color="StatusMap[detail.status]?.color"
              size="default"
              style="margin-left: 12px; vertical-align: middle"
            >
              {{ StatusMap[detail.status]?.label }}
            </el-tag>
            <span v-if="detail" style="font-size: 14px; color: var(--text-secondary); margin-left: 12px; font-weight: normal">
              版本号：v{{ detail.version }}
            </span>
          </h2>
          <div style="color: var(--text-secondary); margin-top: 4px" v-if="detail">
            领取单号：<strong style="color: var(--text-primary)">{{ detail.receiptNo }}</strong>
          </div>
        </div>
      </div>
      <div v-if="detail">
        <StatusActionButtons
          :status="detail.status"
          :responsible-person="detail.responsiblePerson"
          :current-handler="detail.currentHandler"
          @submit="handleSubmit"
          @exception-return="showExceptionDialog"
          @sign-complete="showSignCompleteDialog"
          @archive="handleArchive"
          @resubmit="handleResubmit"
          @add-note="showAddNoteDialog"
        />
      </div>
    </div>
    
    <div v-loading="loading" class="detail-loading-wrapper">
      <template v-if="detail">
        <el-tabs v-model="activeTab" type="card" class="detail-tabs">
          <el-tab-pane label="基本信息" name="basic">
            <div class="card">
              <div class="section-title">证照信息</div>
              <el-descriptions :column="2" border size="default">
                <el-descriptions-item label="领取单号" :span="2">
                  <strong>{{ detail.receiptNo }}</strong>
                </el-descriptions-item>
                <el-descriptions-item label="证照类型">{{ detail.certificateType }}</el-descriptions-item>
                <el-descriptions-item label="证照名称">{{ detail.certificateName }}</el-descriptions-item>
                <el-descriptions-item label="证照编号" :span="2">{{ detail.certificateNo }}</el-descriptions-item>
              </el-descriptions>
            </div>
            
            <div class="card">
              <div class="section-title">领取人信息</div>
              <el-descriptions :column="2" border size="default">
                <el-descriptions-item label="姓名">{{ detail.receiverName }}</el-descriptions-item>
                <el-descriptions-item label="联系电话">{{ detail.receiverPhone }}</el-descriptions-item>
                <el-descriptions-item label="身份证号" :span="2">{{ detail.receiverIdCard }}</el-descriptions-item>
                <el-descriptions-item label="联系地址" :span="2">{{ detail.receiverAddress }}</el-descriptions-item>
              </el-descriptions>
            </div>
            
            <div class="card">
              <div class="section-title">流程信息</div>
              <el-descriptions :column="2" border size="default">
                <el-descriptions-item label="优先级">
                  <el-tag
                    :type="PriorityMap[detail.priority]?.type"
                    effect="light"
                    :color="PriorityMap[detail.priority]?.color"
                    size="small"
                  >
                    {{ PriorityMap[detail.priority]?.label }}
                  </el-tag>
                </el-descriptions-item>
                <el-descriptions-item label="截止时间">
                  <span :class="{ overdue: isOverdue(detail.deadline) }">
                    {{ formatTime(detail.deadline) }}
                    <el-tag v-if="isOverdue(detail.deadline)" type="danger" effect="light" size="small" style="margin-left: 8px">
                      已逾期
                    </el-tag>
                  </span>
                </el-descriptions-item>
                <el-descriptions-item label="责任人">{{ detail.responsiblePerson }}</el-descriptions-item>
                <el-descriptions-item label="当前处理人">{{ detail.currentHandler }}</el-descriptions-item>
                <el-descriptions-item label="状态">
                  <el-tag
                    :type="StatusMap[detail.status]?.type"
                    effect="light"
                    :color="StatusMap[detail.status]?.color"
                  >
                    {{ StatusMap[detail.status]?.label }}
                  </el-tag>
                </el-descriptions-item>
                <el-descriptions-item label="异常标签">
                  <template v-if="detail.exceptionTags && detail.exceptionTags.length > 0">
                    <el-tag
                      v-for="tag in detail.exceptionTags"
                      :key="tag"
                      :type="ExceptionTagMap[tag]?.type"
                      effect="light"
                      :color="ExceptionTagMap[tag]?.color"
                      size="small"
                      style="margin-right: 4px"
                    >
                      {{ ExceptionTagMap[tag]?.label }}
                    </el-tag>
                  </template>
                  <span v-else class="muted">-</span>
                </el-descriptions-item>
                <el-descriptions-item label="导入批次">
                  <el-link v-if="detail.batchNo" type="primary" :underline="false" @click="goBatchDetail(detail.batchNo)">
                    {{ detail.batchNo }}
                  </el-link>
                  <span v-else class="muted">-</span>
                </el-descriptions-item>
                <el-descriptions-item label="来源">{{ detail.source }}</el-descriptions-item>
                <el-descriptions-item label="创建时间">{{ formatTime(detail.createdAt) }}</el-descriptions-item>
                <el-descriptions-item label="更新时间">{{ formatTime(detail.updatedAt) }}</el-descriptions-item>
              </el-descriptions>
            </div>
          </el-tab-pane>
          
          <el-tab-pane label="附件资料" name="attachments">
            <div class="card">
              <div class="section-header">
                <div class="section-title">附件列表</div>
                <el-upload
                  action="#"
                  :auto-upload="false"
                  :show-file-list="false"
                  :on-change="handleUploadChange"
                  accept="image/*,.pdf"
                >
                  <el-button type="primary" :icon="Upload">
                    上传附件
                  </el-button>
                </el-upload>
              </div>
              
              <el-table :data="detail.attachments" border stripe empty-text="暂无附件">
                <el-table-column label="序号" type="index" width="70" align="center" />
                <el-table-column label="文件名" prop="fileName" min-width="200">
                  <template #default="{ row }">
                    <el-icon style="margin-right: 6px; vertical-align: middle">
                      <component :is="getFileIcon(row.fileType)" />
                    </el-icon>
                    <span>{{ row.fileName }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="类型" width="100" prop="fileType" />
                <el-table-column label="大小" width="120" align="right">
                  <template #default="{ row }">{{ formatFileSize(row.fileSize) }}</template>
                </el-table-column>
                <el-table-column label="上传人" width="120" prop="uploader" />
                <el-table-column label="上传时间" width="170">
                  <template #default="{ row }">{{ formatTime(row.uploadTime) }}</template>
                </el-table-column>
                <el-table-column label="操作" width="160" fixed="right" align="center">
                  <template #default="{ row }">
                    <el-button type="primary" size="small" link @click="handlePreview(row)">预览</el-button>
                    <el-button type="primary" size="small" link @click="handleDownload(row)">下载</el-button>
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </el-tab-pane>
          
          <el-tab-pane label="处理记录" name="process">
            <div class="card">
              <div class="section-title">处理时间线</div>
              <ProcessTimeline :records="detail.processRecords" @preview="handlePreview" />
            </div>
          </el-tab-pane>
          
          <el-tab-pane label="退回/异常原因" name="exceptions">
            <div class="card">
              <div class="section-title">异常记录</div>
              <el-table :data="detail.exceptions" border stripe empty-text="暂无异常记录">
                <el-table-column label="异常类型" width="140">
                  <template #default="{ row }">
                    <el-tag
                      :type="ExceptionTagMap[row.type]?.type"
                      effect="light"
                      :color="ExceptionTagMap[row.type]?.color"
                    >
                      {{ ExceptionTagMap[row.type]?.label }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="描述" prop="description" min-width="240" />
                <el-table-column label="上报人" width="120" prop="reporter" />
                <el-table-column label="上报时间" width="170">
                  <template #default="{ row }">{{ formatTime(row.reportTime) }}</template>
                </el-table-column>
                <el-table-column label="状态" width="100" align="center">
                  <template #default="{ row }">
                    <el-tag v-if="row.resolved" type="success" effect="light">已解决</el-tag>
                    <el-tag v-else type="danger" effect="light">未解决</el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="解决人" width="120">
                  <template #default="{ row }">{{ row.resolver || '-' }}</template>
                </el-table-column>
                <el-table-column label="解决时间" width="170">
                  <template #default="{ row }">{{ row.resolveTime ? formatTime(row.resolveTime) : '-' }}</template>
                </el-table-column>
              </el-table>
            </div>
          </el-tab-pane>
          
          <el-tab-pane label="审计备注" name="audit">
            <div class="card">
              <div class="section-header">
                <div class="section-title">备注记录</div>
                <el-button type="warning" :icon="ChatDotRound" @click="showAddNoteDialog">
                  添加备注
                </el-button>
              </div>
              
              <el-table :data="detail.auditNotes" border stripe empty-text="暂无审计备注">
                <el-table-column label="时间" width="170">
                  <template #default="{ row }">{{ formatTime(row.time) }}</template>
                </el-table-column>
                <el-table-column label="操作人" width="120" prop="operator" />
                <el-table-column label="操作类型" width="140">
                  <template #default="{ row }">
                    <el-tag type="warning" effect="light" size="small">{{ row.operationType }}</el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="内容" prop="content" min-width="400" />
              </el-table>
            </div>
          </el-tab-pane>
        </el-tabs>
      </template>
    </div>
    
    <el-dialog
      v-model="exceptionDialogVisible"
      title="异常回传"
      width="560px"
      :close-on-click-modal="false"
    >
      <el-form :model="exceptionForm" ref="exceptionFormRef" :rules="exceptionRules" label-width="100px">
        <el-form-item label="异常类型" prop="exceptionType">
          <el-select v-model="exceptionForm.exceptionType" placeholder="请选择异常类型" style="width: 100%">
            <el-option
              v-for="(item, key) in ExceptionTagMap"
              :key="key"
              :label="item.label"
              :value="key"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="退回原因" prop="reason">
          <el-input
            v-model="exceptionForm.reason"
            type="textarea"
            :rows="4"
            placeholder="请详细描述退回原因（必填）"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="证据附件">
          <el-upload
            action="#"
            :auto-upload="false"
            v-model:file-list="exceptionForm.fileList"
            accept="image/*,.pdf"
            multiple
          >
            <el-button type="primary" size="small">选择文件</el-button>
          </el-upload>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="exceptionDialogVisible = false">取消</el-button>
        <el-button type="danger" @click="handleExceptionReturn">确认异常回传</el-button>
      </template>
    </el-dialog>
    
    <el-dialog
      v-model="signCompleteDialogVisible"
      title="签收完成"
      width="560px"
      :close-on-click-modal="false"
    >
      <el-form :model="signForm" ref="signFormRef" :rules="signRules" label-width="100px">
        <el-form-item label="证据文件" prop="evidenceFiles">
          <el-upload
            action="#"
            :auto-upload="false"
            v-model:file-list="signForm.fileList"
            accept="image/*,.pdf"
            multiple
          >
            <el-button type="primary" size="small">选择证据文件</el-button>
          </el-upload>
          <div style="font-size: 12px; color: var(--text-secondary); margin-top: 4px">
            请上传签收凭证等证据文件（必填）
          </div>
        </el-form-item>
        <el-form-item label="处理结果" prop="result">
          <el-input
            v-model="signForm.result"
            type="textarea"
            :rows="4"
            placeholder="请填写处理结果备注"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="signCompleteDialogVisible = false">取消</el-button>
        <el-button type="success" @click="handleSignComplete">确认签收完成</el-button>
      </template>
    </el-dialog>
    
    <el-dialog
      v-model="addNoteDialogVisible"
      title="添加审计备注"
      width="500px"
      :close-on-click-modal="false"
    >
      <el-form :model="noteForm" ref="noteFormRef" :rules="noteRules" label-width="100px">
        <el-form-item label="操作类型" prop="operationType">
          <el-select v-model="noteForm.operationType" placeholder="请选择" style="width: 100%">
            <el-option label="情况说明" value="情况说明" />
            <el-option label="领导批示" value="领导批示" />
            <el-option label="补充信息" value="补充信息" />
            <el-option label="其他" value="其他" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注内容" prop="content">
          <el-input
            v-model="noteForm.content"
            type="textarea"
            :rows="5"
            placeholder="请输入备注内容（必填）"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addNoteDialogVisible = false">取消</el-button>
        <el-button type="warning" @click="handleAddNote">确认添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules, type UploadFile } from 'element-plus'
import dayjs from 'dayjs'
import {
  ArrowLeft, Upload, ChatDotRound,
  PictureFilled, Files, Document, Notebook
} from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import StatusActionButtons from '@/components/StatusActionButtons.vue'
import ProcessTimeline from '@/components/ProcessTimeline.vue'
import {
  getReceiptDetailApi,
  submitReceiptApi,
  exceptionReturnApi,
  signCompleteApi,
  archiveReceiptApi,
  resubmitApi,
  addAuditNoteApi,
  type Receipt,
  type Attachment,
  type ExceptionReturnParams,
  type SignCompleteParams,
  type AddAuditNoteParams,
  type ProcessRecord,
  type ExceptionInfo,
  type AuditNote
} from '@/api/receipt'
import {
  StatusMap, PriorityMap, ExceptionTagMap, ReceiptStatus, ExceptionTag, Priority
} from '@/utils/constants'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const loading = ref(false)
const detail = ref<Receipt | null>(null)
const activeTab = ref('basic')

const exceptionDialogVisible = ref(false)
const exceptionFormRef = ref<FormInstance>()
const exceptionForm = reactive<ExceptionReturnParams & { fileList: UploadFile[] }>({
  reason: '',
  exceptionType: ExceptionTag.MISSING_MATERIALS,
  version: 1,
  fileList: []
})
const exceptionRules: FormRules = {
  exceptionType: [{ required: true, message: '请选择异常类型', trigger: 'change' }],
  reason: [{ required: true, message: '请输入退回原因', trigger: 'blur' }]
}

const signCompleteDialogVisible = ref(false)
const signFormRef = ref<FormInstance>()
const signForm = reactive<SignCompleteParams & { fileList: UploadFile[] }>({
  result: '',
  evidenceFiles: [],
  version: 1,
  fileList: []
})
const signRules: FormRules = {
  result: [{ required: true, message: '请填写处理结果', trigger: 'blur' }]
}

const addNoteDialogVisible = ref(false)
const noteFormRef = ref<FormInstance>()
const noteForm = reactive<AddAuditNoteParams>({
  content: '',
  operationType: ''
})
const noteRules: FormRules = {
  operationType: [{ required: true, message: '请选择操作类型', trigger: 'change' }],
  content: [{ required: true, message: '请输入备注内容', trigger: 'blur' }]
}

onMounted(() => {
  fetchDetail()
})

async function fetchDetail() {
  const id = route.params.id as string
  if (!id) return
  
  loading.value = true
  try {
    const res = await getReceiptDetailApi(id)
    detail.value = res.data
    if (detail.value.version) {
      exceptionForm.version = detail.value.version
      signForm.version = detail.value.version
    }
  } catch (e) {
    console.error(e)
    detail.value = generateMockDetail(id)
  } finally {
    loading.value = false
  }
}

function generateMockDetail(id: string): Receipt {
  const processRecords: ProcessRecord[] = [
    {
      id: 'p1',
      time: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
      operator: 'clerk01 (窗口受理员)',
      action: '创建单据',
      result: '单据创建成功',
      remark: '通过窗口录入系统'
    },
    {
      id: 'p2',
      time: dayjs().subtract(2, 'day').add(1, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      operator: 'clerk01 (窗口受理员)',
      action: '提交待签收',
      fromStatus: ReceiptStatus.DRAFT,
      toStatus: ReceiptStatus.PENDING_SIGN,
      result: '提交成功，等待审批处理'
    },
    {
      id: 'p3',
      time: dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
      operator: 'officer01 (审批科员)',
      action: '开始处理',
      result: '分配到当前处理人'
    }
  ]
  
  const exceptions: ExceptionInfo[] = []
  const auditNotes: AuditNote[] = [
    {
      id: 'n1',
      time: dayjs().subtract(1, 'day').add(3, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      operator: 'manager01 (大厅负责人)',
      operationType: '领导批示',
      content: '请尽快处理，该用户多次来电询问进度。'
    }
  ]
  
  const attachments: Attachment[] = [
    {
      id: 'a1',
      fileName: '身份证正反面.jpg',
      fileType: 'image',
      fileSize: 1024 * 1024 * 2.3,
      uploadTime: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
      uploader: 'clerk01',
      url: '#'
    },
    {
      id: 'a2',
      fileName: '申请表.pdf',
      fileType: 'pdf',
      fileSize: 1024 * 1024 * 0.8,
      uploadTime: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
      uploader: 'clerk01',
      url: '#'
    }
  ]
  
  return {
    id,
    receiptNo: `LZ${dayjs().format('YYYYMMDD')}${id.replace(/\D/g, '').padStart(5, '0') || '20001'}`,
    certificateType: '居民身份证',
    certificateName: '居民身份证',
    certificateNo: `330102199001011234`,
    receiverName: '张三',
    receiverIdCard: '330102199001011234',
    receiverPhone: '13812345678',
    receiverAddress: '浙江省杭州市西湖区文三路100号',
    priority: Priority.HIGH,
    deadline: dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    responsiblePerson: 'clerk01',
    currentHandler: userStore.userInfo?.username || 'officer01',
    status: ReceiptStatus.PENDING_SIGN,
    exceptionTags: [],
    batchNo: 'BATCH2024108',
    source: '窗口提交',
    version: 1,
    createdAt: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    updatedAt: dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
    attachments,
    processRecords,
    exceptions,
    auditNotes
  }
}

function formatTime(t: string) {
  return dayjs(t).format('YYYY-MM-DD HH:mm:ss')
}

function isOverdue(t: string) {
  return dayjs(t).isBefore(dayjs())
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
}

function getFileIcon(type: string) {
  if (type === 'image') return PictureFilled
  if (type === 'pdf') return Files
  return Document
}

function showExceptionDialog() {
  exceptionDialogVisible.value = true
  exceptionForm.reason = ''
  exceptionForm.exceptionType = ExceptionTag.MISSING_MATERIALS
  exceptionForm.fileList = []
}

function showSignCompleteDialog() {
  signCompleteDialogVisible.value = true
  signForm.result = ''
  signForm.evidenceFiles = []
  signForm.fileList = []
}

function showAddNoteDialog() {
  addNoteDialogVisible.value = true
  noteForm.content = ''
  noteForm.operationType = ''
}

async function handleSubmit() {
  if (!detail.value) return
  try {
    await ElMessageBox.confirm('确认将单据提交到待签收状态？', '提交确认', { type: 'primary' })
    const res = await submitReceiptApi(detail.value.id, detail.value.version)
    ElMessage.success('提交成功')
    detail.value = res.data
    addProcessRecord({
      id: 'p' + Date.now(),
      time: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      operator: `${userStore.userInfo?.username} (${userStore.roleName})`,
      action: '提交待签收',
      fromStatus: ReceiptStatus.DRAFT,
      toStatus: ReceiptStatus.PENDING_SIGN,
      result: '提交成功'
    })
  } catch (e) {}
}

async function handleExceptionReturn() {
  if (!exceptionFormRef.value) return
  try {
    await exceptionFormRef.value.validate()
  } catch {
    return
  }
  
  if (!detail.value) return
  
  try {
    const uploadAttachments: Attachment[] = exceptionForm.fileList.map((f, i) => ({
      id: 'a' + Date.now() + i,
      fileName: f.name,
      fileType: f.raw?.type?.startsWith('image') ? 'image' : 'pdf',
      fileSize: f.size || 0,
      uploadTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      uploader: userStore.userInfo?.username || '',
      url: f.url || `#upload-${i}`
    }))
    
    const res = await exceptionReturnApi(detail.value.id, {
      reason: exceptionForm.reason,
      exceptionType: exceptionForm.exceptionType,
      attachments: uploadAttachments,
      version: detail.value.version
    })
    
    ElMessage.success('异常回传成功')
    detail.value = res.data
    addProcessRecord({
      id: 'p' + Date.now(),
      time: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      operator: `${userStore.userInfo?.username} (${userStore.roleName})`,
      action: '异常回传',
      fromStatus: ReceiptStatus.PENDING_SIGN,
      toStatus: ReceiptStatus.EXCEPTION_RETURN,
      rejectReason: exceptionForm.reason,
      result: '异常回传成功',
      evidenceFiles: uploadAttachments
    })
    addExceptionRecord({
      id: 'e' + Date.now(),
      type: exceptionForm.exceptionType,
      description: exceptionForm.reason,
      reporter: userStore.userInfo?.username || '',
      reportTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      resolved: false
    })
    exceptionDialogVisible.value = false
  } catch (e) {
    console.error(e)
  }
}

async function handleSignComplete() {
  if (!signFormRef.value) return
  try {
    await signFormRef.value.validate()
  } catch {
    return
  }
  
  if (signForm.fileList.length === 0) {
    ElMessage.warning('请上传至少一个证据文件')
    return
  }
  
  if (!detail.value) return
  
  try {
    const evidenceAttachments: Attachment[] = signForm.fileList.map((f, i) => ({
      id: 'ef' + Date.now() + i,
      fileName: f.name,
      fileType: f.raw?.type?.startsWith('image') ? 'image' : 'pdf',
      fileSize: f.size || 0,
      uploadTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      uploader: userStore.userInfo?.username || '',
      url: f.url || `#upload-${i}`
    }))
    
    const res = await signCompleteApi(detail.value.id, {
      result: signForm.result,
      evidenceFiles: evidenceAttachments,
      version: detail.value.version
    })
    
    ElMessage.success('签收完成')
    detail.value = res.data
    addProcessRecord({
      id: 'p' + Date.now(),
      time: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      operator: `${userStore.userInfo?.username} (${userStore.roleName})`,
      action: '签收完成',
      fromStatus: ReceiptStatus.PENDING_SIGN,
      toStatus: ReceiptStatus.SIGN_COMPLETED,
      result: signForm.result,
      evidenceFiles: evidenceAttachments,
      remark: signForm.result
    })
    signCompleteDialogVisible.value = false
  } catch (e) {
    console.error(e)
  }
}

async function handleArchive() {
  if (!detail.value) return
  try {
    await ElMessageBox.confirm(
      '确认归档该单据？归档后数据将不可修改！',
      '归档确认',
      { type: 'warning', confirmButtonText: '确认归档' }
    )
    const res = await archiveReceiptApi(detail.value.id, detail.value.version)
    ElMessage.success('归档成功')
    detail.value = res.data
    addProcessRecord({
      id: 'p' + Date.now(),
      time: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      operator: `${userStore.userInfo?.username} (${userStore.roleName})`,
      action: '归档确认',
      fromStatus: ReceiptStatus.SIGN_COMPLETED,
      toStatus: ReceiptStatus.ARCHIVED,
      result: '单据已归档'
    })
  } catch (e) {}
}

async function handleResubmit() {
  if (!detail.value) return
  try {
    await ElMessageBox.confirm('确认补正后重新提交到待签收？', '补正重提确认', { type: 'primary' })
    const res = await resubmitApi(detail.value.id, detail.value.version)
    ElMessage.success('已重新提交')
    detail.value = res.data
    addProcessRecord({
      id: 'p' + Date.now(),
      time: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      operator: `${userStore.userInfo?.username} (${userStore.roleName})`,
      action: '补正重提',
      fromStatus: ReceiptStatus.EXCEPTION_RETURN,
      toStatus: ReceiptStatus.PENDING_SIGN,
      result: '已补正并重新提交'
    })
    if (detail.value.exceptions.length > 0) {
      const last = detail.value.exceptions[detail.value.exceptions.length - 1]
      last.resolved = true
      last.resolver = userStore.userInfo?.username || ''
      last.resolveTime = dayjs().format('YYYY-MM-DD HH:mm:ss')
    }
  } catch (e) {}
}

async function handleAddNote() {
  if (!noteFormRef.value || !detail.value) return
  try {
    await noteFormRef.value.validate()
  } catch {
    return
  }
  
  try {
    const res = await addAuditNoteApi(detail.value.id, {
      content: noteForm.content,
      operationType: noteForm.operationType
    })
    ElMessage.success('备注已添加')
    if (detail.value) {
      detail.value.auditNotes.unshift({
        ...res.data,
        operator: `${userStore.userInfo?.username} (${userStore.roleName})`
      })
    }
    addNoteDialogVisible.value = false
  } catch (e) {
    console.error(e)
  }
}

function addProcessRecord(r: ProcessRecord) {
  if (!detail.value) return
  detail.value.processRecords.unshift(r)
}

function addExceptionRecord(e: ExceptionInfo) {
  if (!detail.value) return
  detail.value.exceptions.unshift(e)
}

function handleUploadChange(file: UploadFile) {
  if (!detail.value) return
  detail.value.attachments.push({
    id: 'a' + Date.now(),
    fileName: file.name,
    fileType: file.raw?.type?.startsWith('image') ? 'image' : 'pdf',
    fileSize: file.size || 0,
    uploadTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
    uploader: userStore.userInfo?.username || '',
    url: '#'
  })
  ElMessage.success('上传成功')
}

function handlePreview(file: Attachment) {
  ElMessage.info(`预览文件：${file.fileName}`)
}

function handleDownload(file: Attachment) {
  ElMessage.info(`下载文件：${file.fileName}`)
}

function goBatchDetail(batchNo: string) {
  router.push(`/batches/B${batchNo.replace(/\D/g, '').slice(-6)}`)
}
</script>

<style lang="scss" scoped>
.detail-loading-wrapper {
  min-height: 400px;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 16px;
  padding-left: 10px;
  border-left: 3px solid var(--primary-color);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  
  .section-title {
    margin-bottom: 0;
  }
}

.header-left {
  display: flex;
  align-items: flex-start;
}

.overdue {
  color: var(--danger-color);
  font-weight: 500;
}

.muted {
  color: var(--text-secondary);
}

.detail-tabs {
  :deep(.el-tabs__item) {
    font-size: 14px;
    font-weight: 500;
  }
}
</style>
