<template>
  <div>
    <div v-if="acceptance">
      <div class="role-banner mb-16">
        <el-icon><UserFilled /></el-icon>
        <span>当前登录：<b>{{ state.user?.full_name }}</b>（{{ state.user?.role }}）</span>
        <el-tag size="small" type="primary" style="margin-left: 10px">{{ roleAction }}</el-tag>
      </div>

      <div class="flex-between mb-20">
        <div>
          <el-button :icon="ArrowLeft" @click="goBack">返回列表</el-button>
          <h2 class="inline-title">
            验收单 {{ acceptance.order_no }}
            <el-tag :type="statusType(acceptance.status)" effect="light" style="margin-left: 10px">{{ acceptance.status }}</el-tag>
            <el-tag size="small" :type="acceptance.current_role === state.user?.role ? 'primary' : ''" style="margin-left: 8px">{{ acceptance.current_role }}</el-tag>
            <el-tag v-if="acceptance.is_overdue" type="danger" size="small" style="margin-left: 8px">逾期</el-tag>
            <el-tag v-else-if="acceptance.is_expiring" type="warning" size="small" style="margin-left: 8px">临期</el-tag>
            <el-tag v-if="!acceptance.evidence_complete" type="info" size="small" style="margin-left: 8px">缺证据</el-tag>
            <el-tag v-if="acceptance.correction_count > 0" type="warning" size="small" style="margin-left: 8px">补正{{ acceptance.correction_count }}次</el-tag>
          </h2>
        </div>
        <div>
          <template v-if="acceptance.status === '待分派'">
            <el-button v-if="canTransition(acceptance.status, '已转办')" type="warning" :icon="Switch" @click="showStatusDialog('已转办')">转办</el-button>
            <el-button v-if="canDoctorConfirm" type="success" @click="showDoctorConfirm">医师确认</el-button>
          </template>
          <template v-else-if="acceptance.status === '已转办'">
            <el-button v-if="canTransition(acceptance.status, '已回访')" type="success" :icon="CircleCheck" @click="showStatusDialog('已回访')">回访</el-button>
            <el-button v-if="canTransition(acceptance.status, '待分派')" type="danger" :icon="RefreshLeft" @click="showStatusDialog('待分派')">退回登记员</el-button>
            <el-button v-if="canReturnCorrection(acceptance.status)" type="warning" :icon="EditPen" @click="showReturnCorrection">退回补正</el-button>
            <el-button v-if="canPharmacyConfirm" type="success" @click="showPharmacyConfirm">药房确认</el-button>
          </template>
          <template v-else-if="acceptance.status === '已回访'">
            <el-button v-if="canTransition(acceptance.status, '已转办')" type="warning" :icon="RefreshLeft" @click="showStatusDialog('已转办')">退回补正</el-button>
            <el-button v-if="canArchive" type="primary" :icon="Folder" @click="handleArchive">归档</el-button>
            <el-button v-if="canPharmacyConfirm" type="success" @click="showPharmacyConfirm">药房确认</el-button>
          </template>
          <el-button v-if="canEdit" type="primary" link @click="editVisible = true">编辑</el-button>
        </div>
      </div>

      <el-row :gutter="20">
        <el-col :span="16">
          <el-card class="card-shadow mb-20" :body-style="{ padding: '20px' }">
            <template #header>
              <span><el-icon><InfoFilled /></el-icon> 基本信息</span>
            </template>
            <el-descriptions :column="2" border>
              <el-descriptions-item label="验收单号">{{ acceptance.order_no }}</el-descriptions-item>
              <el-descriptions-item label="药材名称">{{ acceptance.herb_name }}</el-descriptions-item>
              <el-descriptions-item label="批次号">{{ acceptance.batch_no }}</el-descriptions-item>
              <el-descriptions-item label="数量">{{ acceptance.quantity }} {{ acceptance.unit }}</el-descriptions-item>
              <el-descriptions-item label="供应商">{{ acceptance.supplier || '-' }}</el-descriptions-item>
              <el-descriptions-item label="入库日期">{{ formatDateTime(acceptance.incoming_date) }}</el-descriptions-item>
              <el-descriptions-item label="预计完成日期">
                <span :class="{ danger: acceptance.is_overdue, warning: acceptance.is_expiring && !acceptance.is_overdue }">
                  {{ formatDate(acceptance.expected_date) }}
                </span>
              </el-descriptions-item>
              <el-descriptions-item label="创建人">{{ acceptance.created_by || '-' }}</el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ formatDateTime(acceptance.created_at) }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDateTime(acceptance.updated_at) }}</el-descriptions-item>
              <el-descriptions-item label="证据是否完整">
                <el-tag :type="acceptance.evidence_complete ? 'success' : 'danger'">
                  {{ acceptance.evidence_complete ? '完整' : '缺失' }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="异常原因" :span="2">
                <span v-if="acceptance.abnormal_reason" style="color: #F56C6C">{{ acceptance.abnormal_reason }}</span>
                <span v-else style="color: #909399">无</span>
              </el-descriptions-item>
            </el-descriptions>
          </el-card>

          <el-card class="card-shadow mb-20" :body-style="{ padding: '20px' }">
            <template #header>
              <div class="flex-between">
                <span><el-icon><Tickets /></el-icon> 证据材料</span>
                <el-button v-if="canAddEvidence" type="primary" size="small" :icon="Plus" @click="showAddEvidence = true">添加证据</el-button>
              </div>
            </template>
            <el-empty v-if="acceptance.evidence.length === 0" description="暂无证据材料" />
            <el-table v-else :data="acceptance.evidence" size="small">
              <el-table-column prop="evidence_type" label="类型" width="140">
                <template #default="{ row }">
                  <el-tag v-if="requiredTypes.includes(row.evidence_type)" type="success" size="small">{{ row.evidence_type }}（必需）</el-tag>
                  <el-tag v-else size="small">{{ row.evidence_type }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="evidence_name" label="文件名称" />
              <el-table-column prop="uploader" label="上传人" width="120" />
              <el-table-column label="上传时间" width="180">
                <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
              </el-table-column>
              <el-table-column label="操作" width="80" v-if="canAddEvidence">
                <template #default="{ row }">
                  <el-button type="danger" size="small" link @click="deleteEvidence(row)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
            <div class="evidence-tip mt-10">
              <el-icon color="#E6A23C"><InfoFilled /></el-icon>
              <span>必需证据类型：入库单、质检报告、资质证明。当前 {{ requiredTypes.filter(t => hasEvidence(t)).length }}/{{ requiredTypes.length }} 已上传</span>
            </div>
          </el-card>

          <el-card class="card-shadow mb-20" :body-style="{ padding: '20px' }">
            <template #header>
              <div class="flex-between">
                <span><el-icon><EditPen /></el-icon> 补正记录</span>
                <el-button v-if="canCreateCorrection" type="primary" size="small" :icon="Plus" @click="showAddCorrection = true">发起补正</el-button>
              </div>
            </template>
            <el-empty v-if="acceptance.corrections.length === 0" description="暂无补正记录" />
            <div v-else>
              <div v-for="corr in acceptance.corrections" :key="corr.id" class="correction-item">
                <div class="flex-between mb-10">
                  <div>
                    <el-tag :type="corr.is_resolved ? 'success' : 'warning'" size="small">
                      {{ corr.is_resolved ? '已完成' : '待处理' }}
                    </el-tag>
                    <span class="corrector">{{ corr.corrector }}（{{ corr.corrector_role }}）</span>
                    <span class="time">{{ formatDateTime(corr.created_at) }}</span>
                  </div>
                  <el-button v-if="!corr.is_resolved && canResolveCorrection" type="primary" size="small" link @click="showResolveCorrection(corr)">完成补正</el-button>
                </div>
                <div class="reason"><b>补正原因：</b>{{ corr.correction_reason }}</div>
                <div v-if="corr.correction_content" class="content"><b>补正内容：</b>{{ corr.correction_content }}</div>
              </div>
            </div>
          </el-card>
        </el-col>

        <el-col :span="8">
          <el-card class="card-shadow mb-20" :body-style="{ padding: '20px' }">
            <template #header>
              <span><el-icon><Clock /></el-icon> 责任链操作记录</span>
            </template>
            <el-timeline>
              <el-timeline-item
                v-for="(op, idx) in acceptance.operations"
                :key="op.id"
                :type="opTypeColor(op.action)"
                :timestamp="formatDateTime(op.created_at)"
                placement="top"
              >
                <div class="op-item">
                  <div class="op-title">
                    <b>{{ op.action }}</b>
                    <el-tag size="small" style="margin-left: 6px">{{ op.operator_role }}</el-tag>
                  </div>
                  <div class="op-detail">{{ op.operator_name }}</div>
                  <div v-if="op.from_status || op.to_status" class="op-status">
                    <template v-if="op.from_status">{{ op.from_status }}</template>
                    <template v-if="op.from_status && op.to_status"> → </template>
                    <template v-if="op.to_status"><b>{{ op.to_status }}</b></template>
                  </div>
                  <div v-if="op.remark" class="op-remark">{{ op.remark }}</div>
                </div>
              </el-timeline-item>
            </el-timeline>
          </el-card>
        </el-col>
      </el-row>

      <el-dialog v-model="editVisible" title="编辑验收单" width="560px">
        <el-form :model="editForm" label-width="110px">
          <el-form-item label="药材名称"><el-input v-model="editForm.herb_name" /></el-form-item>
          <el-form-item label="批次号"><el-input v-model="editForm.batch_no" /></el-form-item>
          <el-form-item label="数量">
            <el-input-number v-model="editForm.quantity" :min="1" />
            <el-select v-model="editForm.unit" style="margin-left: 8px">
              <el-option label="kg" value="kg" /><el-option label="g" value="g" />
              <el-option label="箱" value="箱" /><el-option label="包" value="包" />
            </el-select>
          </el-form-item>
          <el-form-item label="供应商"><el-input v-model="editForm.supplier" /></el-form-item>
          <el-form-item label="入库日期">
            <el-date-picker v-model="editForm.incoming_date" type="datetime" style="width: 100%" />
          </el-form-item>
          <el-form-item label="预计完成日期">
            <el-date-picker v-model="editForm.expected_date" type="date" style="width: 100%" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="editVisible = false">取消</el-button>
          <el-button type="primary" @click="submitEdit">保存</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="statusDialogVisible" :title="statusDialogTitle" width="500px">
        <el-form label-width="100px">
          <el-form-item label="目标状态">
            <el-tag :type="statusType(statusForm.target_status)">{{ statusForm.target_status }}</el-tag>
          </el-form-item>
          <el-form-item label="操作人"><el-input v-model="statusForm.operator_name" disabled /></el-form-item>
          <el-form-item label="角色"><el-input v-model="statusForm.operator_role" disabled /></el-form-item>
          <el-form-item label="操作类型"><el-tag type="primary">{{ statusForm.action_type }}</el-tag></el-form-item>
          <el-form-item label="备注说明" :required="statusForm.remark_required">
            <el-input v-model="statusForm.remark" type="textarea" :rows="3" :placeholder="statusForm.remark_placeholder" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="statusDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="submitStatus">确认{{ statusForm.action_type }}</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="showAddEvidence" title="添加证据材料" width="440px">
        <el-form :model="evidenceForm" label-width="90px">
          <el-form-item label="证据类型">
            <el-select v-model="evidenceForm.evidence_type" style="width: 100%">
              <el-option v-for="t in evidenceTypeOptions" :key="t.value" :label="t.label" :value="t.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="文件名称">
            <el-input v-model="evidenceForm.evidence_name" placeholder="如：XX质检报告.pdf" />
          </el-form-item>
          <el-form-item label="上传人">
            <el-input v-model="evidenceForm.uploader" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="showAddEvidence = false">取消</el-button>
          <el-button type="primary" @click="submitEvidence">添加</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="showAddCorrection" title="发起补正" width="480px">
        <el-form :model="correctionForm" label-width="90px">
          <el-form-item label="补正原因">
            <el-input v-model="correctionForm.correction_reason" type="textarea" :rows="3" placeholder="请描述需要补正的内容" />
          </el-form-item>
          <el-form-item label="补正说明">
            <el-input v-model="correctionForm.correction_content" type="textarea" :rows="2" placeholder="补正说明（可选）" />
          </el-form-item>
          <el-form-item label="发起人"><el-input v-model="correctionForm.corrector" disabled /></el-form-item>
          <el-form-item label="角色"><el-input v-model="correctionForm.corrector_role" disabled /></el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="showAddCorrection = false">取消</el-button>
          <el-button type="primary" @click="submitCorrection">提交</el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="showResolveVisible" title="完成补正" width="460px">
        <el-form label-width="90px">
          <el-form-item label="补正原因"><el-input :model-value="activeCorrection?.correction_reason" disabled /></el-form-item>
          <el-form-item label="补正内容">
            <el-input v-model="resolveForm.correction_content" type="textarea" :rows="3" placeholder="请填写补正完成的内容" />
          </el-form-item>
          <el-form-item label="处理人"><el-input :model-value="state.user?.full_name" disabled /></el-form-item>
          <el-form-item label="角色"><el-input :model-value="state.user?.role" disabled /></el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="showResolveVisible = false">取消</el-button>
          <el-button type="primary" @click="submitResolveCorrection">提交</el-button>
        </template>
      </el-dialog>
    </div>

    <el-empty v-else description="加载中..." />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowLeft, Switch, CircleCheck, RefreshLeft, EditPen, Folder, Plus, Clock, InfoFilled, Tickets, UserFilled
} from '@element-plus/icons-vue'
import { api } from '@/api'
import { useStore } from '@/store'

const route = useRoute()
const router = useRouter()
const { state } = useStore()

const id = route.params.id
const acceptance = ref(null)

const ROLE_PERMISSIONS = {
  '接诊助理': {
    can_edit: true,
    can_add_evidence: true,
    can_create_correction: false,
    can_resolve_correction: false,
    allowed_transitions: [],
    can_doctor_confirm: false,
    can_pharmacy_confirm: false,
    can_archive: false,
    can_return_correction: false
  },
  '药材验收登记员': {
    can_edit: true,
    can_add_evidence: true,
    can_create_correction: true,
    can_resolve_correction: true,
    allowed_transitions: [
      ['待分派', '已转办'],
      ['已转办', '待分派']
    ],
    can_doctor_confirm: false,
    can_pharmacy_confirm: false,
    can_archive: false,
    can_return_correction: false
  },
  '药材验收审核主管': {
    can_edit: true,
    can_add_evidence: true,
    can_create_correction: true,
    can_resolve_correction: false,
    allowed_transitions: [
      ['已转办', '已回访'],
      ['已转办', '待分派'],
      ['已回访', '已转办']
    ],
    can_doctor_confirm: false,
    can_pharmacy_confirm: false,
    can_archive: false,
    can_return_correction: true,
    return_correction_status: ['已转办']
  },
  '中医馆复核负责人': {
    can_edit: true,
    can_add_evidence: true,
    can_create_correction: true,
    can_resolve_correction: false,
    allowed_transitions: [
      ['已回访', '已转办']
    ],
    can_doctor_confirm: false,
    can_pharmacy_confirm: false,
    can_archive: true,
    can_return_correction: true,
    return_correction_status: ['已回访']
  },
  '坐诊医师': {
    can_edit: false,
    can_add_evidence: true,
    can_create_correction: false,
    can_resolve_correction: false,
    allowed_transitions: [],
    can_doctor_confirm: true,
    can_pharmacy_confirm: false,
    can_archive: false,
    can_return_correction: false
  },
  '药房管理员': {
    can_edit: false,
    can_add_evidence: true,
    can_create_correction: false,
    can_resolve_correction: false,
    allowed_transitions: [],
    can_doctor_confirm: false,
    can_pharmacy_confirm: true,
    can_archive: false,
    can_return_correction: false
  }
}

const requiredTypes = ['入库单', '质检报告', '资质证明']
const evidenceTypeOptions = [
  { label: '入库单（必需）', value: '入库单' },
  { label: '质检报告（必需）', value: '质检报告' },
  { label: '资质证明（必需）', value: '资质证明' },
  { label: '照片', value: '照片' },
  { label: '其他', value: '其他' }
]

const currentRolePerm = computed(() => {
  return ROLE_PERMISSIONS[state.user?.role] || {}
})

const roleAction = computed(() => {
  const map = {
    '接诊助理': '负责登记入库',
    '药材验收登记员': '负责补正、分派',
    '药材验收审核主管': '负责办理、审核',
    '中医馆复核负责人': '负责归档、复核',
    '坐诊医师': '负责医师确认',
    '药房管理员': '负责药房确认'
  }
  return map[state.user?.role] || ''
})

const canEdit = computed(() => currentRolePerm.value.can_edit)
const canAddEvidence = computed(() => currentRolePerm.value.can_add_evidence)
const canCreateCorrection = computed(() => currentRolePerm.value.can_create_correction)
const canResolveCorrection = computed(() => currentRolePerm.value.can_resolve_correction)
const canDoctorConfirm = computed(() => currentRolePerm.value.can_doctor_confirm)
const canPharmacyConfirm = computed(() => currentRolePerm.value.can_pharmacy_confirm)
const canArchive = computed(() => currentRolePerm.value.can_archive)

const canTransition = (from, to) => {
  const allowed = currentRolePerm.value.allowed_transitions || []
  return allowed.some(([f, t]) => f === from && t === to)
}

const canReturnCorrection = (status) => {
  if (!currentRolePerm.value.can_return_correction) return false
  const allowed = currentRolePerm.value.return_correction_status || []
  return allowed.includes(status)
}

const hasEvidence = (type) => {
  if (!acceptance.value) return false
  return acceptance.value.evidence.some(e => e.evidence_type === type)
}

const editVisible = ref(false)
const editForm = reactive({})

const statusDialogVisible = ref(false)
const statusForm = reactive({
  target_status: '',
  operator_name: '',
  operator_role: '',
  remark: '',
  remark_required: false,
  remark_placeholder: '',
  action_type: ''
})

const statusDialogTitle = computed(() => `${statusForm.action_type} - ${statusForm.target_status}`)

const showAddEvidence = ref(false)
const evidenceForm = reactive({ evidence_type: '入库单', evidence_name: '', uploader: '' })

const showAddCorrection = ref(false)
const correctionForm = reactive({ correction_reason: '', correction_content: '', corrector: '', corrector_role: '' })

const showResolveVisible = ref(false)
const activeCorrection = ref(null)
const resolveForm = reactive({ correction_content: '' })

const statusType = (s) => ({ '待分派': 'warning', '已转办': 'info', '已回访': 'success' }[s] || '')
const opTypeColor = (a) => {
  if (a.includes('逾期') || a.includes('退回') || a.includes('异常')) return 'danger'
  if (a.includes('补正')) return 'warning'
  if (a.includes('回访') || a.includes('归档') || a.includes('完成') || a.includes('确认')) return 'success'
  return 'primary'
}

const formatDate = (d) => d ? new Date(d).toLocaleDateString('zh-CN') : '-'
const formatDateTime = (d) => d ? new Date(d).toLocaleString('zh-CN') : '-'

const goBack = () => {
  router.push({ path: '/acceptance', query: { refresh: '1' } })
}

const loadData = async () => {
  acceptance.value = await api.getAcceptance(id)
}

const showStatusDialog = (target, remark = '') => {
  const actionMap = {
    '待分派→已转办': '转办',
    '已转办→已回访': '回访',
    '已转办→待分派': '回退登记员',
    '已回访→已转办': '退回补正'
  }
  statusForm.target_status = target
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.remark = remark
  statusForm.action_type = actionMap[`${acceptance.value.status}→${target}`] || '状态变更'
  statusForm.remark_required = target === acceptance.value.status
  statusForm.remark_placeholder = statusForm.remark_required ? '请填写备注说明（必填）' : '请输入备注说明（可选）'
  statusDialogVisible.value = true
}

const showReturnCorrection = () => {
  statusForm.target_status = acceptance.value.status
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.remark = '退回补正：'
  statusForm.action_type = '退回补正'
  statusForm.remark_required = true
  statusForm.remark_placeholder = '请填写退回补正的原因（必填）'
  statusDialogVisible.value = true
}

const showDoctorConfirm = () => {
  statusForm.target_status = acceptance.value.status
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.remark = '医师确认：该批次药材符合处方使用标准，同意验收'
  statusForm.action_type = '医师确认'
  statusForm.remark_required = true
  statusForm.remark_placeholder = '请填写医师确认意见（必填）'
  statusDialogVisible.value = true
}

const showPharmacyConfirm = () => {
  statusForm.target_status = acceptance.value.status
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.remark = '药房确认：已验收入库'
  statusForm.action_type = '药房确认'
  statusForm.remark_required = true
  statusForm.remark_placeholder = '请填写药房确认意见（必填）'
  statusDialogVisible.value = true
}

const submitStatus = async () => {
  if (statusForm.remark_required && !statusForm.remark) {
    ElMessage.warning('请填写备注说明')
    return
  }
  await api.updateStatus(id, {
    target_status: statusForm.target_status,
    operator_name: statusForm.operator_name,
    operator_role: statusForm.operator_role,
    remark: statusForm.remark,
    action_type: statusForm.action_type
  })
  ElMessage.success(`${statusForm.action_type}成功`)
  statusDialogVisible.value = false
  loadData()
}

const handleArchive = async () => {
  try {
    await ElMessageBox.confirm('确认归档该验收单？归档后将完成流程。', '提示', { type: 'warning' })
    await api.updateStatus(id, {
      target_status: '已回访',
      operator_name: state.user?.full_name,
      operator_role: state.user?.role,
      remark: '全部流程核对无误，正式归档',
      action_type: '归档'
    })
    ElMessage.success('归档完成')
    loadData()
  } catch (e) {}
}

const submitEdit = async () => {
  const data = {}
  Object.keys(editForm).forEach(k => {
    if (editForm[k] !== undefined && editForm[k] !== acceptance.value[k]) data[k] = editForm[k]
  })
  if (Object.keys(data).length === 0) {
    editVisible.value = false
    return
  }
  await api.updateAcceptance(id, data)
  ElMessage.success('保存成功')
  editVisible.value = false
  loadData()
}

const submitEvidence = async () => {
  if (!evidenceForm.evidence_name) {
    ElMessage.warning('请输入文件名称')
    return
  }
  await api.addEvidence(id, evidenceForm)
  ElMessage.success('证据已添加')
  showAddEvidence.value = false
  evidenceForm.evidence_name = ''
  loadData()
}

const deleteEvidence = async (row) => {
  try {
    await ElMessageBox.confirm(`确认删除证据「${row.evidence_name}」？`, '提示', { type: 'warning' })
    await api.deleteEvidence(id, row.id)
    ElMessage.success('已删除')
    loadData()
  } catch (e) {}
}

const submitCorrection = async () => {
  if (!correctionForm.correction_reason) {
    ElMessage.warning('请输入补正原因')
    return
  }
  await api.createCorrection(id, { acceptance_id: Number(id), ...correctionForm })
  ElMessage.success('补正已发起')
  showAddCorrection.value = false
  correctionForm.correction_reason = ''
  correctionForm.correction_content = ''
  loadData()
}

const showResolveCorrection = (corr) => {
  activeCorrection.value = corr
  resolveForm.correction_content = ''
  showResolveVisible.value = true
}

const submitResolveCorrection = async () => {
  if (!resolveForm.correction_content) {
    ElMessage.warning('请填写补正内容')
    return
  }
  await api.resolveCorrection(id, activeCorrection.value.id, {
    correction_content: resolveForm.correction_content,
    resolver: state.user?.full_name,
    resolver_role: state.user?.role
  })
  ElMessage.success('补正已完成')
  showResolveVisible.value = false
  loadData()
}

onMounted(async () => {
  await loadData()
  if (acceptance.value) {
    Object.assign(editForm, {
      herb_name: acceptance.value.herb_name,
      batch_no: acceptance.value.batch_no,
      quantity: acceptance.value.quantity,
      unit: acceptance.value.unit,
      supplier: acceptance.value.supplier,
      incoming_date: acceptance.value.incoming_date ? new Date(acceptance.value.incoming_date) : null,
      expected_date: acceptance.value.expected_date ? new Date(acceptance.value.expected_date) : null
    })
    correctionForm.corrector = state.user?.full_name || ''
    correctionForm.corrector_role = state.user?.role || ''
    evidenceForm.uploader = state.user?.full_name || ''
  }
})
</script>

<style scoped>
.role-banner {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  padding: 12px 20px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.role-banner b {
  color: #fff;
}
.inline-title {
  display: inline;
  margin-left: 12px;
  font-size: 20px;
}
.evidence-tip {
  padding: 8px 12px;
  background: #fdf6ec;
  border-radius: 4px;
  font-size: 13px;
  color: #E6A23C;
  display: flex;
  align-items: center;
  gap: 6px;
}
.mt-10 { margin-top: 10px; }
.correction-item {
  padding: 14px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  margin-bottom: 12px;
}
.correction-item .corrector {
  margin-left: 10px;
  color: #606266;
  font-size: 13px;
}
.correction-item .time {
  margin-left: 10px;
  color: #909399;
  font-size: 12px;
}
.correction-item .reason, .correction-item .content {
  margin-top: 6px;
  font-size: 14px;
  line-height: 1.6;
}
.op-item {
  padding: 4px 0;
}
.op-title { font-size: 14px; }
.op-detail { font-size: 12px; color: #606266; margin-top: 2px; }
.op-status { font-size: 12px; color: #909399; margin-top: 2px; }
.op-remark { font-size: 13px; color: #303133; margin-top: 4px; padding: 6px 10px; background: #f5f7fa; border-radius: 4px; }
.danger { color: #F56C6C; font-weight: 500; }
.warning { color: #E6A23C; font-weight: 500; }
.mb-10 { margin-bottom: 10px; }
.mb-16 { margin-bottom: 16px; }
.mb-20 { margin-bottom: 20px; }
</style>
