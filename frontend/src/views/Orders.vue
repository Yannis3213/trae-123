<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">📋 住院护理单列表</div>
        <div class="page-subtitle">共 {{ total }} 条 · {{ userStore.roleText }} 视角 ·
          <span v-if="selectedIds.length" style="color:#3182ce; font-weight:500;">已选 {{ selectedIds.length }} 条</span>
        </div>
      </div>
      <div class="flex gap-2">
        <button v-if="canBatch" class="btn btn-warning" :disabled="!selectedIds.length" @click="showBatchModal = true">
          📦 批量处理 {{ selectedIds.length ? `(${selectedIds.length})` : '' }}
        </button>
        <button v-if="canCreate" class="btn btn-primary" @click="showCreateModal = true">＋ 新建登记</button>
        <button v-if="canCreate" class="btn btn-default" @click="$router.push('/import')">📥 批量导入</button>
      </div>
    </div>

    <div class="filter-bar">
      <div class="filter-row">
        <div>
          <div class="form-label text-sm">关键词</div>
          <input v-model="filter.keyword" class="form-input" placeholder="单号/宠物/主人/电话" />
        </div>
        <div>
          <div class="form-label text-sm">状态</div>
          <select v-model="filter.status" class="form-select">
            <option value="">全部</option>
            <option value="PENDING">⏳ 待接单</option>
            <option value="ACCEPTED">👨‍⚕️ 已接单</option>
            <option value="VERIFIED">✅ 验收通过</option>
            <option value="ARCHIVED">📁 已归档</option>
          </select>
        </div>
        <div>
          <div class="form-label text-sm">宠物类型</div>
          <select v-model="filter.petType" class="form-select">
            <option value="">全部</option>
            <option>犬</option><option>猫</option><option>兔</option>
          </select>
        </div>
        <div>
          <div class="form-label text-sm">病区</div>
          <select v-model="filter.ward" class="form-select">
            <option value="">全部</option>
            <option>A区</option><option>B区</option><option>C区</option><option>ICU</option>
          </select>
        </div>
      </div>
      <div class="filter-row">
        <div>
          <div class="form-label text-sm">护理级别</div>
          <select v-model="filter.nursingLevel" class="form-select">
            <option value="">全部</option>
            <option>特级护理</option><option>一级护理</option><option>二级护理</option>
          </select>
        </div>
        <div>
          <div class="form-label text-sm">异常标签</div>
          <select v-model="filter.isOverdue" class="form-select">
            <option value="">全部</option>
            <option value="1">仅超时逾期</option>
          </select>
        </div>
        <div>
          <div class="form-label text-sm">材料状态</div>
          <select v-model="filter.isMaterialMissing" class="form-select">
            <option value="">全部</option>
            <option value="1">仅缺材料</option>
          </select>
        </div>
        <div class="flex gap-2 items-end">
          <button class="btn btn-primary" @click="loadList(1)">🔍 筛选</button>
          <button class="btn btn-default" @click="resetFilter">重置</button>
        </div>
      </div>
    </div>

    <div class="card" style="padding:0;">
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th style="width:40px;">
                <input type="checkbox" class="checkbox" :checked="allSelected" @change="toggleAll" />
              </th>
              <th>单号 / 宠物</th>
              <th>主人 / 电话</th>
              <th>入院诊断</th>
              <th>入院时间</th>
              <th>病区</th>
              <th>状态</th>
              <th>经办人</th>
              <th>标签</th>
              <th style="width:140px;">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="o in list" :key="o.id">
              <td>
                <input type="checkbox" class="checkbox" :checked="selectedIds.includes(o.id)"
                  :disabled="!canSelect(o)" @change="toggleOne(o.id)" />
              </td>
              <td>
                <div class="font-medium text-primary" @click="goDetail(o.id)" style="cursor:pointer;">
                  {{ o.order_no }}
                </div>
                <div class="text-xs text-gray mt-1">{{ o.pet_name }} · {{ o.pet_breed || o.pet_type }}</div>
              </td>
              <td>
                <div>{{ o.owner_name }}</div>
                <div class="text-xs text-gray mt-1">{{ o.owner_phone }}</div>
              </td>
              <td>
                <div style="max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" :title="o.primary_diagnosis">
                  {{ o.primary_diagnosis }}
                </div>
              </td>
              <td class="text-sm">{{ o.admit_date?.slice(0, 16) }}</td>
              <td class="text-sm">
                {{ o.ward }} <span v-if="o.cage_no" class="text-gray">/ {{ o.cage_no }}</span>
              </td>
              <td>
                <span :class="['tag', 'tag-' + o.status.toLowerCase()]">{{ o.statusText }}</span>
                <div v-if="o.current_handler && o.status !== 'ARCHIVED'" class="text-xs text-gray mt-1">
                  处理人: {{ o.handler_name || o.current_handler }}
                </div>
              </td>
              <td class="text-sm">
                {{ o.creator_name }}
                <div v-if="o.import_batch_id" class="mt-1">
                  <span class="tag tag-batch" style="font-size:10px;">{{ o.import_source?.slice(0,4) }}</span>
                </div>
              </td>
              <td>
                <div class="flex gap-1" style="flex-wrap:wrap;">
                  <span v-if="o.is_overdue" class="tag tag-overdue">超时</span>
                  <span v-if="o.is_material_missing" class="tag tag-missing">缺材料</span>
                  <span v-if="o.version > 1" class="tag" style="background:#e9d5ff;color:#5b21b6;">v{{ o.version }}</span>
                  <span v-if="o.attach_count" class="tag" style="background:#e0e7ff;color:#3730a3;">📎{{ o.attach_count }}</span>
                </div>
              </td>
              <td>
                <button class="btn btn-default" style="padding:4px 10px; font-size:12px;" @click="goDetail(o.id)">
                  详情
                </button>
                <button v-if="canEdit(o)" class="btn btn-primary" style="padding:4px 10px; font-size:12px; margin-left:4px;"
                  @click="editOrder(o)">
                  编辑
                </button>
              </td>
            </tr>
            <tr v-if="!list.length">
              <td colspan="10"><div class="empty-state"><div class="empty-icon">📭</div>暂无数据</div></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pagination" style="padding:16px 20px;">
        <div class="page-info">共 {{ total }} 条 · 第 {{ page }} / {{ totalPage }} 页</div>
        <div class="page-buttons">
          <button class="page-btn" :disabled="page === 1" @click="loadList(page - 1)">上一页</button>
          <button v-for="p in pageList" :key="p" :class="['page-btn', { 'page-btn-active': p === page }]"
            @click="typeof p === 'number' && loadList(p)">
            {{ p }}
          </button>
          <button class="page-btn" :disabled="page >= totalPage" @click="loadList(page + 1)">下一页</button>
        </div>
      </div>
    </div>

    <CreateOrderModal v-if="showCreateModal" :order="editTarget" @close="showCreateModal=false" @saved="onSaved" />

    <div v-if="showBatchModal" class="modal-overlay" @click.self="showBatchModal = false">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">📦 批量处理（{{ selectedIds.length }} 条）</div>
          <button class="modal-close" @click="showBatchModal = false">×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">操作类型</label>
            <select v-model="batchForm.action" class="form-select">
              <option v-for="a in availableBatchActions" :key="a.value" :value="a.value">{{ a.label }}</option>
            </select>
            <div class="text-xs text-gray mt-1">{{ batchHint }}</div>
          </div>
          <div v-if="batchForm.action === 'reject'" class="form-group">
            <label class="form-label">退回原因（必填）</label>
            <textarea v-model="batchForm.remark" class="form-textarea" rows="3" placeholder="请描述退回补正的具体原因"></textarea>
          </div>
          <div v-else class="form-group">
            <label class="form-label">备注（可选）</label>
            <textarea v-model="batchForm.remark" class="form-textarea" rows="2" placeholder="操作说明或备注"></textarea>
          </div>
          <div v-if="batchResult" class="mt-3">
            <div class="list-section-title">📊 批量执行结果（共 {{ batchResult.auditLogs?.length || 0 }} 条）</div>
            <div v-if="batchResult.retryHint" class="text-xs" style="padding:8px 12px;background:#fff7ed;border-radius:4px;margin-bottom:8px;color:#c2410c;">
              💡 {{ batchResult.retryHint }}
            </div>
            <div v-if="batchResult.failedIds?.length" class="text-xs" style="padding:8px 12px;background:#fef2f2;border-radius:4px;margin-bottom:8px;color:#b91c1c;">
              ⚠️ 失败 {{ batchResult.failedIds.length }} 条，可勾选后点击"重试失败项"重新执行
            </div>
            <div v-for="log in batchResult.auditLogs" :key="log.id" class="batch-result-item"
              :class="log.result === 'SUCCESS' ? 'batch-success' : 'batch-fail'">
              <div class="flex justify-between items-start">
                <div>
                  <span class="font-medium">📄 {{ log.orderNo || log.order_id }}</span>
                  <span v-if="log.batchNo" class="text-xs text-gray" style="margin-left:6px;">📦 {{ log.batchNo }}</span>
                  <span v-if="log.result === 'SUCCESS'" class="tag" style="background:#d1fae5;color:#065f46;font-size:10px;margin-left:6px;">成功</span>
                  <span v-else class="tag tag-overdue" style="font-size:10px;margin-left:6px;">失败</span>
                </div>
                <div>
                  <input v-if="log.canRetry" type="checkbox" class="checkbox"
                    :checked="retryIds.includes(log.orderId)"
                    @change="toggleRetry(log.orderId)" />
                </div>
              </div>
              <div v-if="log.reason" class="text-xs mt-1" :style="log.result === 'SUCCESS' ? 'color:#065f46;' : 'color:#b91c1c;'">
                {{ log.reason }}
              </div>
              <div v-if="log.fail_reason && log.fail_reason !== log.reason" class="text-xs mt-1" style="color:#b91c1c;">
                失败原因: {{ log.fail_reason }}
              </div>
              <div v-if="log.details" class="text-xs text-gray mt-1">
                {{ log.details }}
              </div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button v-if="!batchResult" class="btn btn-default" @click="showBatchModal = false">取消</button>
          <button v-if="!batchResult" class="btn btn-primary" :disabled="batchSubmitting" @click="doBatch">
            {{ batchSubmitting ? '执行中...' : '确认执行' }}
          </button>
          <template v-if="batchResult">
            <button v-if="retryIds.length" class="btn btn-warning" :disabled="batchSubmitting" @click="retryFailed">
              {{ batchSubmitting ? '重试中...' : `重试选中项 (${retryIds.length})` }}
            </button>
            <button class="btn btn-primary" @click="closeBatch">关闭</button>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, inject, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useUserStore } from '../stores/user'
