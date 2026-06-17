<template>
  <div class="task-detail-page">
    <div class="page-header">
      <el-button @click="goBack">
        <el-icon><ArrowLeft /></el-icon>返回列表
      </el-button>
      <h2>促销任务详情</h2>
      <div class="header-status">
        <el-tag :type="getStatusType(task?.status)" size="large">
          {{ getStatusLabel(task?.status) }}
        </el-tag>
        <el-tag v-if="task?.overdue_level !== 'normal'" :type="getOverdueType(task?.overdue_level)" size="large" style="margin-left: 8px">
          {{ getOverdueLabel(task?.overdue_level) }}
        </el-tag>
      </div>
    </div>

    <el-row :gutter="16">
      <el-col :span="18">
        <el-card class="detail-card">
          <template #header>
            <span>基本信息</span>
          </template>
          <el-descriptions :column="2" border>
            <el-descriptions-item label="任务编号">{{ task?.task_no }}</el-descriptions-item>
            <el-descriptions-item label="任务标题">{{ task?.title }}</el-descriptions-item>
            <el-descriptions-item label="品类">{{ task?.category || '-' }}</el-descriptions-item>
            <el-descriptions-item label="促销类型">{{ task?.promotion_type || '-' }}</el-descriptions-item>
            <el-descriptions-item label="门店">{{ task?.store }}</el-descriptions-item>
            <el-descriptions-item label="当前处理角色">
              {{ getRoleLabel(task?.current_role) }}
            </el-descriptions-item>
            <el-descriptions-item label="促销开始日期">{{ task?.start_date }}</el-descriptions-item>
            <el-descriptions-item label="促销结束日期">{{ task?.end_date }}</el-descriptions-item>
            <el-descriptions-item label="截止日期">
              <span :class="{ 'overdue-text': task?.is_overdue }">{{ task?.deadline }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="预算金额">¥{{ task?.budget?.toFixed(2) }}</el-descriptions-item>
            <el-descriptions-item label="实际花费">¥{{ task?.actual_cost?.toFixed(2) }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="getStatusType(task?.status)">{{ getStatusLabel(task?.status) }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="采购员">{{ task?.buyer_name || '-' }}</el-descriptions-item>
            <el-descriptions-item label="门店主管">{{ task?.store_manager_name || '-' }}</el-descriptions-item>
            <el-descriptions-item label="区域督导">{{ task?.area_supervisor_name || '-' }}</el-descriptions-item>
            <el-descriptions-item label="创建人">{{ task?.creator_name }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ task?.created_at }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ task?.updated_at }}</el-descriptions-item>
            <el-descriptions-item label="任务描述" :span="2">{{ task?.description || '-' }}</el-descriptions-item>
            <el-descriptions-item v-if="task?.return_reason" label="退回原因" :span="2">
              <div class="return-reason">{{ task.return_reason }}</div>
            </el-descriptions-item>
            <el-descriptions-item v-if="task?.failure_reason" label="失败原因" :span="2">
              <div class="failure-reason">{{ task.failure_reason }}</div>
            </el-descriptions-item>
          </el-descriptions>
        </el-card>

        <el-card class="detail-card" style="margin-top: 16px">
          <template #header>
            <div class="card-header">
              <span>过程核验区</span>
            </div>
          </template>
          <div class="process-section">
            <div class="process-steps">
              <el-steps :active="currentStep" finish-status="success" align-center>
                <el-step title="促销任务登记" description="采购员" />
                <el-step title="分派转办" description="采购员→门店主管" />
                <el-step title="过程核验" description="门店主管" />
                <el-step title="复核归档" description="区域督导" />
              </el-steps>
            </div>

            <div class="operation-area">
              <h4>可操作区域</h4>

              <div v-if="currentRole === 'buyer' && canBuyerOperate" class="buyer-actions">
                <el-alert v-if="task?.status === 'pending_assign'" type="info" :closable="false" style="margin-bottom: 12px">
                  <template #title>待分派：请将任务分派给门店主管处理</template>
                </el-alert>
                <el-alert v-if="task?.status === 'reviewed'" type="success" :closable="false" style="margin-bottom: 12px">
                  <template #title>已回访：区域督导已复核，可以归档</template>
                </el-alert>

                <div v-if="task?.status === 'pending_assign'" class="action-form">
                  <el-form :model="assignForm" label-width="100px">
                    <el-form-item label="门店主管">
                      <el-select v-model="assignForm.store_manager_id" placeholder="请选择" style="width: 300px">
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
                        v-model="assignForm.process_deadline"
                        type="datetime"
                        placeholder="选择截止时间"
                        style="width: 300px"
                      />
                    </el-form-item>
                    <el-form-item label="备注">
                      <el-input v-model="assignForm.remark" type="textarea" :rows="2" style="width: 300px" />
                    </el-form-item>
                    <el-form-item>
                      <el-button type="primary" @click="handleAssign">
                        <el-icon><Check /></el-icon>分派任务
                      </el-button>
                    </el-form-item>
                  </el-form>
                </div>

                <div v-if="task?.status === 'reviewed'" class="action-buttons">
                  <el-button type="success" @click="handleArchive">
                    <el-icon><FolderChecked /></el-icon>归档任务
                  </el-button>
                </div>
              </div>

              <div v-if="currentRole === 'store_manager' && canStoreOperate" class="store-actions">
                <el-alert v-if="task?.status === 'assigned'" type="warning" :closable="false" style="margin-bottom: 12px">
                  <template #title>已转办：请开始处理促销任务并提交过程核验</template>
                </el-alert>
                <el-alert v-if="task?.status === 'returned'" type="error" :closable="false" style="margin-bottom: 12px">
                  <template #title>已退回：请根据退回原因补正后重新提交</template>
                </el-alert>
                <el-alert v-if="task?.status === 'in_progress'" type="info" :closable="false" style="margin-bottom: 12px">
                  <template #title>处理中：请完成处理后提交复核</template>
                </el-alert>

                <div class="action-buttons" v-if="task?.status === 'assigned' || task?.status === 'returned'">
                  <el-button type="primary" @click="handleProcess">
                    <el-icon><Setting /></el-icon>开始处理
                  </el-button>
                </div>

                <div v-if="task?.status === 'in_progress' || task?.status === 'returned'" class="action-form">
                  <el-form :model="submitForm" label-width="100px">
                    <el-form-item label="区域督导">
                      <el-select v-model="submitForm.area_supervisor_id" placeholder="请选择" style="width: 300px">
                        <el-option
                          v-for="u in supervisors"
                          :key="u.id"
                          :label="u.name"
                          :value="u.id"
                        />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="实际花费">
                      <el-input-number v-model="submitForm.actual_cost" :min="0" :precision="2" style="width: 300px" />
                    </el-form-item>
                    <el-form-item label="复核截止">
                      <el-date-picker
                        v-model="submitForm.review_deadline"
                        type="datetime"
                        placeholder="选择截止时间"
                        style="width: 300px"
                      />
                    </el-form-item>
                    <el-form-item label="备注">
                      <el-input v-model="submitForm.remark" type="textarea" :rows="2" style="width: 300px" />
                    </el-form-item>
                    <el-form-item label="证据链接">
                      <el-input v-model="submitForm.evidence_url" placeholder="证据材料链接" style="width: 300px" />
                    </el-form-item>
                    <el-form-item>
                      <el-button type="primary" @click="handleSubmitReview">
                        <el-icon><Upload /></el-icon>提交复核
                      </el-button>
                    </el-form-item>
                  </el-form>
                </div>
              </div>

              <div v-if="currentRole === 'area_supervisor' && canSupervisorOperate" class="supervisor-actions">
                <el-alert v-if="task?.status === 'pending_review'" type="warning" :closable="false" style="margin-bottom: 12px">
                  <template #title>待复核：请复核任务处理结果</template>
                </el-alert>

                <div v-if="task?.status === 'pending_review'" class="action-form">
                  <el-form :model="reviewForm" label-width="100px">
                    <el-form-item label="复核意见">
                      <el-input v-model="reviewForm.remark" type="textarea" :rows="2" style="width: 400px" />
                    </el-form-item>
                    <el-form-item label="证据链接">
                      <el-input v-model="reviewForm.evidence_url" placeholder="复核证据链接" style="width: 400px" />
                    </el-form-item>
                    <el-form-item>
                      <el-button type="success" @click="handleReview">
                        <el-icon><Check /></el-icon>复核通过
                      </el-button>
                      <el-button type="danger" @click="showReturnDialog = true">
                        <el-icon><RefreshLeft /></el-icon>退回补正
                      </el-button>
                    </el-form-item>
                  </el-form>
                </div>
              </div>

              <div v-if="!canOperate" class="no-operation">
                <el-empty description="当前角色无可操作内容" :image-size="80" />
              </div>
            </div>
          </div>
        </el-card>

        <el-card class="detail-card" style="margin-top: 16px">
          <template #header>
            <span>证据材料</span>
          </template>
          <el-table :data="evidences" stripe>
            <el-table-column prop="title" label="标题" width="200" />
            <el-table-column prop="evidence_type" label="类型" width="100">
              <template #default="{ row }">
                <el-tag size="small">{{ getEvidenceTypeLabel(row.evidence_type) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="description" label="描述" />
            <el-table-column prop="file_url" label="文件链接" width="200">
              <template #default="{ row }">
                <el-link v-if="row.file_url" type="primary" :href="row.file_url" target="_blank">
                  查看文件
                </el-link>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column prop="created_at" label="上传时间" width="180" />
          </el-table>
          <el-empty v-if="evidences.length === 0" description="暂无证据材料" />
        </el-card>
      </el-col>

      <el-col :span="6">
        <el-card class="timeline-card">
          <template #header>
            <span>审计轨迹</span>
          </template>
          <el-timeline>
            <el-timeline-item
              v-for="log in auditLogs"
              :key="log.id"
              :timestamp="log.created_at"
              :type="getTimelineType(log.action)"
            >
              <div class="log-item">
                <div class="log-title">
                  <span class="log-action">{{ getActionLabel(log.action) }}</span>
                  <el-tag size="small" :type="getStatusType(log.to_status)">
                    {{ getStatusLabel(log.to_status) }}
                  </el-tag>
                </div>
                <div class="log-meta">
                  <span>{{ log.operator_name }}</span>
                  <span class="log-role">({{ getRoleLabel(log.operator_role) }})</span>
                </div>
                <div v-if="log.remark" class="log-remark">{{ log.remark }}</div>
              </div>
            </el-timeline-item>
          </el-timeline>
          <el-empty v-if="auditLogs.length === 0" description="暂无操作记录" />
        </el-card>
      </el-col>
    </el-row>

    <el-dialog v-model="showReturnDialog" title="退回补正" width="500px">
      <el-form :model="returnForm" label-width="100px">
        <el-form-item label="退回原因" required>
          <el-input v-model="returnForm.return_reason" type="textarea" :rows="4" placeholder="请输入退回原因" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showReturnDialog = false">取消</el-button>
        <el-button type="danger" @click="handleReturn">确认退回</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  getTask,
  getTaskAuditLogs,
  getTaskEvidences,
  assignTask as apiAssignTask,
  processTask as apiProcessTask,
  submitReview as apiSubmitReview,
  reviewTask as apiReviewTask,
  returnTask as apiReturnTask,
  archiveTask as apiArchiveTask,
} from '../api/task'
import { listUsers as apiListUsers } from '../api/user'
import { useUserStore } from '../store/user'
import { storeToRefs } from 'pinia'
import { STATUS_MAP, ROLE_MAP, OVERDUE_MAP, ACTION_MAP, EVIDENCE_TYPE_MAP } from '../utils/constants'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const { currentUser, currentRole } = storeToRefs(userStore)

const task = ref(null)
const auditLogs = ref([])
const evidences = ref([])
const storeManagers = ref([])
const supervisors = ref([])

const assignForm = reactive({
  store_manager_id: null,
  process_deadline: '',
  remark: ''
})

const submitForm = reactive({
  area_supervisor_id: null,
  actual_cost: 0,
  review_deadline: '',
  remark: '',
  evidence_url: ''
})

const reviewForm = reactive({
  remark: '',
  evidence_url: ''
})

const returnForm = reactive({
  return_reason: ''
})

const showReturnDialog = ref(false)

const getStatusLabel = (status) => status ? (STATUS_MAP[status]?.label || status) : ''
const getStatusType = (status) => status ? (STATUS_MAP[status]?.type || 'info') : 'info'
const getRoleLabel = (role) => role ? (ROLE_MAP[role] || role) : ''
const getOverdueLabel = (level) => level ? (OVERDUE_MAP[level]?.label || level) : ''
const getOverdueType = (level) => level ? (OVERDUE_MAP[level]?.type || 'info') : 'info'
const getActionLabel = (action) => action ? (ACTION_MAP[action] || action) : ''
const getEvidenceTypeLabel = (type) => type ? (EVIDENCE_TYPE_MAP[type] || type) : ''

const currentStep = computed(() => {
  if (!task.value) return 0
  const status = task.value.status
  if (status === 'pending_assign') return 0
  if (status === 'assigned') return 1
  if (status === 'in_progress' || status === 'pending_review' || status === 'returned') return 2
  if (status === 'reviewed' || status === 'completed') return 3
  return 0
})

const canBuyerOperate = computed(() => {
  if (!task.value) return false
  return ['pending_assign', 'reviewed'].includes(task.value.status)
})

const canStoreOperate = computed(() => {
  if (!task.value) return false
  return ['assigned', 'in_progress', 'returned'].includes(task.value.status)
})

const canSupervisorOperate = computed(() => {
  if (!task.value) return false
  return task.value.status === 'pending_review'
})

const canOperate = computed(() => {
  if (currentRole.value === 'buyer') return canBuyerOperate.value
  if (currentRole.value === 'store_manager') return canStoreOperate.value
  if (currentRole.value === 'area_supervisor') return canSupervisorOperate.value
  return false
})

const getTimelineType = (action) => {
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

const loadTask = async () => {
  try {
    const res = await getTask(route.params.id)
    task.value = res.data
  } catch (e) {
    console.error('加载任务详情失败', e)
  }
}

const loadAuditLogs = async () => {
  try {
    const res = await getTaskAuditLogs(route.params.id)
    auditLogs.value = res.data || []
  } catch (e) {
    console.error('加载审计日志失败', e)
  }
}

const loadEvidences = async () => {
  try {
    const res = await getTaskEvidences(route.params.id)
    evidences.value = res.data || []
  } catch (e) {
    console.error('加载证据列表失败', e)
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

const loadSupervisors = async () => {
  try {
    const res = await apiListUsers('area_supervisor')
    supervisors.value = res.data || []
  } catch (e) {
    console.error('加载督导列表失败', e)
  }
}

const handleAssign = async () => {
  if (!assignForm.store_manager_id) {
    ElMessage.warning('请选择门店主管')
    return
  }
  if (!assignForm.process_deadline) {
    ElMessage.warning('请选择处理截止时间')
    return
  }
  try {
    const data = {
      task_id: task.value.id,
      store_manager_id: assignForm.store_manager_id,
      process_deadline: assignForm.process_deadline,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: assignForm.remark
    }
    await apiAssignTask(data)
    ElMessage.success('分派成功')
    refreshAll()
  } catch (e) {
    console.error('分派失败', e)
  }
}

const handleProcess = async () => {
  try {
    const data = {
      task_id: task.value.id,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value
    }
    await apiProcessTask(data)
    ElMessage.success('已开始处理')
    refreshAll()
  } catch (e) {
    console.error('处理失败', e)
  }
}

const handleSubmitReview = async () => {
  if (!submitForm.area_supervisor_id) {
    ElMessage.warning('请选择区域督导')
    return
  }
  if (!submitForm.review_deadline) {
    ElMessage.warning('请选择复核截止时间')
    return
  }
  try {
    const data = {
      task_id: task.value.id,
      area_supervisor_id: submitForm.area_supervisor_id,
      actual_cost: submitForm.actual_cost,
      review_deadline: submitForm.review_deadline,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: submitForm.remark,
      evidence_url: submitForm.evidence_url
    }
    await apiSubmitReview(data)
    ElMessage.success('提交复核成功')
    refreshAll()
  } catch (e) {
    console.error('提交失败', e)
  }
}

const handleReview = async () => {
  try {
    const data = {
      task_id: task.value.id,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: reviewForm.remark,
      evidence_url: reviewForm.evidence_url
    }
    await apiReviewTask(data)
    ElMessage.success('复核通过')
    refreshAll()
  } catch (e) {
    console.error('复核失败', e)
  }
}

const handleReturn = async () => {
  if (!returnForm.return_reason) {
    ElMessage.warning('请输入退回原因')
    return
  }
  try {
    const data = {
      task_id: task.value.id,
      return_reason: returnForm.return_reason,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value
    }
    await apiReturnTask(data)
    ElMessage.success('已退回')
    showReturnDialog.value = false
    returnForm.return_reason = ''
    refreshAll()
  } catch (e) {
    console.error('退回失败', e)
  }
}

const handleArchive = async () => {
  try {
    const data = {
      task_id: task.value.id,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value
    }
    await apiArchiveTask(data)
    ElMessage.success('归档成功')
    refreshAll()
  } catch (e) {
    console.error('归档失败', e)
  }
}

const refreshAll = () => {
  loadTask()
  loadAuditLogs()
  loadEvidences()
}

const goBack = () => {
  router.back()
}

onMounted(() => {
  loadTask()
  loadAuditLogs()
  loadEvidences()
  loadStoreManagers()
  loadSupervisors()
})
</script>

<style scoped>
.task-detail-page {
  padding: 0;
}
.page-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}
.page-header h2 {
  margin: 0;
  flex: 1;
  color: #2b5f3e;
}
.header-status {
  display: flex;
  align-items: center;
}
.detail-card {
  margin-bottom: 0;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.overdue-text {
  color: #f56c6c;
  font-weight: 600;
}
.return-reason,
.failure-reason {
  color: #f56c6c;
  background: #fef0f0;
  padding: 8px 12px;
  border-radius: 4px;
}
.process-section {
  padding: 10px 0;
}
.process-steps {
  margin-bottom: 24px;
}
.operation-area h4 {
  margin: 0 0 16px 0;
  color: #303133;
}
.action-form {
  background: #f5f7f6;
  padding: 16px;
  border-radius: 8px;
}
.action-buttons {
  display: flex;
  gap: 12px;
}
.no-operation {
  padding: 20px 0;
}
.timeline-card {
  position: sticky;
  top: 20px;
}
.log-item {
  font-size: 13px;
}
.log-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.log-action {
  font-weight: 600;
  color: #303133;
}
.log-meta {
  color: #909399;
  font-size: 12px;
  margin-bottom: 4px;
}
.log-role {
  margin-left: 2px;
}
.log-remark {
  color: #606266;
  background: #f4f4f5;
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 12px;
}
</style>
