<template>
  <div class="page-container">
    <div class="page-header">
      <div>
        <el-button link :icon="ArrowLeft" @click="$router.back()">返回</el-button>
        <h2 class="page-title" style="display: inline-block; margin-left: 8px">
          付款申请单详情 - {{ detail?.application_no }}
        </h2>
      </div>
      <div style="display: flex; gap: 8px">
        <el-tag size="large" :type="statusType(detail?.status)">{{ statusLabel(detail?.status) }}</el-tag>
        <el-tag size="large" type="info" effect="plain">{{ stageLabel(detail?.current_stage) }}</el-tag>
      </div>
    </div>

    <div v-if="loading" style="text-align: center; padding: 80px">
      <el-icon :size="32" class="is-loading"><Loading /></el-icon>
      <p style="margin-top: 12px; color: #909399">加载中...</p>
    </div>

    <template v-else-if="detail">
      <div class="warning-box" v-if="detail.is_overdue">
        <el-icon><WarningFilled /></el-icon>
        <strong>已逾期！</strong>
        要求完成日期：{{ formatDate(detail.expected_date) }}，已超期，请尽快处理。
      </div>
      <div class="conflict-box" v-if="detail.has_version_conflict">
        <div style="display: flex; justify-content: space-between; align-items: center">
          <div>
            <el-icon color="#f56c6c"><WarningFilled /></el-icon>
            <strong style="color: #f56c6c; margin-left: 4px">版本冲突警告</strong>
            <p style="margin-top: 8px; color: #606266">{{ detail.version_conflict_message }}</p>
          </div>
          <el-button type="danger" @click="openConflictResolve">解决冲突并推进</el-button>
        </div>
      </div>
      <div class="rectify-box" v-if="detail.need_rectify">
        <el-icon color="#e6a23c"><Warning /></el-icon>
        <strong style="color: #e6a23c; margin-left: 4px">待补正</strong>
        <p style="margin-top: 8px; color: #606266">{{ detail.rectify_reason }}</p>
      </div>
      <div class="evidence-box" v-if="detail.evidence_missing">
        <el-icon color="#409eff"><InfoFilled /></el-icon>
        <strong style="color: #409eff; margin-left: 4px">证据缺失</strong>
        <p style="margin-top: 8px; color: #606266">{{ detail.evidence_missing_desc }}</p>
      </div>
      <div class="warning-box" v-if="detail.failed_reason">
        <el-icon><CircleCloseFilled /></el-icon>
        <strong>导入失败原因：</strong>{{ detail.failed_reason }}
      </div>

      <div class="card-section">
        <div class="stage-tracker">
          <div
            v-for="(stage, idx) in stageOrder"
            :key="stage"
            class="stage-node"
            :class="getStageClass(stage, idx)"
          >
            <div class="stage-dot">
              <el-icon v-if="getStageIndex(detail.current_stage) > idx"><Check /></el-icon>
              <span v-else>{{ idx + 1 }}</span>
            </div>
            <div class="stage-name">{{ stageLabel(stage) }}</div>
          </div>
        </div>
      </div>

      <el-row :gutter="16">
        <el-col :span="16">
          <div class="card-section">
            <div class="section-title">申请信息</div>
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">申请单号</span>
                <span class="info-value">{{ detail.application_no }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">申请人</span>
                <span class="info-value">{{ detail.applicant_name }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">申请部门</span>
                <span class="info-value">{{ detail.applicant_department }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">付款金额</span>
                <span class="info-value" style="color: #f56c6c; font-size: 18px">¥{{ Number(detail.payment_amount).toLocaleString() }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">要求完成日期</span>
                <span class="info-value" :class="{ 'overdue-text': detail.is_overdue }">{{ formatDate(detail.expected_date) }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">处理人</span>
                <span class="info-value">{{ detail.assignee?.name || '未分派' }}</span>
              </div>
            </div>
            <div style="margin-top: 16px">
              <div class="info-label" style="margin-bottom: 4px">付款事由</div>
              <div style="background: #f5f7fa; padding: 12px; border-radius: 4px">{{ detail.payment_reason }}</div>
            </div>
          </div>

          <div class="card-section">
            <div class="section-title">合同与收款信息</div>
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">合同编号</span>
                <span class="info-value">{{ detail.contract_no || '-' }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">合同名称</span>
                <span class="info-value">{{ detail.contract_name || '-' }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">收款单位</span>
                <span class="info-value">{{ detail.payee_name || '-' }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">开户银行</span>
                <span class="info-value">{{ detail.bank_name || '-' }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">银行账号</span>
                <span class="info-value" style="font-family: monospace">{{ detail.bank_account || '-' }}</span>
              </div>
            </div>
          </div>

          <div class="card-section">
            <div class="section-title">附件与证据</div>
            <el-empty v-if="!detail.attachments?.length" description="暂无附件" :image-size="60" />
            <el-row v-else :gutter="12">
              <el-col v-for="f in detail.attachments" :key="f.id" :span="8">
                <div class="attachment-item" :class="{ evidence: f.is_evidence }">
                  <div class="file-icon">
                    <el-icon :size="32" :color="f.is_evidence ? '#67c23a' : '#409eff'">
                      <component :is="getFileIcon(f.file_type)" />
                    </el-icon>
                  </div>
                  <div class="file-info">
                    <div class="file-name" :title="f.file_name">{{ f.file_name }}</div>
                    <div class="file-meta">
                      {{ formatSize(f.file_size) }}
                      <el-tag v-if="f.is_evidence" size="small" type="success" effect="dark" style="margin-left: 4px">证据</el-tag>
                    </div>
                  </div>
                </div>
              </el-col>
            </el-row>
          </div>
        </el-col>

        <el-col :span="8">
          <div class="card-section">
            <div class="section-title">处理动作</div>
            <div style="display: flex; flex-direction: column; gap: 10px">
              <template v-if="canAssign">
                <el-button type="primary" size="large" :icon="User" @click="openAssign">分派处理人</el-button>
              </template>
              <template v-if="canProcess">
                <el-button type="primary" size="large" :icon="Right" @click="openTransfer">办理并转办</el-button>
                <el-button type="warning" size="large" :icon="RefreshLeft" @click="openReturnRectify">退回补正</el-button>
              </template>
              <template v-if="canRectify">
                <el-button type="warning" size="large" :icon="EditPen" @click="$router.push(`/rectify?id=${detail.id}`)">前往补正</el-button>
              </template>
              <template v-if="canReview">
                <el-button type="success" size="large" :icon="Check" @click="openReview(true)">复核通过</el-button>
                <el-button type="danger" size="large" :icon="Close" @click="openReview(false)">复核退回</el-button>
              </template>
              <el-empty v-if="!canAssign && !canProcess && !canRectify && !canReview" description="当前岗位无可用操作" :image-size="40" />
            </div>
          </div>

          <div class="card-section">
            <div class="section-title">审计轨迹</div>
            <el-timeline v-if="detail.audit_trails?.length">
              <el-timeline-item
                v-for="(t, idx) in detail.audit_trails"
                :key="t.id"
                :timestamp="formatDate(t.created_at)"
                :type="getTrailType(t.action)"
                :hollow="idx === 0"
              >
                <div style="margin-bottom: 4px">
                  <el-tag size="small" :type="getTrailType(t.action)">
                    {{ actionLabel(t.action) }}
                  </el-tag>
                  <span style="margin-left: 8px; color: #606266; font-size: 13px">{{ t.operator_name }}</span>
                  <el-tag v-if="t.stage" size="small" type="info" effect="plain" style="margin-left: 4px">
                    {{ stageLabel(t.stage) }}
                  </el-tag>
                </div>
                <div style="font-size: 13px; color: #606266; margin-bottom: 4px">
                  {{ t.from_status ? `${statusLabel(t.from_status)} → ` : '' }}{{ statusLabel(t.to_status) }}
                </div>
                <div v-if="t.remark" class="audit-detail" style="color: #303133">
                  {{ t.remark }}
                </div>
                <div v-if="t.rectify_content" class="audit-detail" style="background: #fdf6ec; color: #8c6d1f">
                  <strong>补正内容：</strong>{{ t.rectify_content }}
                </div>
              </el-timeline-item>
            </el-timeline>
            <el-empty v-else description="暂无轨迹" :image-size="60" />
          </div>
        </el-col>
      </el-row>
    </template>

    <el-dialog v-model="assignDialog" title="分派处理人" width="480px">
      <el-form :model="assignForm" label-width="80px">
        <el-form-item label="分派给" required>
          <el-select v-model="assignForm.assigned_to" placeholder="请选择处理人" style="width: 100%">
            <el-option v-for="u in accountants" :key="u.id" :label="u.name" :value="u.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="assignForm.remark" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="assignDialog = false">取消</el-button>
        <el-button type="primary" :loading="actionLoading" @click="submitAssign">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="transferDialog" title="办理并转办" width="480px">
      <el-form :model="transferForm" label-width="80px">
        <el-form-item label="办理说明">
          <el-input v-model="transferForm.remark" type="textarea" :rows="3" placeholder="请输入办理说明" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="transferDialog = false">取消</el-button>
        <el-button type="primary" :loading="actionLoading" @click="submitTransfer">提交转办</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="returnDialog" title="退回补正" width="520px">
      <el-form :model="returnForm" label-width="80px">
        <el-form-item label="退回原因" required>
          <el-input v-model="returnForm.remark" type="textarea" :rows="3" placeholder="请说明退回原因" />
        </el-form-item>
        <el-form-item label="补正要求" required>
          <el-input v-model="returnForm.rectify_content" type="textarea" :rows="4" placeholder="请详细说明需要补正的内容" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnDialog = false">取消</el-button>
        <el-button type="warning" :loading="actionLoading" @click="submitReturn">确认退回</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="reviewDialog" :title="reviewPass ? '复核通过' : '复核退回'" width="520px">
      <el-form :model="reviewForm" label-width="80px">
        <el-form-item label="复核意见" required>
          <el-input v-model="reviewForm.remark" type="textarea" :rows="4" :placeholder="reviewPass ? '请输入复核通过意见' : '请输入退回原因'" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewDialog = false">取消</el-button>
        <el-button :type="reviewPass ? 'success' : 'danger'" :loading="actionLoading" @click="submitReview">确认</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="conflictDialog" title="版本冲突处理" width="560px">
      <div class="conflict-box" style="margin-bottom: 20px">
        {{ detail?.version_conflict_message }}
      </div>
      <el-form label-width="100px">
        <el-form-item label="选定版本" required>
          <el-radio-group v-model="conflictForm.selected_version">
            <el-radio value="V1.0">V1.0：¥568,000（当前版本）</el-radio>
            <el-radio value="V1.1">V1.1：¥582,000（采购部更新）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="推进方式">
          <el-alert type="warning" :closable="false" show-icon style="width: 100%">
            系统将带着版本冲突记录继续推进流程，冲突信息和处理结果将记入审计轨迹。
          </el-alert>
        </el-form-item>
        <el-form-item label="备注说明">
          <el-input v-model="conflictForm.remark" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="conflictDialog = false">取消</el-button>
        <el-button type="danger" :loading="actionLoading" @click="submitConflictResolve">确认解决并推进</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  ArrowLeft, Loading, WarningFilled, Warning, InfoFilled, CircleCloseFilled,
  Check, User, Right, RefreshLeft, EditPen, Close,
  Document, Picture, DataAnalysis, Files
} from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import {
  getPaymentDetail, getUsers,
  assignPayment, transferPayment,
  returnForRectify, reviewPayment, resolveVersionConflict
} from '@/api'
import {
  PaymentStatusLabel, PaymentStatusType,
  ProcessStageLabel, ActionTypeLabel, StageOrder, UserRole
} from '@/types'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const loading = ref(true)
const detail = ref(null)
const stageOrder = StageOrder

const accountants = ref([])

const assignDialog = ref(false)
const assignForm = reactive({ assigned_to: null, remark: '' })
const transferDialog = ref(false)
const transferForm = reactive({ remark: '' })
const returnDialog = ref(false)
const returnForm = reactive({ remark: '', rectify_content: '' })
const reviewDialog = ref(false)
const reviewPass = ref(true)
const reviewForm = reactive({ remark: '' })
const conflictDialog = ref(false)
const conflictForm = reactive({ selected_version: 'V1.0', remark: '', force_push: true })
const actionLoading = ref(false)

const statusLabel = (s) => PaymentStatusLabel[s] || s
const statusType = (s) => PaymentStatusType[s] || 'info'
const stageLabel = (s) => ProcessStageLabel[s] || s
const actionLabel = (a) => ActionTypeLabel[a] || a
const formatDate = (d) => d ? String(d).replace('T', ' ').substring(0, 16) : '-'
const formatSize = (s) => {
  if (!s) return '-'
  if (s < 1024) return s + ' B'
  if (s < 1024 * 1024) return (s / 1024).toFixed(1) + ' KB'
  return (s / 1024 / 1024).toFixed(1) + ' MB'
}

const getStageIndex = (s) => stageOrder.indexOf(s)
const getStageClass = (s, idx) => {
  const currentIdx = getStageIndex(detail.value?.current_stage)
  if (idx < currentIdx) return 'done'
  if (idx === currentIdx) return 'active'
  return ''
}

const getFileIcon = (t) => {
  if (!t) return Files
  if (t.includes('pdf') || t.includes('doc')) return Document
  if (t.includes('image') || t.includes('jpg')) return Picture
  if (t.includes('excel') || t.includes('sheet')) return DataAnalysis
  return Files
}

const getTrailType = (a) => {
  if (a === 'review') return 'success'
  if (a === 'return') return 'warning'
  if (a === 'rectify') return 'warning'
  if (a === 'assign') return 'primary'
  if (a === 'transfer') return 'primary'
  return 'info'
}

const canAssign = computed(() => {
  return userStore.userRole === UserRole.REIMBURSEMENT_STAFF &&
         detail.value?.status === 'pending_assignment'
})

const canProcess = computed(() => {
  return userStore.userRole === UserRole.COST_ACCOUNTANT &&
         detail.value?.status === 'transferred'
})

const canRectify = computed(() => {
  return userStore.userRole === UserRole.REIMBURSEMENT_STAFF &&
         (detail.value?.need_rectify || detail.value?.evidence_missing || detail.value?.failed_reason)
})

const canReview = computed(() => {
  return userStore.userRole === UserRole.FINANCE_MANAGER &&
         detail.value?.status === 'revisited'
})

const loadDetail = async () => {
  loading.value = true
  try {
    detail.value = await getPaymentDetail(route.params.id)
    if (accountants.value.length === 0) {
      accountants.value = await getUsers({ role: UserRole.COST_ACCOUNTANT })
    }
  } finally {
    loading.value = false
  }
}

const openAssign = () => {
  assignForm.assigned_to = null
  assignForm.remark = ''
  assignDialog.value = true
}

const submitAssign = async () => {
  if (!assignForm.assigned_to) return ElMessage.warning('请选择处理人')
  actionLoading.value = true
  try {
    await assignPayment(detail.value.id, assignForm)
    ElMessage.success('分派成功')
    assignDialog.value = false
    loadDetail()
  } finally { actionLoading.value = false }
}

const openTransfer = () => {
  transferForm.remark = ''
  transferDialog.value = true
}

const submitTransfer = async () => {
  actionLoading.value = true
  try {
    await transferPayment(detail.value.id, transferForm)
    ElMessage.success('转办成功')
    transferDialog.value = false
    loadDetail()
  } finally { actionLoading.value = false }
}

const openReturnRectify = () => {
  returnForm.remark = ''
  returnForm.rectify_content = ''
  returnDialog.value = true
}

const submitReturn = async () => {
  if (!returnForm.remark || !returnForm.rectify_content) {
    return ElMessage.warning('请填写退回原因和补正要求')
  }
  actionLoading.value = true
  try {
    await returnForRectify(detail.value.id, returnForm)
    ElMessage.success('已退回补正')
    returnDialog.value = false
    loadDetail()
  } finally { actionLoading.value = false }
}

const openReview = (pass) => {
  reviewPass.value = pass
  reviewForm.remark = ''
  reviewDialog.value = true
}

const submitReview = async () => {
  if (!reviewForm.remark) return ElMessage.warning('请填写复核意见')
  actionLoading.value = true
  try {
    await reviewPayment(detail.value.id, { ...reviewForm, pass: reviewPass.value })
    ElMessage.success(reviewPass.value ? '复核通过' : '已退回')
    reviewDialog.value = false
    loadDetail()
  } finally { actionLoading.value = false }
}

const openConflictResolve = () => {
  conflictDialog.value = true
}

const submitConflictResolve = async () => {
  actionLoading.value = true
  try {
    await resolveVersionConflict(detail.value.id, { ...conflictForm, force_push: true })
    ElMessage.success('版本冲突已解决，流程继续推进')
    conflictDialog.value = false
    loadDetail()
  } finally { actionLoading.value = false }
}

onMounted(loadDetail)
</script>

<style scoped>
.attachment-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  margin-bottom: 12px;
  background: #fafafa;
  transition: all 0.2s;
}
.attachment-item:hover {
  border-color: #409eff;
  background: #f0f9ff;
}
.attachment-item.evidence {
  border-color: #e1f3d8;
  background: #f0f9eb;
}
.file-name {
  font-size: 13px;
  color: #303133;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 160px;
}
.file-meta {
  font-size: 12px;
  color: #909399;
  margin-top: 2px;
}
.overdue-text {
  color: #f56c6c !important;
  font-weight: 600;
}
</style>