import request from '../utils/request'
import CreateOrderModal from '../components/CreateOrderModal.vue'

const userStore = useUserStore()
const router = useRouter()
const route = useRoute()
const toast = inject('toast')

const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const filter = reactive({
  keyword: '', status: '', petType: '', ward: '', nursingLevel: '',
  isOverdue: '', isMaterialMissing: ''
})

const selectedIds = ref([])
const showCreateModal = ref(false)
const editTarget = ref(null)
const showBatchModal = ref(false)
const batchForm = reactive({ action: '', remark: '' })
const batchSubmitting = ref(false)
const batchResult = ref(null)
const retryIds = ref([])

const canCreate = computed(() => userStore.role === 'REGISTER')
const canBatch = computed(() => ['REGISTER', 'VET', 'SUPERVISOR', 'DIRECTOR'].includes(userStore.role))

const availableBatchActions = computed(() => {
  const role = userStore.role
  const all = [
    { value: 'accept', label: '接单（VET）', role: 'VET' },
    { value: 'reject', label: '退回补正（VET/主管）', role: 'MULTI' },
    { value: 'verify', label: '验收通过（主管）', role: 'SUPERVISOR' },
    { value: 'archive', label: '复核归档（院长）', role: 'DIRECTOR' }
  ]
  if (role === 'VET') return all.filter(a => ['accept', 'reject'].includes(a.value))
  if (role === 'SUPERVISOR') return all.filter(a => ['verify', 'reject'].includes(a.value))
  if (role === 'DIRECTOR') return all.filter(a => ['archive', 'reject'].includes(a.value))
  return []
})

