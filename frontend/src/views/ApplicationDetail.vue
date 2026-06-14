<template>
  <div class="application-detail-page" v-loading="loading">
    <div class="detail-header">
      <div class="header-left">
        <el-button :icon="ArrowLeft" text @click="goBack">
          返回列表
        </el-button>
        <div class="title-group">
          <h2 class="page-title">
            申请详情
            <el-tag type="info" effect="plain" round class="id-tag">
              {{ application?.code || '-' }}
            </el-tag>
            <el-tag type="info" effect="dark" round class="version-tag" v-if="application">
              v{{ currentVersion }}
            </el-tag>
          </h2>
          <div class="subtitle-row">
            <StatusBadge v-if="application" :status="application.status" size="large" />
            <PriorityTag v-if="application" :priority="application.priority" />
            <DeadlineTag v-if="application" :deadline="application.deadline" />
          </div>
        </div>
      </div>
      <div class="header-right">
        <el-button plain :icon="Document" @click="handlePrint">打印</el-button>
        <el-button type="primary" plain :icon="Refresh" @click="fetchDetail">
          刷新
        </el-button>
      </div>
    </div>

    <div class="steps-card card-shadow mb-16">
      <el-steps :active="activeStep" align-center finish-status="success" process-status="primary">
        <el-step title="申请登记" :description="application?.createTime || '-'" />
        <el-step title="班主任接单" :description="acceptTime || '待处理'" />
        <el-step title="过程核验" :description="verifyTime || '待核验'" />
        <el-step title="复核归档" :description="archiveTime || '待复核'" />
      </el-steps>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <div class="section-card card-shadow mb-16">
          <div class="section-title">
            <el-icon><Document /></el-icon>
            <span>模块一：补课申请登记</span>
            <el-tag size="small" :type="isModuleEditable(1) ? 'success' : 'info'" effect="light">
              {{ isModuleEditable(1) ? '可编辑' : '只读' }}
            </el-tag>
          </div>
          <el-form :model="formData" label-width="120px" class="detail-form" :disabled="!isModuleEditable(1)">
            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item label="学生姓名">
                  <el-input v-model="formData.studentName" placeholder="请输入学生姓名" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="年级">
                  <el-select v-model="formData.grade" placeholder="请选择年级" style="width: 100%">
                    <el-option label="一年级" value="一年级" />
                    <el-option label="二年级" value="二年级" />
                    <el-option label="三年级" value="三年级" />
                    <el-option label="四年级" value="四年级" />
                    <el-option label="五年级" value="五年级" />
                    <el-option label="六年级" value="六年级" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="课程类型">
                  <el-select v-model="formData.courseType" placeholder="请选择课程" style="width: 100%">
                    <el-option label="语文" value="语文" />
                    <el-option label="数学" value="数学" />
                    <el-option label="英语" value="英语" />
                    <el-option label="物理" value="物理" />
                    <el-option label="化学" value="化学" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="优先级">
                  <el-select v-model="formData.priority" placeholder="请选择" style="width: 100%">
                    <el-option label="高优先级" value="high" />
                    <el-option label="中优先级" value="medium" />
                    <el-option label="低优先级" value="low" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="原上课日期">
                  <el-date-picker
                    v-model="formData.originalDate"
                    type="date"
                    value-format="YYYY-MM-DD"
                    style="width: 100%"
                    placeholder="请选择原上课日期"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="补课日期">
                  <el-date-picker
                    v-model="formData.makeUpDate"
                    type="date"
                    value-format="YYYY-MM-DD"
                    style="width: 100%"
                    placeholder="请选择补课日期"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="开始时间">
                  <el-time-picker
                    v-model="formData.startTime"
                    format="HH:mm"
                    value-format="HH:mm"
                    placeholder="选择开始时间"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="结束时间">
                  <el-time-picker
                    v-model="formData.endTime"
                    format="HH:mm"
                    value-format="HH:mm"
                    placeholder="选择结束时间"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="截止日期">
                  <el-date-picker
                    v-model="formData.deadline"
                    type="date"
                    value-format="YYYY-MM-DD"
                    style="width: 100%"
                    placeholder="请选择截止日期"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="指派班主任">
                  <el-select v-model="formData.assigneeId" placeholder="请选择班主任" style="width: 100%">
                    <el-option
                      v-for="item in teacherOptions"
                      :key="item.id || item.value"
                      :label="item.name || item.label"
                      :value="item.id || item.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="24">
                <el-form-item label="申请原因">
                  <el-input
                    v-model="formData.reason"
                    type="textarea"
                    :rows="3"
                    placeholder="请输入申请原因"
                  />
                </el-form-item>
              </el-col>
            </el-row>
            <div class="form-actions" v-if="isModuleEditable(1)">
              <el-button type="primary" :icon="Check" @click="handleSaveModuleOne">保存修改</el-button>
              <el-button v-if="application?.status === 'returned'" type="success" :icon="WarningFilled" @click="handleResubmit">
                重新提交
              </el-button>
            </div>
          </el-form>
        </div>

        <div class="section-card card-shadow mb-16">
          <div class="section-title">
            <el-icon><CircleCheck /></el-icon>
            <span>模块二：过程核验</span>
            <el-tag size="small" :type="isModuleEditable(2) ? 'success' : 'info'" effect="light">
              {{ isModuleEditable(2) ? '可处理' : '只读' }}
            </el-tag>
          </div>
          <el-form label-width="140px" class="detail-form" :disabled="!isModuleEditable(2)">
            <el-divider content-position="left">请假补课核验</el-divider>
            <el-row :gutter="20">
              <el-col :span="24">
                <el-form-item label="请假证明材料">
                  <el-input
                    v-model="formData.leaveProof"
                    type="textarea"
                    :rows="2"
                    placeholder="请填写请假事实核对结果，如请假日期、原因核实情况等"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="24">
                <el-form-item label="补课完成凭证">
                  <el-input
                    v-model="formData.makeUpProof"
                    type="textarea"
                    :rows="2"
                    placeholder="请填写补课时间、补课内容、补课老师确认等"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="课时核销数量">
                  <el-input-number
                    v-model="formData.hoursUsed"
                    :min="0"
                    :max="100"
                    :precision="1"
                    :step="1"
                    style="width: 100%"
                  />
                </el-form-item>
              </el-col>
            </el-row>
            <el-divider content-position="left">家长确认</el-divider>
            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item label="家长确认">
                  <el-switch
                    v-model="formData.parentConfirm"
                    :active-text="formData.parentConfirm ? '已确认' : '未确认'"
                    inactive-text=""
                  />
                </el-form-item>
              </el-col>
              <el-col :span="24">
                <el-form-item label="家长签字附件">
                  <EvidenceUpload v-model="parentSignFiles" :editable="isModuleEditable(2)" />
                </el-form-item>
              </el-col>
            </el-row>
            <div class="form-actions" v-if="isModuleEditable(2)">
              <el-button type="primary" :icon="Check" v-if="application?.status === 'pending_accept'" @click="handleAccept">
                接单
              </el-button>
              <el-button type="success" :icon="Check" v-if="application?.status === 'accepted'" @click="handleVerifyPass">
                核验通过
              </el-button>
              <el-button type="danger" :icon="Close" v-if="['pending_accept', 'accepted'].includes(application?.status)" @click="openReturnDialog(2)">
                退回
              </el-button>
              <el-button :icon="Edit" @click="handleSaveModuleTwo">暂存核验信息</el-button>
            </div>
          </el-form>
        </div>

        <div class="section-card card-shadow mb-16">
          <div class="section-title">
            <el-icon><Collection /></el-icon>
            <span>模块三：复核归档</span>
            <el-tag size="small" :type="isModuleEditable(3) ? 'success' : 'info'" effect="light">
              {{ isModuleEditable(3) ? '可复核' : '只读' }}
            </el-tag>
          </div>
          <el-descriptions :column="2" border class="review-desc">
            <el-descriptions-item label="学生姓名">{{ application?.studentName || '-' }}</el-descriptions-item>
            <el-descriptions-item label="年级">{{ application?.grade || '-' }}</el-descriptions-item>
            <el-descriptions-item label="课程">{{ application?.courseType || '-' }}</el-descriptions-item>
            <el-descriptions-item label="课时核销">{{ application?.hoursUsed || 0 }} 课时</el-descriptions-item>
            <el-descriptions-item label="请假证明">
              <span :class="application?.leaveProof ? '' : 'text-warning'">
                {{ application?.leaveProof ? '已填写' : '未填写' }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="补课凭证">
              <span :class="application?.makeUpProof ? '' : 'text-warning'">
                {{ application?.makeUpProof ? '已填写' : '未填写' }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="家长确认">
              <el-tag :type="application?.parentConfirm ? 'success' : 'warning'" size="small">
                {{ application?.parentConfirm ? '已确认' : '未确认' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="签字附件">
              <span :class="(parentSignFiles.length > 0) ? '' : 'text-warning'">
                {{ parentSignFiles.length > 0 ? `${parentSignFiles.length} 份` : '未上传' }}
              </span>
            </el-descriptions-item>
          </el-descriptions>
          <div class="form-actions mt-16" v-if="isModuleEditable(3)">
            <el-button type="success" :icon="Collection" @click="handleReviewPass">
              复核通过（归档）
            </el-button>
            <el-button type="warning" :icon="RefreshRight" @click="openReturnDialog(3)">
              退回修改
            </el-button>
            <el-button type="danger" :icon="CircleClose" @click="handleReject">
              驳回
            </el-button>
          </div>
        </div>
      </el-col>

      <el-col :span="8">
        <div class="section-card card-shadow mb-16">
          <div class="section-title">
            <el-icon><ChatDotRound /></el-icon>
            <span>处理日志</span>
          </div>
          <el-timeline class="log-timeline">
            <el-timeline-item
              v-for="(log, index) in processRecords"
              :key="log.id || index"
              :timestamp="log.createdAt?.slice(0,16).replace('T',' ') || log.createTime || log.time"
              placement="top"
              :type="mapRecordType(log)"
              :hollow="index === 0"
            >
              <el-card shadow="never" class="log-card">
                <div class="log-header">
                  <span class="log-user">{{ log.operator?.name || log.operatorName || '系统' }}</span>
                  <el-tag size="small" :type="mapRecordType(log)" effect="light">
                    {{ log.action || '操作' }}
                  </el-tag>
                </div>
                <div class="log-content">{{ log.content || log.remark || '-' }}</div>
              </el-card>
            </el-timeline-item>
            <el-empty v-if="processRecords.length === 0" description="暂无处理日志" :image-size="80" />
          </el-timeline>
        </div>

        <div class="section-card card-shadow mb-16">
          <div class="section-title">
            <el-icon><Warning /></el-icon>
            <span>异常原因列表</span>
            <el-tag size="small" type="danger" effect="plain" v-if="exceptions.length > 0">
              {{ exceptions.length }}
            </el-tag>
          </div>
          <div class="exception-list">
            <div v-for="(ex, idx) in exceptions" :key="ex.id || idx" class="exception-item">
              <div class="exception-header">
                <el-tag :type="mapExceptionType(ex.category)" size="small" effect="light">
                  {{ mapExceptionLabel(ex.category) }}
                </el-tag>
                <span class="exception-time">{{ ex.createTime || ex.time }}</span>
              </div>
              <div class="exception-remark">{{ ex.reason || ex.remark || '未填写原因' }}</div>
              <div class="exception-operator">操作人：{{ ex.operator?.name || ex.operatorName || '系统' }}</div>
            </div>
            <el-empty v-if="exceptions.length === 0" description="暂无异常记录" :image-size="80">
              <template #image>
                <el-icon :size="60" color="#c0c4cc"><CircleCheck /></el-icon>
              </template>
            </el-empty>
          </div>
        </div>

        <div class="section-card card-shadow">
          <div class="section-title">
            <el-icon><User /></el-icon>
            <span>相关人员</span>
          </div>
          <div class="person-list">
            <div class="person-item">
              <div class="person-label">创建人</div>
              <div class="person-value">
                <el-avatar :size="28" style="background: #409eff;">
                  {{ (application?.creator?.name || userStore.currentUser.name || '张').charAt(0) }}
                </el-avatar>
                <span>{{ application?.creator?.name || userStore.currentUser.name || '-' }}</span>
              </div>
            </div>
            <div class="person-item">
              <div class="person-label">班主任</div>
              <div class="person-value">
                <el-avatar :size="28" style="background: #67c23a;">
                  {{ (application?.assignee?.name || '刘').charAt(0) }}
                </el-avatar>
                <span>{{ application?.assignee?.name || '-' }}</span>
                <el-tag
                  v-if="['accepted', 'verified', 'archived'].includes(application?.status)"
                  size="small"
                  type="success"
                  effect="plain"
                >已接单</el-tag>
                <el-tag
                  v-else-if="application?.status === 'pending_accept'"
                  size="small"
                  type="warning"
                  effect="plain"
                >待接单</el-tag>
              </div>
            </div>
            <div class="person-item">
              <div class="person-label">家长确认</div>
              <div class="person-value">
                <el-avatar :size="28" style="background: #e6a23c;">家</el-avatar>
                <span>{{ application?.studentName ? application.studentName + '家长' : '-' }}</span>
                <el-tag
                  v-if="application?.parentConfirm"
                  size="small"
                  type="success"
                  effect="plain"
                >已确认</el-tag>
                <el-tag
                  v-else
                  size="small"
                  type="warning"
                  effect="plain"
                >待确认</el-tag>
              </div>
            </div>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-dialog v-model="returnDialogVisible" title="退回申请" width="520px" destroy-on-close>
      <el-form :model="returnForm" label-width="100px">
        <el-form-item label="异常分类" required>
          <el-select v-model="returnForm.type" placeholder="请选择异常分类" style="width: 100%">
            <el-option label="材料缺失" value="material" />
            <el-option label="权限问题" value="permission" />
            <el-option label="时间冲突" value="time" />
            <el-option label="状态异常" value="status" />
          </el-select>
        </el-form-item>
        <el-form-item label="退回原因" required>
          <el-input
            v-model="returnForm.remark"
            type="textarea"
            :rows="4"
            placeholder="请详细说明退回原因，便于教务老师修改"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnDialogVisible = false">取消</el-button>
        <el-button type="danger" @click="handleConfirmReturn">确认退回</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowLeft,
  Document,
  Refresh,
  CircleCheck,
  Collection,
  ChatDotRound,
  Warning,
  User,
  Check,
  Close,
  Edit,
  RefreshRight,
  CircleClose,
  WarningFilled,
  Bell
} from '@element-plus/icons-vue'
import {
  getApplicationDetail,
  updateApplication,
  updateApplicationStatus,
  resubmitApplication,
  getApplicationExceptions
} from '@/api/applications'
import { getProcessRecordsByApplicationId } from '@/api/process'
import { getClassTeacherList } from '@/api/users'
import { useUserStore, ROLE_TYPES } from '@/stores/user'
import StatusBadge from '@/components/StatusBadge.vue'
import PriorityTag from '@/components/PriorityTag.vue'
import DeadlineTag from '@/components/DeadlineTag.vue'
import EvidenceUpload from '@/components/EvidenceUpload.vue'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const loading = ref(false)
const application = ref(null)
const currentVersion = ref(1)
const formData = reactive({
  studentName: '',
  grade: '',
  courseType: '',
  priority: 'medium',
  originalDate: '',
  makeUpDate: '',
  startTime: '',
  endTime: '',
  deadline: '',
  assigneeId: '',
  reason: '',
  leaveProof: '',
  makeUpProof: '',
  hoursUsed: 0,
  parentConfirm: false
})
const processRecords = ref([])
const exceptions = ref([])
const parentSignFiles = ref([])
const teacherOptions = ref([])
const returnDialogVisible = ref(false)
const returnForm = reactive({
  type: 'material',
  remark: '',
  returnModule: 2
})

const activeStep = computed(() => {
  const status = application.value?.status
  if (!status) return 0
  const map = {
    pending_submit: 0,
    pending_accept: 1,
    accepted: 2,
    verified: 3,
    archived: 4,
    returned: 1,
    rejected: 0
  }
  return map[status] ?? 0
})

const acceptTime = computed(() => {
  const r = processRecords.value.find(p => p.action === '接单' || p.operation === 'accept')
  return r?.createTime || r?.time || ''
})

const verifyTime = computed(() => {
  const r = processRecords.value.find(p => p.action === '核验通过' || p.operation === 'verify')
  return r?.createTime || r?.time || ''
})

const archiveTime = computed(() => {
  const r = processRecords.value.find(p => p.action === '复核通过' || p.action === '归档' || p.operation === 'archive')
  return r?.createTime || r?.time || ''
})

const isModuleEditable = (moduleNum) => {
  const role = userStore.currentRole
  const status = application.value?.status
  if (moduleNum === 1) {
    return role === ROLE_TYPES.TEACHER_AFFAIRS && ['pending_submit', 'returned'].includes(status)
  }
  if (moduleNum === 2) {
    return role === ROLE_TYPES.CLASS_TEACHER && ['pending_accept', 'accepted'].includes(status)
  }
  if (moduleNum === 3) {
    return role === ROLE_TYPES.PRINCIPAL && status === 'verified'
  }
  return false
}

const mapRecordType = (log) => {
  const successActions = ['核验通过', '复核通过', '归档', '接单', '创建', '提交']
  const dangerActions = ['退回', '驳回', '取消']
  const act = log.action || log.operation || ''
  if (dangerActions.includes(act)) return 'danger'
  if (successActions.includes(act)) return 'success'
  if (act.includes('通知') || act.includes('修改')) return 'warning'
  return 'primary'
}

const mapExceptionType = (type) => {
  const map = {
    material: 'danger',
    permission: 'warning',
    time: 'primary',
    status: 'info'
  }
  return map[type] || 'info'
}

const mapExceptionLabel = (type) => {
  const map = {
    material: '材料缺失',
    permission: '权限问题',
    time: '时间冲突',
    status: '状态异常'
  }
  return map[type] || '其他'
}

const fetchTeachers = async () => {
  try {
    const res = await getClassTeacherList()
    const data = res.data || res.result || res
    teacherOptions.value = Array.isArray(data) ? data : (data.list || [])
  } catch (err) {
    console.error('获取班主任列表失败', err)
  }
}

const fetchDetail = async () => {
  loading.value = true
  try {
    const id = route.params.id
    const res = await getApplicationDetail(id)
    const data = res.data || res.result || res
    application.value = data
    currentVersion.value = data.version || 1
    Object.assign(formData, {
      studentName: data.studentName || '',
      grade: data.grade || '',
      courseType: data.courseType || '',
      priority: data.priority || 'medium',
      originalDate: data.originalDate || '',
      makeUpDate: data.makeUpDate || '',
      startTime: data.startTime || '',
      endTime: data.endTime || '',
      deadline: data.deadline || '',
      assigneeId: data.assigneeId || '',
      reason: data.reason || '',
      leaveProof: data.leaveProof || '',
      makeUpProof: data.makeUpProof || '',
      hoursUsed: data.hoursUsed || 0,
      parentConfirm: !!data.parentConfirm
    })
    parentSignFiles.value = data.parentSignFiles || data.evidenceList || []
  } catch (err) {
    console.error('获取详情失败', err)
    ElMessage.error('获取详情失败')
  } finally {
    loading.value = false
  }
}

const fetchProcessRecords = async () => {
  try {
    const id = route.params.id
    const res = await getProcessRecordsByApplicationId(id)
    const data = res.data || res.result || res
    processRecords.value = Array.isArray(data) ? data : (data.list || [])
  } catch (err) {
    console.error('获取处理日志失败', err)
  }
}

const fetchExceptions = async () => {
  try {
    const id = route.params.id
    const res = await getApplicationExceptions(id)
    const data = res.data || res.result || res
    exceptions.value = Array.isArray(data) ? data : (data.list || [])
  } catch (err) {
    console.error('获取异常列表失败', err)
  }
}

const refreshAll = () => {
  fetchDetail()
  fetchProcessRecords()
  fetchExceptions()
}

const goBack = () => router.push('/applications')
const handlePrint = () => window.print()

const handleSaveModuleOne = async () => {
  try {
    const id = route.params.id
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    await updateApplication(id, {
      studentName: formData.studentName,
      grade: formData.grade,
      courseType: formData.courseType,
      priority: formData.priority,
      originalDate: formData.originalDate,
      makeUpDate: formData.makeUpDate,
      startTime: formData.startTime,
      endTime: formData.endTime,
      deadline: formData.deadline,
      assigneeId: formData.assigneeId,
      reason: formData.reason,
      operatorId,
      version: currentVersion.value
    })
    ElMessage.success('保存成功')
    refreshAll()
  } catch (err) {
    console.error('保存失败', err)
  }
}

const handleResubmit = async () => {
  try {
    await ElMessageBox.confirm('确认重新提交该申请？提交后将进入待接单状态。', '重新提交确认', {
      type: 'warning',
      confirmButtonText: '确认提交',
      cancelButtonText: '取消'
    })
    const id = route.params.id
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    await resubmitApplication(id, {
      operatorId,
      version: currentVersion.value,
      remark: '教务重新提交',
      studentName: formData.studentName,
      grade: formData.grade,
      courseType: formData.courseType,
      priority: formData.priority,
      originalDate: formData.originalDate,
      makeUpDate: formData.makeUpDate,
      startTime: formData.startTime,
      endTime: formData.endTime,
      deadline: formData.deadline,
      assigneeId: formData.assigneeId,
      reason: formData.reason
    })
    ElMessage.success('重新提交成功')
    refreshAll()
  } catch (err) {
    if (err !== 'cancel') {
      console.error('重提失败', err)
    }
  }
}

const handleSaveModuleTwo = async () => {
  try {
    const id = route.params.id
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    await updateApplication(id, {
      leaveProof: formData.leaveProof,
      makeUpProof: formData.makeUpProof,
      hoursUsed: formData.hoursUsed,
      parentConfirm: formData.parentConfirm,
      parentSignFiles: parentSignFiles.value,
      operatorId,
      version: currentVersion.value
    })
    ElMessage.success('核验信息已暂存')
    refreshAll()
  } catch (err) {
    console.error('保存失败', err)
  }
}

const handleAccept = async () => {
  try {
    await ElMessageBox.confirm('确认接单？接单后由您负责核验。', '接单确认', {
      type: 'warning', confirmButtonText: '确认接单', cancelButtonText: '取消'
    })
    const id = route.params.id
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    const res = await updateApplicationStatus(id, {
      status: 'accepted',
      operatorId,
      version: currentVersion.value,
      remark: `${userStore.currentUser?.name || '班主任'}接单`,
      leaveProof: formData.leaveProof || undefined,
      makeUpProof: formData.makeUpProof || undefined,
      parentConfirm: formData.parentConfirm,
      hoursUsed: formData.hoursUsed || undefined
    })
    ElMessage.success(res?.message || '接单成功')
    refreshAll()
  } catch (err) {
    if (err !== 'cancel') {
      console.error('接单失败', err)
      if (err?.response?.data?.message) ElMessage.error(err.response.data.message)
      else if (err?.message) ElMessage.error(err.message)
    }
  }
}

const handleVerifyPass = async () => {
  try {
    if (!formData.parentConfirm) { ElMessage.warning('请先完成家长确认'); return }
    if (!formData.leaveProof && !formData.makeUpProof) { ElMessage.warning('请至少填写请假证明或补课凭证'); return }
    if (!formData.hoursUsed || formData.hoursUsed <= 0) { ElMessage.warning('请填写课时核销数量'); return }
    await ElMessageBox.confirm('确认核验通过？通过后将提交校长复核归档。', '核验确认', {
      type: 'warning', confirmButtonText: '确认通过', cancelButtonText: '取消'
    })
    const id = route.params.id
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    const res = await updateApplicationStatus(id, {
      status: 'verified',
      operatorId,
      version: currentVersion.value,
      leaveProof: formData.leaveProof,
      makeUpProof: formData.makeUpProof,
      parentConfirm: formData.parentConfirm,
      hoursUsed: formData.hoursUsed,
      remark: `核验通过，材料齐全：${formData.leaveProof ? '请假证明；' : ''}${formData.makeUpProof ? '补课凭证；' : ''}已核销${formData.hoursUsed}课时`
    })
    ElMessage.success(res?.message || '核验通过，已提交校长复核')
    refreshAll()
  } catch (err) {
    if (err !== 'cancel') {
      console.error('核验失败', err)
      if (err?.response?.data?.message) ElMessage.error(`[${err.response.data.category || '错误'}] ${err.response.data.message}`)
      else if (err?.message) ElMessage.error(err.message)
    }
  }
}

const handleReviewPass = async () => {
  try {
    await ElMessageBox.confirm('确认复核通过并归档？此操作将完成全流程不可恢复。', '复核归档确认', {
      type: 'warning', confirmButtonText: '确认归档', cancelButtonText: '取消'
    })
    const id = route.params.id
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    const res = await updateApplicationStatus(id, {
      status: 'archived',
      operatorId,
      version: currentVersion.value,
      remark: '校长复核通过，流程完成归档'
    })
    ElMessage.success(res?.message || '复核通过，已归档')
    refreshAll()
  } catch (err) {
    if (err !== 'cancel') {
      console.error('归档失败', err)
      if (err?.response?.data?.message) ElMessage.error(`[${err.response.data.category || '错误'}] ${err.response.data.message}`)
      else if (err?.message) ElMessage.error(err.message)
    }
  }
}

const handleReject = async () => {
  try {
    const { value: remark } = await ElMessageBox.prompt(
      '请填写驳回原因（流程结束后不可恢复）：',
      '驳回确认',
      {
        type: 'danger',
        confirmButtonText: '确认驳回',
        cancelButtonText: '取消',
        inputType: 'textarea',
        inputValidator: (v) => !!v || '请填写驳回原因'
      }
    )
    const id = route.params.id
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    const res = await updateApplicationStatus(id, {
      status: 'rejected',
      operatorId,
      version: currentVersion.value,
      remark: `驳回原因：${remark}`,
      exceptionType: 'status'
    })
    ElMessage.success(res?.message || '已驳回，流程结束')
    refreshAll()
  } catch (err) {
    if (err !== 'cancel' && err !== false) {
      console.error('驳回失败', err)
      if (err?.response?.data?.message) ElMessage.error(`[${err.response.data.category || '错误'}] ${err.response.data.message}`)
      else if (err?.message) ElMessage.error(err.message)
    }
  }
}

const openReturnDialog = (moduleNum) => {
  returnForm.returnModule = moduleNum
  returnForm.type = 'material'
  returnForm.remark = ''
  returnDialogVisible.value = true
}

const handleConfirmReturn = async () => {
  if (!returnForm.remark) { ElMessage.warning('请填写退回原因'); return }
  if (!returnForm.type) { ElMessage.warning('请选择异常分类'); return }
  try {
    const id = route.params.id
    const operatorId = userStore.currentUser?.id
    if (!operatorId) { ElMessage.error('未获取到登录用户'); return }
    const res = await updateApplicationStatus(id, {
      status: 'returned',
      operatorId,
      version: currentVersion.value,
      remark: `退回原因（${mapExceptionLabel(returnForm.type)}）：${returnForm.remark}`,
      exceptionType: returnForm.type
    })
    ElMessage.success(res?.message || '退回成功')
    returnDialogVisible.value = false
    returnForm.remark = ''
    refreshAll()
  } catch (err) {
    console.error('退回失败', err)
    if (err?.response?.data?.message) ElMessage.error(`[${err.response.data.category || '错误'}] ${err.response.data.message}`)
    else if (err?.message) ElMessage.error(err.message)
  }
}

onMounted(() => {
  fetchTeachers()
  refreshAll()
})
</script>

<style scoped lang="scss">
.application-detail-page {
  .detail-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    background: #fff;
    border-radius: 10px;
    padding: 20px 24px;
    margin-bottom: 20px;
    box-shadow: 0 1px 4px rgba(0, 21, 41, 0.08);

    .header-left {
      display: flex;
      align-items: flex-start;
      gap: 16px;

      .title-group {
        .page-title {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 22px;
          font-weight: 600;
          color: #1f2937;
          margin: 0 0 10px;

          .id-tag {
            font-size: 13px;
            font-weight: 400;
          }

          .version-tag {
            font-size: 12px;
          }
        }

        .subtitle-row {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }
      }
    }

    .header-right {
      display: flex;
      gap: 10px;
    }
  }

  .steps-card {
    background: #fff;
    border-radius: 10px;
    padding: 24px 28px;
  }

  .section-card {
    background: #fff;
    border-radius: 10px;
    padding: 20px;

    .section-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 16px;
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 20px;
      padding-bottom: 12px;
      border-bottom: 1px solid #f0f0f0;

      .el-icon {
        color: #409eff;
      }
    }

    .detail-form {
      .form-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        padding-top: 12px;
        margin-top: 8px;
        border-top: 1px dashed #ebeef5;
      }
    }

    .review-desc {
      :deep(.el-descriptions__label) {
        width: 120px;
      }

      .text-warning {
        color: #e6a23c;
      }
    }

    .log-timeline {
      padding: 4px 8px;
      max-height: 500px;
      overflow-y: auto;

      .log-card {
        border: 1px solid #ebeef5;
        background: #fafafa;

        :deep(.el-card__body) {
          padding: 12px 16px;
        }

        .log-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 6px;

          .log-user {
            font-weight: 600;
            color: #303133;
            font-size: 13px;
          }
        }

        .log-content {
          color: #606266;
          line-height: 1.6;
          font-size: 13px;
        }
      }
    }

    .exception-list {
      display: flex;
      flex-direction: column;
      gap: 10px;

      .exception-item {
        padding: 12px 14px;
        background: #fef0f0;
        border-radius: 6px;
        border: 1px solid #fbc4c4;

        .exception-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 6px;

          .exception-time {
            font-size: 12px;
            color: #909399;
          }
        }

        .exception-remark {
          font-size: 13px;
          color: #606266;
          line-height: 1.6;
          margin-bottom: 4px;
        }

        .exception-operator {
          font-size: 12px;
          color: #909399;
        }
      }
    }

    .person-list {
      display: flex;
      flex-direction: column;
      gap: 12px;

      .person-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px;
        background: #f9fafb;
        border-radius: 8px;

        .person-label {
          font-size: 13px;
          color: #909399;
        }

        .person-value {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 500;
          color: #303133;
        }
      }
    }
  }

  .mb-16 { margin-bottom: 16px; }
  .mt-16 { margin-top: 16px; }
}
</style>
