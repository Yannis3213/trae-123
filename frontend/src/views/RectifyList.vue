<template>
  <div class="page-container">
    <div class="page-header">
      <div>
        <h2 class="page-title">补正工作台</h2>
        <p style="margin-top: 6px; color: #909399; font-size: 13px">处理退回补正、证据缺失、导入失败等需要修正的付款申请单</p>
      </div>
    </div>

    <el-row :gutter="16" style="margin-bottom: 16px">
      <el-col :span="8">
        <div class="stat-card" style="border-top: 3px solid #e6a23c">
          <div class="stat-label">待补正</div>
          <div class="stat-value" style="color: #e6a23c">{{ rectifyList.length }}</div>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="stat-card" style="border-top: 3px solid #409eff">
          <div class="stat-label">缺证据</div>
          <div class="stat-value" style="color: #409eff">{{ evidenceCount }}</div>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="stat-card" style="border-top: 3px solid #f56c6c">
          <div class="stat-label">导入失败/异常</div>
          <div class="stat-value" style="color: #f56c6c">{{ failedCount }}</div>
        </div>
      </el-col>
    </el-row>

    <div class="card-section" v-if="currentRectify">
      <div class="section-title" style="display: flex; justify-content: space-between; align-items: center">
        <span>正在补正：{{ currentRectify.application_no }}</span>
        <el-button link type="primary" size="small" @click="currentRectify = null">收起补正面板</el-button>
      </div>

      <div class="rectify-box">
        <div v-if="currentRectify.need_rectify">
          <strong style="color: #e6a23c">退回原因：</strong>{{ currentRectify.rectify_reason }}
        </div>
        <div v-if="currentRectify.evidence_missing" style="margin-top: 8px">
          <strong style="color: #409eff">缺失证据：</strong>{{ currentRectify.evidence_missing_desc }}
        </div>
        <div v-if="currentRectify.failed_reason" style="margin-top: 8px">
          <strong style="color: #f56c6c">失败原因：</strong>{{ currentRectify.failed_reason }}
        </div>
      </div>

      <div class="info-grid" style="margin-bottom: 20px">
        <div class="info-item">
          <span class="info-label">申请人</span>
          <span class="info-value">{{ currentRectify.applicant_name }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">付款金额</span>
          <span class="info-value" style="color: #f56c6c">¥{{ Number(currentRectify.payment_amount).toLocaleString() }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">当前状态</span>
          <span class="info-value">
            <el-tag size="small" :type="statusType(currentRectify.status)">{{ statusLabel(currentRectify.status) }}</el-tag>
          </span>
        </div>
      </div>

      <el-form :model="rectifyForm" label-width="120px">
        <el-form-item label="补正类型标记">
          <el-checkbox-group v-model="rectifyForm.fixed_items">
            <el-checkbox value="rectify" v-if="currentRectify.need_rectify">已处理退回补正项</el-checkbox>
            <el-checkbox value="evidence" v-if="currentRectify.evidence_missing">已补齐缺失证据</el-checkbox>
            <el-checkbox value="failed" v-if="currentRectify.failed_reason">已修正导入失败字段</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="补正内容说明" required>
          <el-input v-model="rectifyForm.rectify_content" type="textarea" :rows="5" placeholder="请详细说明补正的内容，包括修改的字段、补充的证据、修正的原因等" />
        </el-form-item>
        <el-form-item label="补正备注">
          <el-input v-model="rectifyForm.remark" type="textarea" :rows="2" placeholder="其他备注说明（选填）" />
        </el-form-item>
        <el-form-item label="附件上传">
          <el-upload
            action="#"
            :auto-upload="false"
            multiple
            drag
            :on-change="handleFileChange"
          >
            <el-icon :size="24"><UploadFilled /></el-icon>
            <div style="margin-top: 8px">将补正后的证据文件拖入此处，或<em>点击选择</em></div>
            <template #tip>
              <div style="color: #909399; font-size: 12px; margin-top: 4px">支持 PDF、图片、Excel 等格式，用于证据补齐</div>
            </template>
          </el-upload>
          <div v-if="uploadedFiles.length" style="margin-top: 10px">
            <div v-for="f in uploadedFiles" :key="f.name" style="font-size: 13px; color: #67c23a; padding: 4px 0">
              <el-icon><Check /></el-icon> {{ f.name }} ({{ formatSize(f.size) }})
            </div>
          </div>
        </el-form-item>
      </el-form>

      <div class="action-buttons">
        <el-button @click="currentRectify = null">取消</el-button>
        <el-button type="warning" :loading="submitting" @click="submitRectify">提交补正，进入复核</el-button>
      </div>
    </div>

    <div class="card-section">
      <div class="section-title">待补正申请单列表</div>
      <el-table :data="rectifyList" v-loading="loading" stripe>
        <el-table-column prop="application_no" label="申请单号" width="170" fixed>
          <template #default="{ row }">
            <el-link type="primary" @click="openRectify(row)">{{ row.application_no }}</el-link>
          </template>
        </el-table-column>
        <el-table-column prop="applicant_name" label="申请人" width="100" />
        <el-table-column prop="payment_amount" label="金额" width="130">
          <template #default="{ row }">¥{{ Number(row.payment_amount).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column prop="payment_reason" label="事由" show-overflow-tooltip />
        <el-table-column label="问题类型" width="160">
          <template #default="{ row }">
            <div style="display: flex; flex-direction: column; gap: 4px">
              <el-tag v-if="row.need_rectify" size="small" type="warning">退回补正</el-tag>
              <el-tag v-if="row.evidence_missing" size="small" type="primary">缺证据</el-tag>
              <el-tag v-if="row.failed_reason" size="small" type="danger">导入失败</el-tag>
              <el-tag v-if="row.is_overdue" size="small" type="danger" effect="dark">逾期</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="处理要求" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            <div style="font-size: 12px; color: #606266; line-height: 1.5">
              <div v-if="row.rectify_reason"><strong>退回：</strong>{{ row.rectify_reason }}</div>
              <div v-if="row.evidence_missing_desc"><strong>缺证：</strong>{{ row.evidence_missing_desc }}</div>
              <div v-if="row.failed_reason"><strong>失败：</strong>{{ row.failed_reason }}</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="当前阶段" width="100">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ stageLabel(row.current_stage) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="160">
          <template #default="{ row }">{{ formatDate(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="warning" @click="openRectify(row)">补正</el-button>
            <el-button size="small" type="primary" link @click="$router.push(`/payments/${row.id}`)">详情</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { UploadFilled, Check } from '@element-plus/icons-vue'
import { getPayments, submitRectify as submitRectifyApi } from '@/api'
import { PaymentStatusLabel, PaymentStatusType, ProcessStageLabel } from '@/types'

const route = useRoute()
const loading = ref(false)
const allList = ref([])
const currentRectify = ref(null)
const submitting = ref(false)
const uploadedFiles = ref([])

const rectifyForm = reactive({
  fixed_items: [],
  rectify_content: '',
  remark: ''
})

const rectifyList = computed(() =>
  allList.value.filter(r => r.need_rectify || r.evidence_missing || r.failed_reason)
)
const evidenceCount = computed(() => allList.value.filter(r => r.evidence_missing).length)
const failedCount = computed(() => allList.value.filter(r => r.failed_reason).length)

const statusLabel = (s) => PaymentStatusLabel[s] || s
const statusType = (s) => PaymentStatusType[s] || 'info'
const stageLabel = (s) => ProcessStageLabel[s] || s
const formatDate = (d) => d ? String(d).replace('T', ' ').substring(0, 16) : '-'
const formatSize = (s) => {
  if (!s) return '-'
  if (s < 1024) return s + ' B'
  if (s < 1024 * 1024) return (s / 1024).toFixed(1) + ' KB'
  return (s / 1024 / 1024).toFixed(1) + ' MB'
}

const loadList = async () => {
  loading.value = true
  try {
    const res = await getPayments({ size: 100 })
    allList.value = res.list || []
    if (route.query.id) {
      const found = allList.value.find(r => r.id === Number(route.query.id))
      if (found) openRectify(found)
    }
  } finally { loading.value = false }
}

const openRectify = (row) => {
  currentRectify.value = row
  rectifyForm.fixed_items = []
  if (row.need_rectify) rectifyForm.fixed_items.push('rectify')
  if (row.evidence_missing) rectifyForm.fixed_items.push('evidence')
  if (row.failed_reason) rectifyForm.fixed_items.push('failed')
  rectifyForm.rectify_content = ''
  rectifyForm.remark = ''
  uploadedFiles.value = []
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const handleFileChange = (file) => {
  uploadedFiles.value.push(file.raw || file)
}

const submitRectify = async () => {
  if (rectifyForm.fixed_items.length === 0 && uploadedFiles.value.length === 0) {
    return ElMessage.warning('请至少勾选一项补正类型或上传补正附件')
  }
  if (!rectifyForm.rectify_content.trim() && uploadedFiles.value.length === 0) {
    return ElMessage.warning('请填写补正内容说明或上传附件')
  }
  submitting.value = true
  try {
    const attachments = uploadedFiles.value.map(f => ({
      file_name: f.name,
      file_type: f.type || (f.name.includes('.pdf') ? 'pdf' : f.name.match(/\.(jpg|png|jpeg)/i) ? 'image' : 'file'),
      file_size: f.size || 0,
      file_url: `/files/rectify/${Date.now()}/${encodeURIComponent(f.name)}`,
      is_evidence: true
    }))
    const res = await submitRectifyApi(currentRectify.value.id, { ...rectifyForm, attachments })
    const cleared = res.cleared_markers?.length ? `已清理：${res.cleared_markers.join('、')}` : ''
    const att = res.attached_count ? `已上传附件 ${res.attached_count} 份` : ''
    ElMessage.success(['补正提交成功', cleared, att].filter(Boolean).join('，'))
    currentRectify.value = null
    loadList()
  } finally { submitting.value = false }
}

onMounted(loadList)
</script>