const batchHint = computed(() => {
  const hints = {
    accept: '后端会校验：必须是待接单状态；已上传入院文书；版本不冲突',
    reject: '需填写退回原因；后端会写入审计备注，状态回退待接单并标记缺材料',
    verify: '后端会校验：必须是已接单；所有用药记录已核对',
    archive: '后端会校验：必须已验收；有出院确认；兽医师处理过；归档证据齐全'
  }
  return hints[batchForm.action] || '请选择操作类型'
})

const totalPage = computed(() => Math.ceil(total.value / pageSize.value) || 1)
const pageList = computed(() => {
  const tp = totalPage.value
  const p = page.value
  const arr = []
  if (tp <= 7) {
    for (let i = 1; i <= tp; i++) arr.push(i)
  } else {
    arr.push(1)
    if (p > 3) arr.push('...')
    for (let i = Math.max(2, p - 1); i <= Math.min(tp - 1, p + 1); i++) arr.push(i)
    if (p < tp - 2) arr.push('...')
    arr.push(tp)
  }
  return arr
})

const allSelected = computed(() => list.value.length > 0 && selectedIds.value.length === list.value.filter(canSelect).length)

function canSelect(o) {
  const role = userStore.role
  if (o.status === 'ARCHIVED') return false
  if (role === 'DIRECTOR') return o.status === 'VERIFIED' || o.status === 'PENDING' || o.status === 'ACCEPTED'
  if (role === 'SUPERVISOR') return o.status === 'ACCEPTED' || o.status === 'VERIFIED'
  if (role === 'VET') return o.status === 'PENDING' || (o.status === 'ACCEPTED' && o.current_handler === userStore.user?.username)
  if (role === 'REGISTER') return o.status === 'PENDING' && o.created_by === userStore.user?.username
  return false
}

