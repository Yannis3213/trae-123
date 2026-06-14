<template>
  <div class="page-container">
    <el-page-header @back="() => navigateTo('/')" :content="ticket?.code || '加载中...'" class="mb-20">
      <template #extra>
        <el-button size="small" @click="loadDetail">刷新</el-button>
        <el-button size="small" type="primary" @click="noteDialog = true">添加审计备注</el-button>
      </template>
    </el-page-header>

    <div v-loading="loading" class="card mb-20">
      <el-descriptions :column="3" border size="small" v-if="ticket">
        <el-descriptions-item label="编号">{{ ticket.code }}</el-descriptions-item>
        <el-descriptions-item label="标题">{{ ticket.title }}</el-descriptions-item>
        <el-descriptions-item label="客户">{{ ticket.customer_name }}</el-descriptions-item>
        <el-descriptions-item label="产品线">{{ ticket.product_line }}</el-descriptions-item>
        <el-descriptions-item label="当前处理角色">{{ roleLabel(ticket.current_role) }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="statusType(ticket.status)">{{ statusLabel(ticket.status) }}</el-tag>
          <el-tag v-if="ticket.is_overdue" type="danger" size="small" style="margin-left: 4px;">逾期</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="截止日期">{{ ticket.deadline }}</el-descriptions-item>
        <el-descriptions-item label="版本">v{{ ticket.version }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ ticket.created_at }}</el-descriptions-item>
      </el-descriptions>
      <el-alert v-if="ticket?.exception_reason" type="error" show-icon style="margin-top: 12px;">
        <template #title>异常原因：{{ ticket.exception_reason }}</template>
      </el-alert>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <div class="card mb-20">
          <h3 style="margin-bottom: 14px;">业务区 - 三大模块</h3>

          <div
            v-for="mKey in ['feedback', 'review', 'visit']"
            :key="mKey"
            class="module-card"
            :class="moduleMap[mKey]?.status || 'pending'"
          >
            <div class="flex justify-between items-center mb-10">
              <div>
                <strong>{{ moduleLabels[mKey] }}</strong>
                <el-tag style="margin-left: 8px;" :type="moduleMap[mKey]?.status === 'done' ? 'success' : 'info'" size="small">
                  {{ moduleMap[mKey]?.status === 'done' ? '已完成' : '待补正' }}
                </el-tag>
              </div>
              <el-button
                link
                type="primary"
                size="small"
                @click="openModuleEdit(mKey)"
              >
                {{ canEditModule ? '编辑/补正' : '查看' }}
              </el-button>
            </div>
            <el-descriptions :column="1" size="small" border>
              <el-descriptions-item label="内容">
                {{ moduleMap[mKey]?.content || '<span class="text-gray">（未填写）</span>' }}
              </el-descriptions-item>
              <el-descriptions-item label="证据">
                <template v-if="moduleMap[mKey]?.evidence">
                  <el-link type="primary" :href="moduleMap[mKey].evidence" target="_blank">{{ moduleMap[mKey].evidence }}</el-link>
                </template>
                <span v-else class="text-gray">（未上传证据）</span>
              </el-descriptions-item>
            </el-descriptions>
          </div>
        </div>

        <div class="card mb-20">
          <h3 style="margin-bottom: 14px;">处理操作 <span v-if="previousOpinion" class="text-gray" style="font-size: 13px; font-weight: normal;">（上一处理人意见：{{ previousOpinion }}）</span></h3>
          <el-form :model="actionForm" label-width="100px">
            <el-form-item label="操作类型">
              <el-select v-model="actionForm.action" style="width: 100%;">
                <el-option label="提交流转到下一角色" value="submit" />
                <el-option label="通过到下一角色" value="pass" />
                <el-option v-if="authStore.role === 'leader'" label="核验完成" value="complete" />
                <el-option label="退回补正（核验失败）" value="reject" />
                <el-option label="退回至CSM补正" value="return" />
              </el-select>
            </el-form-item>
            <el-form-item label="当前版本">
              <el-input v-model="actionForm.version" :disabled="true" style="width: 160px;" />
              <span class="text-gray" style="margin-left: 8px;">用于校验版本冲突（故意填错可触发旧版本拦截）</span>
            </el-form-item>
            <el-form-item label="处理意见">
              <el-input v-model="actionForm.opinion" type="textarea" :rows="3" />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="actionLoading" @click="doAction">提交处理结果</el-button>
              <el-alert v-if="ticket?.current_role !== authStore.role" type="warning" style="margin-left: 12px;" :closable="false" show-icon>
                当前应由 {{ roleLabel(ticket?.current_role) }} 处理，您若提交将触发越权拦截。
              </el-alert>
            </el-form-item>
          </el-form>
        </div>
      </el-col>

      <el-col :span="8">
        <div class="card mb-20">
          <h3 style="margin-bottom: 14px;">处理记录</h3>
          <el-timeline>
            <el-timeline-item
              v-for="rec in records"
              :key="rec.id"
              :type="rec.is_exception ? 'danger' : 'primary'"
              :timestamp="rec.created_at"
              placement="top"
            >
              <div style="font-weight: 600;">
                {{ rec.handler_name }}（{{ roleLabel(rec.handler_role) }}）- {{ rec.action }}
                <el-tag v-if="rec.is_exception" type="danger" size="small" style="margin-left: 6px;">异常</el-tag>
              </div>
              <div style="color: #606266; font-size: 13px;">
                {{ statusLabel(rec.from_status) }} → {{ statusLabel(rec.to_status) }} | v{{ rec.version }}
              </div>
              <div v-if="rec.opinion" style="font-size: 13px; margin-top: 4px;">意见：{{ rec.opinion }}</div>
              <div v-if="rec.exception_reason" style="color: #f56c6c; font-size: 13px; margin-top: 4px;">异常：{{ rec.exception_reason }}</div>
            </el-timeline-item>
            <div v-if="records.length === 0" class="text-gray">暂无处理记录</div>
          </el-timeline>
        </div>

        <div class="card mb-20">
          <h3 style="margin-bottom: 14px;">审计备注</h3>
          <div v-for="n in notes" :key="n.id" class="mb-10" style="padding: 8px; background: #fafafa; border-radius: 4px;">
            <div style="font-size: 12px;" class="text-gray">{{ n.author_name }} · {{ n.created_at }}</div>
            <div style="font-size: 13px; margin-top: 4px;">{{ n.content }}</div>
          </div>
          <div v-if="notes.length === 0" class="text-gray">暂无备注</div>
        </div>

        <div class="card mb-20">
          <div class="flex justify-between items-center mb-10">
            <h3 style="margin: 0;">附件</h3>
            <el-upload
              :show-file-list="false"
              :action="uploadAction"
              :headers="uploadHeaders"
              :on-success="onUploadSuccess"
              :on-error="onUploadError"
              :disabled="!ticket"
              multiple
            >
              <el-button size="small" type="primary" :disabled="!canEditModule">上传附件</el-button>
            </el-upload>
          </div>
          <div v-if="!canEditModule" class="text-gray mb-10" style="font-size: 12px;">非当前处理角色仅可查看附件</div>
          <el-table :data="attachments" size="small" border>
            <el-table-column label="文件名" prop="file_name" show-overflow-tooltip />
            <el-table-column label="大小" width="80">
              <template #default="{ row }">{{ formatSize(row.file_size) }}</template>
            </el-table-column>
            <el-table-column label="上传时间" prop="uploaded_at" width="160" />
            <el-table-column label="操作" width="80">
              <template #default="{ row }">
                <el-button link type="primary" size="small" @click="downloadAttachment(row.id)">下载</el-button>
              </template>
            </el-table-column>
          </el-table>
          <div v-if="attachments.length === 0" class="text-gray mt-10">暂无附件</div>
        </div>
      </el-col>
    </el-row>

    <el-dialog v-model="moduleDialog" :title="`${moduleLabels[editingModule]} - 补正`" width="520px">
      <el-form :model="moduleForm" label-width="80px">
        <el-form-item label="完成状态">
          <el-select v-model="moduleForm.status" style="width: 100%;">
            <el-option label="待补正" value="pending" />
            <el-option label="已完成" value="done" />
          </el-select>
        </el-form-item>
        <el-form-item label="内容">
          <el-input v-model="moduleForm.content" type="textarea" :rows="4" placeholder="填写本模块内容" />
        </el-form-item>
        <el-form-item label="证据链接">
          <el-input v-model="moduleForm.evidence" placeholder="如：https://..." />
          <div class="text-gray" style="font-size: 12px; margin-top: 4px;">提示：核验完成前三个模块都必须有证据链接</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="moduleDialog = false">取消</el-button>
        <el-button type="primary" @click="saveModule">保存补正</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="noteDialog" title="添加审计备注" width="440px">
      <el-input v-model="noteContent" type="textarea" :rows="4" placeholder="记录本次沟通或处理要点..." />
      <template #footer>
        <el-button @click="noteDialog = false">取消</el-button>
        <el-button type="primary" @click="addNote">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, computed, onMounted, watch } from 'vue'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ middleware: 'auth' })

