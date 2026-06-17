<template>
  <div v-if="acceptance">
    <div class="flex-between mb-20">
      <div>
        <el-button :icon="ArrowLeft" @click="goBack">返回列表</el-button>
        <h2 class="inline-title">
          验收单 {{ acceptance.order_no }}
          <el-tag :type="statusType(acceptance.status)" effect="light" style="margin-left: 10px">{{ acceptance.status }}</el-tag>
          <el-tag size="small" style="margin-left: 8px">{{ acceptance.current_role }}</el-tag>
          <el-tag v-if="acceptance.is_overdue" type="danger" size="small" style="margin-left: 8px">逾期</el-tag>
          <el-tag v-else-if="acceptance.is_expiring" type="warning" size="small" style="margin-left: 8px">临期</el-tag>
          <el-tag v-if="!acceptance.evidence_complete" type="info" size="small" style="margin-left: 8px">缺证据</el-tag>
          <el-tag v-if="acceptance.correction_count > 0" type="warning" size="small" style="margin-left: 8px">补正{{ acceptance.correction_count }}次</el-tag>
        </h2>
      </div>
      <div>
        <template v-if="acceptance.status === '待分派'">
          <el-button type="warning" :icon="Switch" @click="showStatusDialog('已转办')">转办</el-button>
        </template>
        <template v-else-if="acceptance.status === '已转办'">
          <el-button type="success" :icon="CircleCheck" @click="showStatusDialog('已回访')">回访</el-button>
          <el-button type="danger" :icon="RefreshLeft" @click="showStatusDialog('待分派')">退回登记员</el-button>
          <el-button type="warning" :icon="EditPen" @click="showStatusDialog('已转办', '退回补正：缺少必要材料')">退回补正</el-button>
        </template>
        <template v-else-if="acceptance.status === '已回访'">
          <el-button type="primary" :icon="Folder" @click="handleArchive">归档</el-button>
          <el-button type="warning" :icon="RefreshLeft" @click="showStatusDialog('已转办')">退回补正</el-button>
        </template>
      </div>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <el-card class="card-shadow mb-20" :body-style="{ padding: '20px' }">
          <template #header>
            <div class="flex-between">
              <span><el-icon><InfoFilled /></el-icon> 基本信息</span>
              <el-button type="primary" link @click="editVisible = true">编辑</el-button>
            </div>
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
              <el-button type="primary" size="small" :icon="Plus" @click="showAddEvidence = true">添加证据</el-button>
            </div>
          </template>
          <el-empty v-if="acceptance.evidence.length === 0" description="暂无证据材料" />
          <el-table v-else :data="acceptance.evidence" size="small">
            <el-table-column prop="evidence_type" label="类型" width="140" />
            <el-table-column prop="evidence_name" label="文件名称" />
            <el-table-column prop="uploader" label="上传人" width="120" />
            <el-table-column label="上传时间" width="180">
              <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="80">
              <template #default="{ row }">
                <el-button type="danger" size="small" link @click="deleteEvidence(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>

        <el-card class="card-shadow mb-20" :body-style="{ padding: '20px' }">
          <template #header>
            <div class="flex-between">
              <span><el-icon><EditPen /></el-icon> 补正记录</span>
              <el-button type="primary" size="small" :icon="Plus" @click="showAddCorrection = true">发起补正</el-button>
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
                <el-button v-if="!corr.is_resolved" type="primary" size="small" link @click="showResolveCorrection(corr)">完成补正</el-button>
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
        <el-form-item label="证据完整">
          <el-switch v-model="editForm.evidence_complete" />
        </el-form-item>
        <el-form-item label="异常原因">
          <el-input v-model="editForm.abnormal_reason" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEdit">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="statusDialogVisible" :title="`状态变更：${statusForm.target_status}`" width="480px">
      <el-form label-width="90px">
        <el-form-item label="目标状态">
          <el-tag :type="statusType(statusForm.target_status)">{{ statusForm.target_status }}</el-tag>
        </el-form-item>
        <el-form-item label="操作人"><el-input v-model="statusForm.operator_name" disabled /></el-form-item>
        <el-form-item label="角色"><el-input v-model="statusForm.operator_role" disabled /></el-form-item>
        <el-form-item label="备注">
          <el-input v-model="statusForm.remark" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="statusDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitStatus">确认</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showAddEvidence" title="添加证据材料" width="440px">
      <el-form :model="evidenceForm" label-width="90px">
        <el-form-item label="证据类型">
          <el-select v-model="evidenceForm.evidence_type" style="width: 100%">
            <el-option label="入库单" value="入库单" />
            <el-option label="质检报告" value="质检报告" />
            <el-option label="资质证明" value="资质证明" />
            <el-option label="照片" value="照片" />
            <el-option label="其他" value="其他" />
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
        <el-form-item label="发起补正内容">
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
      </el-form>
      <template #footer>
        <el-button @click="showResolveVisible = false">取消</el-button>
        <el-button type="primary" @click="submitResolveCorrection">提交</el-button>
      </template>
    </el-dialog>
  </div>

  <el-empty v-else description="加载中..." />
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowLeft, Switch, CircleCheck, RefreshLeft, EditPen, Folder, Plus, Clock, InfoFilled, Tickets
} from '@element-plus/icons-vue'
import { api } from '@/api'
import { useStore } from '@/store'

const route = useRoute()
const router = useRouter()
const { state } = useStore()

const id = route.params.id
const acceptance = ref(null)

const editVisible = ref(false)
const editForm = reactive({})

const statusDialogVisible = ref(false)
const statusForm = reactive({ target_status: '', operator_name: '', operator_role: '', remark: '' })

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
  if (a.includes('回访') || a.includes('归档') || a.includes('完成')) return 'success'
  return 'primary'
}

const formatDate = (d) => d ? new Date(d).toLocaleDateString('zh-CN') : '-'
const formatDateTime = (d) => d ? new Date(d).toLocaleString('zh-CN') : '-'

const goBack = () => router.push('/acceptance')

const loadData = async () => {
  acceptance.value = await api.getAcceptance(id)
}

const showStatusDialog = (target, remark = '') => {
  statusForm.target_status = target
  statusForm.operator_name = state.user?.full_name || ''
  statusForm.operator_role = state.user?.role || ''
  statusForm.remark = remark
  statusDialogVisible.value = true
}

const submitStatus = async () => {
  await api.updateStatus(id, statusForm)
  ElMessage.success('状态已更新')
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
      remark: '中医馆复核归档完成'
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
      expected_date: acceptance.value.expected_date ? new Date(acceptance.value.expected_date) : null,
      evidence_complete: acceptance.value.evidence_complete,
      abnormal_reason: acceptance.value.abnormal_reason
    })
    correctionForm.corrector = state.user?.full_name || ''
    correctionForm.corrector_role = state.user?.role || ''
    evidenceForm.uploader = state.user?.full_name || ''
  }
})
</script>

<style scoped>
.inline-title {
  display: inline;
  margin-left: 12px;
  font-size: 20px;
}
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
</style>