function canEdit(o) {
  if (o.status === 'ARCHIVED') return false
  if (userStore.role === 'REGISTER') return o.created_by === userStore.user?.username
  if (userStore.role === 'VET') return o.current_handler === userStore.user?.username
  return false
}

function toggleAll(e) {
  if (e.target.checked) {
    selectedIds.value = list.value.filter(canSelect).map(o => o.id)
  } else {
    selectedIds.value = []
  }
}

function toggleOne(id) {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter(x => x !== id)
  } else {
    selectedIds.value.push(id)
  }
}

async function loadList(p = 1) {
  page.value = p
  try {
    const params = { page, pageSize: pageSize.value, ...filter }
    const res = await request.get('/orders', { params })
    if (res.code === 200) {
      list.value = res.data
      total.value = res.total
      selectedIds.value = []
    }
  } catch (e) {
    toast.error(e.message || '加载失败')
  }
}

function resetFilter() {
  Object.assign(filter, { keyword: '', status: '', petType: '', ward: '', nursingLevel: '', isOverdue: '', isMaterialMissing: '' })
  loadList(1)
}

function goDetail(id) {
  router.push({ name: 'OrderDetail', params: { id } })
}

function editOrder(o) {
  editTarget.value = o
  showCreateModal.value = true
}

function onSaved() {
  showCreateModal.value = false
  editTarget.value = null
  loadList(page.value)
  toast.success('保存成功')
}

function toggleRetry(orderId) {
  if (retryIds.value.includes(orderId)) {
    retryIds.value = retryIds.value.filter(id => id !== orderId)
  } else {
    retryIds.value.push(orderId)
  }
}

async function doBatch() {
  if (!batchForm.action) { toast.warning('请选择操作类型'); return }
  if (batchForm.action === 'reject' && !batchForm.remark) { toast.warning('退回必须填写原因'); return }
  batchSubmitting.value = true
  try {
    const versionMap = {}
    list.value.forEach(o => { if (selectedIds.value.includes(o.id)) versionMap[o.id] = o.version })
    const res = await request.post('/orders/batch/action', {
      ids: selectedIds.value, action: batchForm.action, versionMap, remark: batchForm.remark
    })
    batchResult.value = res.data
    retryIds.value = res.data.failedIds?.slice() || []
    const { success, fail } = res.data
    if (success > 0 && fail === 0) toast.success(`批量执行成功：${success}条`)
    else if (success > 0) toast.warning(`部分成功：成功${success}条，失败${fail}条`)
    else toast.error(`全部失败，共${fail}条`)
    loadList(page.value)
  } catch (e) {
    toast.error(e.message || '批量执行失败')
  } finally {
    batchSubmitting.value = false
  }
}

async function retryFailed() {
  if (!retryIds.value.length) { toast.warning('请选择要重试的单据'); return }
  batchSubmitting.value = true
  try {
    const versionMap = {}
    const { data: latestList } = await request.get('/orders', { params: { pageSize: 1000 } })
    latestList.forEach(o => { if (retryIds.value.includes(o.id)) versionMap[o.id] = o.version })
    const res = await request.post('/orders/batch/action', {
      ids: retryIds.value, action: batchForm.action, versionMap, remark: batchForm.remark
    })
    const newLogs = [...(batchResult.value.auditLogs || [])]
    res.data.auditLogs.forEach(newLog => {
      const idx = newLogs.findIndex(l => l.orderId === newLog.orderId)
      if (idx >= 0) newLogs[idx] = newLog
      else newLogs.push(newLog)
    })
    batchResult.value = {
      ...res.data,
      auditLogs: newLogs,
      success: newLogs.filter(l => l.result === 'SUCCESS').length,
      fail: newLogs.filter(l => l.result !== 'SUCCESS').length
    }
    retryIds.value = res.data.failedIds?.slice() || []
    const { success, fail } = res.data
    if (success > 0 && fail === 0) toast.success(`重试成功：${success}条`)
    else if (success > 0) toast.warning(`重试部分成功：成功${success}条，失败${fail}条`)
    else toast.error(`重试全部失败，共${fail}条`)
    loadList(page.value)
  } catch (e) {
    toast.error(e.message || '重试失败')
  } finally {
    batchSubmitting.value = false
  }
}

function closeBatch() {
  showBatchModal.value = false
  batchResult.value = null
  batchForm.action = ''
  batchForm.remark = ''
  retryIds.value = []
}

onMounted(() => {
  if (route.query.status) filter.status = route.query.status
  loadList(1)
})
</script>