const { $api } = useNuxtApp()
const route = useRoute()
const authStore = useAuthStore()

const id = computed(() => route.params.id as string)

const loading = ref(false)
const ticket = ref<any>(null)
const modules = ref<any[]>([])
const records = ref<any[]>([])
const notes = ref<any[]>([])
const attachments = ref<any[]>([])
const previousOpinion = ref('')

const moduleLabels: Record<string, string> = { feedback: '需求反馈', review: '产品评审', visit: '发布回访' }
const moduleMap = computed(() => Object.fromEntries((modules.value || []).map(m => [m.module_key, m])))
const canEditModule = computed(() => ticket.value && ticket.value.current_role === authStore.role)

const statusLabel = (s: string) => ({ pending_verify: '待核验', verify_failed: '核验失败', verify_done: '核验完成' }[s] || s)
const statusType = (s: string) => ({ pending_verify: 'warning', verify_failed: 'danger', verify_done: 'success' }[s] || 'info') as any
const roleLabel = (r: string) => ({ csm: '客户成功经理', consultant: '交付顾问', leader: '客户成功负责人' }[r] || '-')

const moduleDialog = ref(false)
const editingModule = ref('')
const moduleForm = reactive({ module_key: '', content: '', evidence: '', status: 'pending' })

const actionForm = reactive({ action: 'submit', version: 1, opinion: '' })
const actionLoading = ref(false)

