<template>
  <div class="order-detail-page">
    <div class="detail-header">
      <el-button :icon="ArrowLeft" @click="goBack">返回列表</el-button>
      <h2 class="title">单据详情 - {{ order?.orderNo }}</h2>
      <el-tag :type="getStatusType(order?.status)" size="large" effect="dark">
        {{ order?.statusText }}
      </el-tag>
      <el-tag :type="getDeadlineType(order?.deadline)" size="large">
        {{ getDeadlineText(order?.deadline) }}
      </el-tag>
    </div>

    <el-row :gutter="20">
      <el-col :xs="24" :md="16">
        <div class="card" v-loading="loading">
          <div class="section-title">基本信息</div>
          <el-descriptions :column="2" border size="default">
            <el-descriptions-item label="单据编号">{{ order?.orderNo }}</el-descriptions-item>
            <el-descriptions-item label="客户">{{ order?.customer }}</el-descriptions-item>
            <el-descriptions-item label="商品">{{ order?.product }}</el-descriptions-item>
            <el-descriptions-item label="金额">¥{{ Number(order?.amount || 0).toLocaleString() }}</el-descriptions-item>
            <el-descriptions-item label="优先级">
              <el-tag :type="getPriorityType(order?.priority)" effect="dark">{{ order?.priorityText }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="异常标签">
              <el-tag v-if="order?.exception_tag" type="danger">{{ order?.exception_tag }}</el-tag>
              <span v-else style="color: #c0c4cc">无</span>
            </el-descriptions-item>
            <el-descriptions-item label="处理角色">{{ order?.currentHandlerText }}</el-descriptions-item>
            <el-descriptions-item label="当前处理人">{{ order?.handler || '-' }}</el-descriptions-item>
            <el-descriptions-item label="截止时间">{{ formatDate(order?.deadline) }}</el-descriptions-item>
            <el-descriptions-item label="当前状态">{{ order?.statusText }}</el-descriptions-item>
          </el-descriptions>
        </div>

        <div class="card" style="margin-top: 20px">
          <div class="section-title">
            <span>退回原因</span>
          </div>
          <el-input type="textarea" :rows="3" v-model="returnReasonText" disabled />
        </div>

        <div class="card" style="margin-top: 20px">
          <div class="section-title">
            <span>处理结果</span>
          </div>
          <el-input type="textarea" :rows="3" v-model="processResultText" disabled />
        </div>

        <div class="card" style="margin-top: 20px">
          <div class="section-title">
            <span>证据模块</span>
            <el-alert
              type="info"
              :closable="false"
              show-icon
              style="display: inline-block; margin-left: 12px; padding: 4px 12px"
              size="small"
            >
              退货申请 → 质检入库 → 退款确认，三个环节需依次确认
            </el-alert>
          </div>
          <el-steps :active="evidenceActiveStep" finish-status="success" align-center>
            <el-step title="退货申请">
              <template #description>
                <div class="evidence-step">
                  <el-tag :type="getEvidenceTagType(order?.return_application)" effect="dark">
                    {{ getEvidenceStatusText(order?.return_application) }}
                  </el-tag>
                  <div class="evidence-actions">
                    <el-button
                      v-if="order?.return_application !== true"
                      size="small"
                      type="primary"
                      @click="confirmEvidence('return_application')"
                    >
                      确认
                    </el-button>
                    <el-button v-else size="small" type="danger" @click="cancelEvidence('return_application')">取消</el-button>
                  </div>
                </div>
              </template>
            </el-step>
            <el-step title="质检入库">
              <template #description>
                <div class="evidence-step">
                  <el-tag :type="getEvidenceTagType(order?.quality_inspection)" effect="dark">
                    {{ getEvidenceStatusText(order?.quality_inspection) }}
                  </el-tag>
                  <div class="evidence-actions">
                    <el-button
                      v-if="order?.quality_inspection !== true"
                      size="small"
                      type="primary"
                      :disabled="order?.return_application !== true"
                      @click="confirmEvidence('quality_inspection')"
                    >
                      确认
                    </el-button>
                    <el-button v-else size="small" type="danger" @click="cancelEvidence('quality_inspection')">取消</el-button>
                  </div>
                </div>
              </template>
            </el-step>
            <el-step title="退款确认">
              <template #description>
                <div class="evidence-step">
                  <el-tag :type="getEvidenceTagType(order?.refund_confirmation)" effect="dark">
                    {{ getEvidenceStatusText(order?.refund_confirmation) }}
                  </el-tag>
                  <div class="evidence-actions">
                    <el-button
                      v-if="order?.refund_confirmation !== true"
                      size="small"
                      type="primary"
                      :disabled="order?.quality_inspection !== true"
                      @click="confirmEvidence('refund_confirmation')"
                    >
                      确认
                    </el-button>
                    <el-button v-else size="small" type="danger" @click="cancelEvidence('refund_confirmation')">取消</el-button>
                  </div>
                </div>
              </template>
            </el-step>
          </el-steps>
        </div>

        <div class="card" style="margin-top: 20px">
          <div class="section-title">
            <span>附件列表</span>
            <el-button type="primary" link style="float: right; margin: 0" :icon="Upload" @click="openUploadDialog">
              上传附件
            </el-button>
          </div>
          <el-table :data="detail?.attachments || []" size="small" border style="width: 100%">
            <el-table-column prop="file_name" label="文件名" />
            <el-table-column prop="uploaded_by" label="上传人" width="100" align="center" />
            <el-table-column prop="uploaded_at" label="上传时间" width="180" align="center">
              <template #default="{ row }">
                {{ formatDate(row.uploaded_at) }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="160" align="center">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="previewFile(row)">预览</el-button>
                <el-button type="primary" link size="small" @click="downloadFile(row)">下载</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>

      <el-col :xs="24" :md="8">
        <div class="card">
          <div class="section-title">
            <span>处理过程时间线</span>
          </div>
          <el-timeline>
            <el-timeline-item
              v-for="record in detail?.logs || []"
              :key="record.id"
              :timestamp="formatDate(record.created_at, true)"
              placement="top"
              :type="getTimelineType(record.action)"
            >
              <h4 class="timeline-title">
                {{ record.action }}
                <el-tag v-if="record.audit_note_id" size="small" type="info" effect="plain" style="margin-left: 8px">
                  关联备注 #{{ record.audit_note_id }}
                </el-tag>
              </h4>
              <p class="timeline-operator">操作人：{{ record.operator }}</p>
              <p class="timeline-operator" v-if="record.from_status || record.to_status">
                状态：{{ getStatusText(record.from_status) }} → {{ getStatusText(record.to_status) }}
              </p>
              <p class="timeline-remark" v-if="record.remark">
                <el-tooltip v-if="record.remark.length > 40" :content="record.remark" placement="top">
                  <span>{{ record.remark }}</span>
                </el-tooltip>
                <span v-else>{{ record.remark }}</span>
              </p>
            </el-timeline-item>
            <el-empty v-if="!detail?.logs?.length" description="暂无处理记录" :image-size="60" />
          </el-timeline>
        </div>

        <div class="card" style="margin-top: 20px">
          <div class="section-title">
            <span>审计备注</span>
            <el-button type="primary" link style="float: right; margin: 0" :icon="Plus" @click="openRemarkDialog">
              添加
            </el-button>
          </div>
          <div class="remark-content">
            <div v-if="detail?.audit_notes?.length" class="audit-notes-list">
              <div v-for="note in detail.audit_notes" :key="note.id" class="audit-note-item">
                <div class="audit-note-header">
                  <span class="audit-note-operator">
                    <el-tag size="small" type="info" effect="plain" style="margin-right: 6px">#{{ note.id }}</el-tag>
                    {{ note.operator }}
                  </span>
                  <span class="audit-note-time">{{ formatDate(note.created_at, true) }}</span>
                </div>
                <div class="audit-note-content">{{ note.content }}</div>
              </div>
            </div>
            <el-empty v-else description="暂无备注" :image-size="60" />
          </div>
        </div>

        <div class="card" style="margin-top: 20px">
          <div class="section-title">
            <span>异常原因</span>
            <el-button type="primary" link style="float: right; margin: 0" :icon="Warning" @click="openExceptionDialog">
              记录异常
            </el-button>
          </div>
          <div class="exception-content">
            <div v-if="detail?.exceptions?.length" class="exceptions-list">
              <el-alert
                v-for="ex in detail.exceptions"
                :key="ex.id"
                :title="`${ex.reason_type}: ${ex.description}`"
                type="error"
                :closable="false"
                show-icon
                style="margin-bottom: 8px"
              >
                <template #default>
                  <div style="font-size: 12px; color: #909399; margin-top: 4px">
                    上报人：{{ ex.reported_by }} · {{ formatDate(ex.created_at) }}
                  </div>
                </template>
              </el-alert>
            </div>
            <el-empty v-else description="暂无异常记录" :image-size="60" />
          </div>
        </div>

        <div class="card operation-card" style="margin-top: 20px">
          <div class="section-title">
            <span>操作按钮</span>
          </div>
          <el-alert
            type="info"
            :closable="false"
            show-icon
            style="margin-bottom: 16px"
          >
            <template #title>
              <strong>状态流转说明</strong>
            </template>
            <p style="margin: 6px 0 0 0; line-height: 1.6; font-size: 12px">
              待分派 → 运营专员可分派给仓配主管<br />
              已转办 → 仓配主管处理中段，完成后交店铺负责人<br />
              已回访 → 店铺负责人最终确认，流程结束
            </p>
          </el-alert>
          <div class="operation-buttons">
            <el-button
              type="primary"
              :icon="Switch"
              style="width: 100%; margin-bottom: 12px"
              :disabled="order?.status !== 'pending_assign'"
              @click="openTransferDialog"
            >
              转办（待分派→已转办）
            </el-button>
            <el-button
              type="success"
              :icon="CircleCheck"
              style="width: 100%; margin-bottom: 12px"
              :disabled="order?.status !== 'assigned'"
              @click="handleAdvanceToVisited"
            >
              流转到已回访（仓配→店铺）
            </el-button>
            <el-button
              type="warning"
              :icon="RefreshLeft"
              style="width: 100%; margin-bottom: 12px"
              :disabled="order?.status === 'visited'"
              @click="openReturnDialog"
            >
              退回补正
            </el-button>
            <el-button
              style="width: 100%; margin-bottom: 12px"
              :icon="CircleCheck"
              @click="handleReview"
            >
              复核（检查缺材料/逾期）
            </el-button>
            <el-button
              :icon="EditPen"
              style="width: 100%; margin-bottom: 12px"
              @click="openRemarkDialog"
            >
              添加备注
            </el-button>
            <el-button
              type="danger"
              :icon="Warning"
              style="width: 100%"
              @click="openExceptionDialog"
            >
              记录异常
            </el-button>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-dialog v-model="transferDialogVisible" title="转办单据" width="420px">
      <el-form :model="transferForm" label-width="80px">
        <el-form-item label="转办给">
          <el-input v-model="transferForm.handler" placeholder="请输入处理人姓名" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="transferForm.remark"
            type="textarea"
            :rows="2"
            placeholder="请输入转办备注（可选）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="transferDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="transferLoading" @click="handleTransfer">确认转办</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="returnDialogVisible" title="退回补正" width="420px">
      <el-form :model="returnForm" label-width="80px">
        <el-form-item label="退回原因">
          <el-input
            v-model="returnForm.remark"
            type="textarea"
            :rows="4"
            placeholder="请输入退回补正原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="returnLoading" @click="handleReturn">确认退回</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="remarkDialogVisible" title="添加备注" width="420px">
      <el-form :model="remarkForm" label-width="80px">
        <el-form-item label="备注内容">
          <el-input
            v-model="remarkForm.remark"
            type="textarea"
            :rows="4"
            placeholder="请输入备注内容"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="remarkDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="remarkLoading" @click="handleAddRemark">确认添加</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="exceptionDialogVisible" title="记录异常" width="420px">
      <el-form :model="exceptionForm" label-width="80px">
        <el-form-item label="异常类型">
          <el-input v-model="exceptionForm.reason_type" placeholder="如：商品损坏、物流丢失等" />
        </el-form-item>
        <el-form-item label="详细描述">
          <el-input
            v-model="exceptionForm.description"
            type="textarea"
            :rows="4"
            placeholder="请输入异常详细描述"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="exceptionDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="exceptionLoading" @click="handleRecordException">确认记录</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="uploadDialogVisible" title="上传附件" width="420px">
      <el-form :model="uploadForm" label-width="80px">
        <el-form-item label="文件名">
          <el-input v-model="uploadForm.file_name" placeholder="请输入文件名" />
        </el-form-item>
        <el-form-item label="文件链接">
          <el-input v-model="uploadForm.file_url" placeholder="请输入文件URL" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="uploadDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="uploadLoading" @click="handleUploadAttachment">确认上传</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="auditResultVisible" title="复核结果" width="500px">
      <el-result
        v-if="auditResultData"
        :icon="auditResultData.audit_passed ? 'success' : 'warning'"
        :title="auditResultData.audit_passed ? '复核通过' : '复核未通过'"
        :sub-title="auditResultData.audit_result"
      >
        <template #extra>
          <div style="text-align: left; width: 100%">
            <el-descriptions :column="1" border size="small">
              <el-descriptions-item label="是否逾期">
                <el-tag :type="auditResultData.is_overdue ? 'danger' : 'success'" size="small">
                  {{ auditResultData.is_overdue ? '已逾期' : '未逾期' }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="缺失材料" v-if="auditResultData.missing_items?.length">
                <el-tag
                  v-for="(item, idx) in auditResultData.missing_items"
                  :key="idx"
                  type="danger"
                  size="small"
                  style="margin-right: 6px"
                >
                  {{ item }}
                </el-tag>
              </el-descriptions-item>
            </el-descriptions>
            <el-alert
              v-if="!auditResultData.audit_passed"
              type="warning"
              :closable="false"
              show-icon
              style="margin-top: 12px"
            >
              <template #title>该单据将继续留在待处理列表，请补充材料后重新复核</template>
            </el-alert>
          </div>
        </template>
      </el-result>
      <template #footer>
        <el-button type="primary" @click="auditResultVisible = false">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowLeft,
  Upload,
  Plus,
  Warning,
  Switch,
  CircleCheck,
  RefreshLeft,
  EditPen,
  Paperclip
} from '@element-plus/icons-vue'
import { useOrderStore, getStatusText } from '@/stores/order'
import { getDeadlineStatus, getDeadlineStatusText, getDeadlineStatusType, formatDate } from '@/utils/date'

const route = useRoute()
const router = useRouter()
const orderStore = useOrderStore()

const loading = ref(false)
const orderId = computed(() => route.params.id)
const order = computed(() => orderStore.currentOrder)
const detail = computed(() => orderStore.currentOrderDetail)
const returnReasonText = computed(() => order.value?.return_reason || '')
const processResultText = computed(() => order.value?.processing_result || '')

const evidenceActiveStep = computed(() => {
  let step = 0
  if (order.value?.return_application) step = 1
  if (order.value?.quality_inspection) step = 2
  if (order.value?.refund_confirmation) step = 3
  return step
})

const transferDialogVisible = ref(false)
const transferLoading = ref(false)
const transferForm = reactive({ handler: '', remark: '' })

const returnDialogVisible = ref(false)
const returnLoading = ref(false)
const returnForm = reactive({ remark: '' })

const remarkDialogVisible = ref(false)
const remarkLoading = ref(false)
const remarkForm = reactive({ remark: '' })

const exceptionDialogVisible = ref(false)
const exceptionLoading = ref(false)
const exceptionForm = reactive({ reason_type: '', description: '' })

const uploadDialogVisible = ref(false)
const uploadLoading = ref(false)
const uploadForm = reactive({ file_name: '', file_url: '' })

const goBack = () => {
  router.push('/orders')
}

const getPriorityType = (priority) => {
  const map = { high: 'danger', medium: 'warning', low: 'info' }
  return map[priority] || 'info'
}

const getStatusType = (status) => {
  const map = { pending_assign: 'info', assigned: 'warning', visited: 'success' }
  return map[status] || 'info'
}

const getDeadlineType = (date) => getDeadlineStatusType(date)
const getDeadlineText = (date) => getDeadlineStatusText(date)

const getEvidenceStatusText = (status) => {
  return status === true ? '已确认' : '待确认'
}

const getEvidenceTagType = (status) => {
  return status === true ? 'success' : 'warning'
}

const getTimelineType = (action) => {
  if (!action) return ''
  if (action.includes('创建')) return 'primary'
  if (action.includes('分派') || action.includes('转办')) return 'warning'
  if (action.includes('复核') || action.includes('确认') || action.includes('回访')) return 'success'
  if (action.includes('退回') || action.includes('异常')) return 'danger'
  return ''
}

const confirmEvidence = async (field) => {
  try {
    await ElMessageBox.confirm(`确认该环节已完成？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    await orderStore.updateEvidence(orderId.value, field, true)
    ElMessage.success('确认成功')
  } catch (e) {}
}

const cancelEvidence = async (field) => {
  try {
    await ElMessageBox.confirm(`确认取消该环节？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    await orderStore.updateEvidence(orderId.value, field, false)
    ElMessage.success('已取消')
  } catch (e) {}
}

const openUploadDialog = () => {
  uploadForm.file_name = ''
  uploadForm.file_url = ''
  uploadDialogVisible.value = true
}

const previewFile = (row) => {
  if (row.file_url) {
    window.open(row.file_url, '_blank')
  } else {
    ElMessage.info('暂无预览链接')
  }
}

const downloadFile = (row) => {
  if (row.file_url) {
    window.open(row.file_url, '_blank')
  } else {
    ElMessage.info('暂无下载链接')
  }
}

const handleUploadAttachment = async () => {
  if (!uploadForm.file_name) {
    ElMessage.warning('请输入文件名')
    return
  }
  if (!uploadForm.file_url) {
    ElMessage.warning('请输入文件链接')
    return
  }
  uploadLoading.value = true
  try {
    await orderStore.uploadAttachment(orderId.value, uploadForm.file_name, uploadForm.file_url)
    ElMessage.success('上传成功')
    uploadDialogVisible.value = false
    uploadForm.file_name = ''
    uploadForm.file_url = ''
  } catch (e) {
    ElMessage.error(`上传失败：${e?.message || '请重试'}`)
  } finally {
    uploadLoading.value = false
  }
}

const openTransferDialog = () => {
  transferForm.handler = ''
  transferForm.remark = ''
  transferDialogVisible.value = true
}

const handleTransfer = async () => {
  if (!transferForm.handler) {
    ElMessage.warning('请输入处理人')
    return
  }
  transferLoading.value = true
  try {
    await orderStore.assignOrders([Number(orderId.value)], transferForm.handler, transferForm.remark)
    ElMessage.success('转办成功')
    transferDialogVisible.value = false
    transferForm.handler = ''
    transferForm.remark = ''
  } catch (e) {
    ElMessage.error(`转办失败：${e?.message || '请重试'}`)
  } finally {
    transferLoading.value = false
  }
}

const auditResultVisible = ref(false)
const auditResultData = ref(null)

const handleAdvanceToVisited = async () => {
  try {
    await ElMessageBox.confirm('确认将该单据流转到已回访状态？需确保质检入库已完成。', '流转确认', {
      confirmButtonText: '确认流转',
      cancelButtonText: '取消',
      type: 'warning'
    })
    const res = await orderStore.reviewOrder(orderId.value)
    if (res.success) {
      ElMessage.success('已流转到已回访状态')
    }
  } catch (e) {
    if (e !== 'cancel' && e?.message) {
      ElMessage.error(e.message)
    }
  }
}

const handleReview = async () => {
  try {
    await ElMessageBox.prompt('请输入复核备注', '复核退货处理单', {
      confirmButtonText: '确认复核',
      cancelButtonText: '取消',
      inputPlaceholder: '输入复核意见',
      inputValidator: (val) => !!val || '请输入复核备注'
    }).then(async ({ value }) => {
      const res = await orderStore.auditOrder(orderId.value, value)
      if (res.success) {
        auditResultData.value = res.data
        auditResultVisible.value = true
        if (res.data?.audit_passed) {
          ElMessage.success('复核通过')
        } else {
          ElMessage.warning('复核未通过，请查看详情')
        }
      }
    })
  } catch (e) {}
}

const openReturnDialog = () => {
  returnForm.remark = ''
  returnDialogVisible.value = true
}

const handleReturn = async () => {
  if (!returnForm.remark) {
    ElMessage.warning('请输入退回原因')
    return
  }
  returnLoading.value = true
  try {
    const res = await orderStore.returnCorrection(orderId.value, returnForm.remark)
    if (res.success) {
      ElMessage.success('已退回补正')
      returnDialogVisible.value = false
      returnForm.remark = ''
    }
  } catch (e) {
    ElMessage.error(`退回失败：${e?.message || '请重试'}`)
  } finally {
    returnLoading.value = false
  }
}

const openRemarkDialog = () => {
  remarkForm.remark = ''
  remarkDialogVisible.value = true
}

const handleAddRemark = async () => {
  if (!remarkForm.remark) {
    ElMessage.warning('请输入备注内容')
    return
  }
  remarkLoading.value = true
  try {
    const res = await orderStore.addRemark(orderId.value, remarkForm.remark)
    if (res.success) {
      const payload = res.data || {}
      const { note, log_id, log_success, shared_created_at, trace_id } = payload
      const noteLine = note ? `备注ID: #${note.id}` : ''
      const logLine = log_success
        ? `处理记录ID: #${log_id} ✅`
        : `处理记录: ❌ (备注已落库，处理记录写入失败，trace: ${trace_id})`
      const timeLine = shared_created_at ? `统一时间: ${formatDate(shared_created_at, true)}` : ''
      const lines = [noteLine, logLine, timeLine].filter(Boolean).join('\n')
      ElMessageBox.alert(
        `备注已成功添加。\n\n${lines}\n\n刷新后可在审计备注与处理记录中查看同一条操作。`,
        '备注提交流程确认',
        { confirmButtonText: '好的', type: log_success ? 'success' : 'warning' }
      )
      remarkDialogVisible.value = false
      remarkForm.remark = ''
    }
  } catch (e) {
    const errMsg = e?.message || '操作失败'
    ElMessage.error(`添加备注失败：${errMsg}，请重试`)
  } finally {
    remarkLoading.value = false
  }
}

const openExceptionDialog = () => {
  exceptionForm.reason_type = ''
  exceptionForm.description = ''
  exceptionDialogVisible.value = true
}

const handleRecordException = async () => {
  if (!exceptionForm.description) {
    ElMessage.warning('请输入异常描述')
    return
  }
  exceptionLoading.value = true
  try {
    const res = await orderStore.recordException(
      orderId.value,
      exceptionForm.reason_type || '其他',
      exceptionForm.description
    )
    if (res.success) {
      ElMessage.success('异常已记录')
      exceptionDialogVisible.value = false
      exceptionForm.reason_type = ''
      exceptionForm.description = ''
    }
  } catch (e) {
    ElMessage.error(`记录异常失败：${e?.message || '请重试'}`)
  } finally {
    exceptionLoading.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    await orderStore.getOrderDetail(orderId.value)
  } catch (e) {
    ElMessage.error(e?.message || '加载详情失败')
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.order-detail-page {
  padding-bottom: 20px;
}

.detail-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
  padding: 16px 20px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.detail-header .title {
  flex: 1;
  font-size: 18px;
  font-weight: 600;
  color: #303133;
  margin: 0;
}

.card {
  background: #fff;
  border-radius: 8px;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 16px;
  color: #303133;
  padding-left: 10px;
  border-left: 3px solid #409eff;
  display: flex;
  align-items: center;
}

.evidence-step {
  text-align: center;
  padding-top: 8px;
}

.evidence-actions {
  margin-top: 8px;
}

.timeline-title {
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 4px 0;
  color: #303133;
}

.timeline-operator {
  font-size: 12px;
  color: #909399;
  margin: 0 0 4px 0;
}

.timeline-remark {
  font-size: 13px;
  color: #606266;
  margin: 0;
  line-height: 1.5;
}

.audit-notes-list {
  max-height: 200px;
  overflow-y: auto;
}

.audit-note-item {
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;
}

.audit-note-item:last-child {
  border-bottom: none;
}

.audit-note-header {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #909399;
  margin-bottom: 4px;
}

.audit-note-operator {
  font-weight: 600;
  color: #606266;
}

.audit-note-content {
  font-size: 13px;
  color: #303133;
  line-height: 1.5;
}

.remark-content,
.exception-content {
  min-height: 80px;
}

.operation-card {
  position: sticky;
  top: 20px;
}

.operation-buttons {
  display: flex;
  flex-direction: column;
}
</style>