const noteDialog = ref(false)
const noteContent = ref('')

const loadDetail = async () => {
  loading.value = true
  try {
    const { data } = await $api.get(`/tickets/${id.value}`)
    ticket.value = data.data.ticket
    modules.value = data.data.modules
    records.value = data.data.records
    notes.value = data.data.notes
    attachments.value = data.data.attachments
    previousOpinion.value = data.data.previousOpinion || ''
    actionForm.version = ticket.value.version
  } finally {
    loading.value = false
  }
}

const openModuleEdit = (key: string) => {
  editingModule.value = key
  const m = moduleMap.value[key] || { module_key: key, content: '', evidence: '', status: 'pending' }
  moduleForm.module_key = m.module_key
  moduleForm.content = m.content || ''
  moduleForm.evidence = m.evidence || ''
  moduleForm.status = m.status || 'pending'
  moduleDialog.value = true
}

const saveModule = async () => {
  try {
    await $api.put(`/tickets/${id.value}/modules`, {
      modules: [{ ...moduleForm }]
    })
    ElMessage.success('模块已更新')
    moduleDialog.value = false
    loadDetail()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '保存失败')
  }
}

const doAction = async () => {
  actionLoading.value = true
  try {
    await $api.post(`/tickets/${id.value}/action`, { ...actionForm })
    ElMessage.success('操作成功')
    loadDetail()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '操作失败')
    loadDetail()
  } finally {
    actionLoading.value = false
  }
}

const addNote = async () => {
  if (!noteContent.value.trim()) {
    ElMessage.warning('请输入备注内容')
    return
  }
  try {
    await $api.post(`/tickets/${id.value}/notes`, { content: noteContent.value })
    ElMessage.success('备注已添加')
    noteDialog.value = false
    noteContent.value = ''
    loadDetail()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || '保存失败')
  }
}

const config = useRuntimeConfig()
const uploadAction = computed(() => `${config.public.apiBase}/tickets/${ticket.value?.id || ''}/attachments`)
const uploadHeaders = computed(() => ({
  Authorization: `Bearer ${localStorage.getItem('token') || ''}`
}))

const formatSize = (bytes: number) => {
  if (!bytes) return '0B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let n = bytes
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++ }
  return n.toFixed(n < 10 && i > 0 ? 1 : 0) + units[i]
}

const downloadAttachment = (attId: string) => {
  const token = localStorage.getItem('token') || ''
  window.open(`${config.public.apiBase}/attachments/${attId}/download?token=${token}`, '_blank')
}

const onUploadSuccess = (resp: any) => {
  if (resp?.code === 0) {
    const names = (resp.data?.saved || []).map((f: any) => f.file_name).join('、')
    ElMessage.success(`成功上传 ${resp.data.saved.length} 个文件${names ? ': ' + names : ''}`)
    loadDetail()
  } else {
    ElMessage.error(resp?.message || '上传失败')
  }
}

const onUploadError = (err: any) => {
  ElMessage.error(err?.message || '上传失败')
}

onMounted(loadDetail)
watch(id, loadDetail)
</script>
