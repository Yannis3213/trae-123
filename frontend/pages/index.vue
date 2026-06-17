<script setup lang="ts">
const { currentUser } = useAuth()
const { get, post, request } = useApi()
const route = useRoute()

const pageData = ref<any>({ list: [], total: 0, page: 1, pageSize: 10 })
const loading = ref(false)
const selectedIds = ref<number[]>([])
const config = ref<any>({ status: {}, exceptionTypes: {} })
const showBatchResult = ref(false)
const batchResultData = ref<any>({ type: '', results: [], successCount: 0, failCount: 0 })

const filters = ref({
  applicationNo: '',
  applicantDept: '',
  applicantName: '',
  status: '',
  exceptionType: '',
  useDateStart: '',
  useDateEnd: '',
  hasException: ''
})

const statusClass = (status: string) => {
  switch (status) {
    case '草稿': return 'status-draft'
    case '待复核': return 'status-pending'
    case '已归档': return 'status-archived'
    case '已退回': return 'status-returned'
    default: return 'status-draft'
  }
}

const loadConfig = async () => {
  try {
    const res = await get('/config')
    config.value = res.data
  } catch (err) {
    console.error('加载配置失败', err)
  }
}

const loadData = async () => {
  if (!currentUser.value) return
  loading.value = true
  try {
    const params = {
      page: pageData.value.page,
      pageSize: pageData.value.pageSize,
      ...filters.value
    }
    const res = await get('/vehicle-applications', params)
    pageData.value = res.data
    selectedIds.value = []
  } catch (err: any) {
    alert(err.message)
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  pageData.value.page = 1
  loadData()
}

const handleReset = () => {
  filters.value = {
    applicationNo: '',
    applicantDept: '',
    applicantName: '',
    status: '',
    exceptionType: '',
    useDateStart: '',
    useDateEnd: '',
    hasException: ''
  }
  pageData.value.page = 1
  loadData()
}

const handleExport = async () => {
  if (!currentUser.value) {
    alert('请先选择身份')
    return
  }
  try {
    const params = new URLSearchParams()
    Object.entries(filters.value).forEach(([key, value]) => {
      if (value) params.append(key, String(value))
    })
    const queryString = params.toString()
    const url = `/vehicle-applications/export${queryString ? '?' + queryString : ''}`
    const response = await request(url, { method: 'GET' })
    const blob = await response.blob()
    const disposition = response.headers.get('Content-Disposition')
    let fileName = '用车申请单导出.xlsx'
    if (disposition) {
      const match = disposition.match(/filename="?([^"]+)"?/)
      if (match) fileName = decodeURIComponent(match[1])
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = fileName
    a.click()
    URL.revokeObjectURL(a.href)
  } catch (err: any) {
    alert(err.message)
  }
}

const toggleSelect = (item: any) => {
  if (!isSelectableForBatch(item)) return
  const index = selectedIds.value.indexOf(item.id)
  if (index > -1) {
    selectedIds.value.splice(index, 1)
  } else {
    selectedIds.value.push(item.id)
  }
}

const toggleSelectAll = () => {
  const selectable = pageData.value.list.filter((item: any) => isSelectableForBatch(item))
  const allSelected = selectable.length > 0 && selectable.every((item: any) => selectedIds.value.includes(item.id))
  if (allSelected) {
    selectedIds.value = []
  } else {
    selectedIds.value = selectable.map((item: any) => item.id)
  }
}

const canSubmit = (item: any) => {
  return currentUser.value?.role === 'admin_staff' && item.status === '草稿'
}

const canReview = (item: any) => {
  return currentUser.value?.role === 'logistics_supervisor' && item.status === '待复核'
}

const canArchive = (item: any) => {
  return currentUser.value?.role === 'admin_manager'
    && item.status === '待复核'
    && item.current_handler === currentUser.value?.username
}

const isSelectableForBatch = (item: any) => {
  if (currentUser.value?.role === 'admin_staff') {
    return item.status === '草稿' && item.current_handler === currentUser.value?.username
  }
  if (currentUser.value?.role === 'admin_manager') {
    return item.status === '待复核' && item.current_handler === currentUser.value?.username
  }
  return false
}

const buildExpectedVersions = () => {
  const versions: Record<number, number> = {}
  for (const id of selectedIds.value) {
    const item = pageData.value.list.find((i: any) => i.id === id)
    if (item && item.version !== undefined && item.version !== null) {
      versions[id] = Number(item.version)
    }
  }
  return versions
}

const handleBatchSubmit = async () => {
  if (selectedIds.value.length === 0) {
    alert('请选择要提交的用车申请单（仅草稿状态且当前处理人为自己的申请单）')
    return
  }
  if (!confirm(`确定要提交选中的 ${selectedIds.value.length} 条用车申请单吗？`)) return
  try {
    const expectedVersions = buildExpectedVersions()
    const res = await post('/vehicle-applications/batch/submit', { ids: selectedIds.value, expectedVersions })
    const successCount = res.data.filter((r: any) => r.success).length
    const failCount = res.data.filter((r: any) => !r.success).length
    batchResultData.value = {
      type: '提交复核',
      results: res.data,
      successCount,
      failCount,
      expectedVersions
    }
    showBatchResult.value = true
    loadData()
  } catch (err: any) {
    alert(err.message)
  }
}

const handleBatchArchive = async () => {
  if (selectedIds.value.length === 0) {
    alert('请选择要归档的用车申请单（仅待复核状态且当前处理人为自己的申请单）')
    return
  }
  if (!confirm(`确定要归档选中的 ${selectedIds.value.length} 条用车申请单吗？`)) return
  try {
    const expectedVersions = buildExpectedVersions()
    const res = await post('/vehicle-applications/batch/archive', { ids: selectedIds.value, expectedVersions })
    const successCount = res.data.filter((r: any) => r.success).length
    const failCount = res.data.filter((r: any) => !r.success).length
    batchResultData.value = {
      type: '归档',
      results: res.data,
      successCount,
      failCount,
      expectedVersions
    }
    showBatchResult.value = true
    loadData()
  } catch (err: any) {
    alert(err.message)
  }
}

const goToDetail = (id: number) => {
  navigateTo(`/vehicle-applications/${id}`)
}

watch(() => currentUser.value, () => {
  if (currentUser.value) {
    loadData()
  }
}, { immediate: true })

onMounted(() => {
  loadConfig()
})
</script>

<template>
  <div>
    <AppHeader />
    <div class="container">
      <div class="card">
        <div class="card-header">
          <h2>📋 用车申请单列表</h2>
          <div style="display: flex; gap: 8px;">
            <button v-if="currentUser?.role === 'admin_staff'" class="btn btn-primary btn-sm" @click="handleBatchSubmit" :disabled="selectedIds.length === 0">
              批量提交复核
            </button>
            <button v-if="currentUser?.role === 'admin_manager'" class="btn btn-success btn-sm" @click="handleBatchArchive" :disabled="selectedIds.length === 0">
              批量归档
            </button>
            <button class="btn btn-default btn-sm" @click="handleExport">
              导出当前筛选结果
            </button>
          </div>
        </div>

        <div v-if="!currentUser" class="alert alert-warning">
          ⚠️ 请先在上方选择登录身份后再操作
        </div>

        <div class="filter-bar">
          <div class="filter-item">
            <label>申请单号</label>
            <input v-model="filters.applicationNo" placeholder="请输入申请单号" />
          </div>
          <div class="filter-item">
            <label>申请部门</label>
            <input v-model="filters.applicantDept" placeholder="请输入部门" />
          </div>
          <div class="filter-item">
            <label>申请人</label>
            <input v-model="filters.applicantName" placeholder="请输入申请人" />
          </div>
          <div class="filter-item">
            <label>状态</label>
            <select v-model="filters.status">
              <option value="">全部</option>
              <option :value="config.status.DRAFT">草稿</option>
              <option :value="config.status.PENDING_REVIEW">待复核</option>
              <option :value="config.status.ARCHIVED">已归档</option>
              <option :value="config.status.RETURNED">已退回</option>
            </select>
          </div>
          <div class="filter-item">
            <label>异常类型</label>
            <select v-model="filters.exceptionType">
              <option value="">全部</option>
              <option :value="config.exceptionTypes.MISSING_MATERIALS">缺材料</option>
              <option :value="config.exceptionTypes.OVERDUE">逾期</option>
              <option :value="config.exceptionTypes.RETURNED">退回</option>
              <option :value="config.exceptionTypes.CONFLICT">并发冲突</option>
              <option :value="config.exceptionTypes.DATA_MISMATCH">数据不一致</option>
            </select>
          </div>
          <div class="filter-item">
            <label>是否异常</label>
            <select v-model="filters.hasException">
              <option value="">全部</option>
              <option :value="true">仅异常</option>
              <option :value="false">仅正常</option>
            </select>
          </div>
          <div class="filter-item">
            <label>用车日期起</label>
            <input type="date" v-model="filters.useDateStart" />
          </div>
          <div class="filter-item">
            <label>用车日期止</label>
            <input type="date" v-model="filters.useDateEnd" />
          </div>
          <div class="filter-item" style="justify-content: flex-end;">
            <label>&nbsp;</label>
            <div style="display: flex; gap: 8px;">
              <button class="btn btn-primary btn-sm" @click="handleSearch">查询</button>
              <button class="btn btn-default btn-sm" @click="handleReset">重置</button>
            </div>
          </div>
        </div>

        <div v-if="selectedIds.length > 0" class="bulk-actions">
          <span>✅ 已选择 {{ selectedIds.length }} 条记录</span>
          <button v-if="currentUser?.role === 'admin_staff'" class="btn btn-primary btn-sm" @click="handleBatchSubmit">
            批量提交复核
          </button>
          <button v-if="currentUser?.role === 'admin_manager'" class="btn btn-success btn-sm" @click="handleBatchArchive">
            批量归档
          </button>
        </div>

        <div v-if="loading" class="loading">加载中...</div>

        <div v-else-if="pageData.list.length === 0" class="empty-state">
          <div class="empty-state-icon">📭</div>
          <div class="empty-state-text">暂无用车申请单数据</div>
          <div class="empty-state-hint">请调整筛选条件或联系行政专员录入</div>
        </div>

        <div v-else class="data-table-container">
          <table class="table">
            <thead>
              <tr>
                <th class="checkbox-cell">
                  <input type="checkbox"
                    :checked="pageData.list.filter((i:any)=>isSelectableForBatch(i)).length>0 && pageData.list.filter((i:any)=>isSelectableForBatch(i)).every((i:any)=>selectedIds.includes(i.id))"
                    :disabled="pageData.list.filter((i:any)=>isSelectableForBatch(i)).length===0"
                    @change="toggleSelectAll" />
                </th>
                <th>申请单号</th>
                <th>申请部门</th>
                <th>申请人</th>
                <th>用车日期</th>
                <th>出发地 → 目的地</th>
                <th>车牌号</th>
                <th>总里程</th>
                <th>状态</th>
                <th>异常</th>
                <th>当前处理人</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in pageData.list" :key="item.id" :class="{ 'exception-highlight': item.exception_type }">
                <td class="checkbox-cell">
                  <input type="checkbox"
                    :checked="selectedIds.includes(item.id)"
                    :disabled="!isSelectableForBatch(item)"
                    @change="toggleSelect(item)" />
                </td>
                <td><strong>{{ item.application_no }}</strong></td>
                <td>{{ item.applicant_dept }}</td>
                <td>{{ item.applicant_name }}</td>
                <td>{{ item.use_date }}</td>
                <td>{{ item.start_location }} → {{ item.end_location }}</td>
                <td>{{ item.vehicle_plate || '-' }}</td>
                <td>{{ item.total_mileage ? item.total_mileage + 'km' : '-' }}</td>
                <td><span :class="['status-badge', statusClass(item.status)]">{{ item.status }}</span></td>
                <td>
                  <span v-if="item.exception_type" class="exception-badge" :title="item.exception_remark">
                    {{ item.exception_type }}
                  </span>
                  <span v-else>-</span>
                </td>
                <td>{{ item.current_handler_name || '-' }}</td>
                <td>{{ item.created_at?.slice(0, 16) }}</td>
                <td>
                  <div class="action-buttons">
                    <button class="btn btn-default btn-sm" @click="goToDetail(item.id)">查看详情</button>
                    <button v-if="canSubmit(item)" class="btn btn-primary btn-sm" @click="navigateTo(`/vehicle-applications/${item.id}`)">
                      提交
                    </button>
                    <button v-if="canReview(item)" class="btn btn-warning btn-sm" @click="navigateTo(`/vehicle-applications/${item.id}`)">
                      复核
                    </button>
                    <button v-if="canArchive(item)" class="btn btn-success btn-sm" @click="navigateTo(`/vehicle-applications/${item.id}`)">
                      归档
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="pageData.total > 0" class="pagination">
          <div class="pagination-info">
            共 {{ pageData.total }} 条记录，第 {{ pageData.page }} / {{ Math.ceil(pageData.total / pageData.pageSize) }} 页
          </div>
          <div class="pagination-controls">
            <button :disabled="pageData.page <= 1" @click="pageData.page--; loadData()">上一页</button>
            <button v-for="p in Math.min(5, Math.ceil(pageData.total / pageData.pageSize))" :key="p"
              :class="{ active: p === pageData.page }"
              @click="pageData.page = p; loadData()">
              {{ p }}
            </button>
            <button :disabled="pageData.page >= Math.ceil(pageData.total / pageData.pageSize)" @click="pageData.page++; loadData()">下一页</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showBatchResult" class="modal-overlay" @click.self="showBatchResult = false">
      <div class="modal" style="max-width: 700px;">
        <div class="modal-header">
          <h3>📊 批量{{ batchResultData.type }}结果</h3>
          <button class="btn btn-default btn-sm" @click="showBatchResult = false">×</button>
        </div>
        <div class="modal-body">
          <div style="display: flex; gap: 16px; margin-bottom: 16px;">
            <div style="flex: 1; padding: 12px; background: #ecfdf5; border-radius: 6px; text-align: center;">
              <div style="font-size: 24px; font-weight: bold; color: #059669;">{{ batchResultData.successCount }}</div>
              <div style="font-size: 12px; color: #047857;">✅ 成功</div>
            </div>
            <div style="flex: 1; padding: 12px; background: #fef2f2; border-radius: 6px; text-align: center;">
              <div style="font-size: 24px; font-weight: bold; color: #dc2626;">{{ batchResultData.failCount }}</div>
              <div style="font-size: 12px; color: #b91c1c;">❌ 失败</div>
            </div>
          </div>
          <div v-if="batchResultData.results && batchResultData.results.length > 0">
            <h4 style="margin-bottom: 8px;">📋 明细列表</h4>
            <table class="table" style="font-size: 13px;">
              <thead>
                <tr>
                  <th>申请单号</th>
                  <th>预期版本</th>
                  <th>结果</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in batchResultData.results" :key="r.id">
                  <td><strong>{{ r.applicationNo || ('ID ' + r.id) }}</strong></td>
                  <td>
                    <span v-if="batchResultData.expectedVersions && batchResultData.expectedVersions[r.id] !== undefined">
                      v{{ batchResultData.expectedVersions[r.id] }}
                    </span>
                    <span v-else style="color: #b45309;">⚠️ 缺失</span>
                  </td>
                  <td>
                    <span v-if="r.success" style="color: #059669; font-weight: 500;">✅ 成功</span>
                    <span v-else-if="r.failType === 'version_missing'" style="color: #b45309; font-weight: 500;">⚠️ 版本缺失</span>
                    <span v-else-if="r.failType === 'version_conflict'" style="color: #dc2626; font-weight: 500;">❌ 并发冲突</span>
                    <span v-else style="color: #dc2626; font-weight: 500;">❌ 失败</span>
                  </td>
                  <td>
                    <span v-if="r.success" style="color: #6b7280;">
                      v{{ batchResultData.expectedVersions && batchResultData.expectedVersions[r.id] }} → v{{ r.versionAfter }}
                    </span>
                    <span v-else-if="r.failType === 'version_missing'" style="color: #b45309;">
                      {{ r.error }}
                    </span>
                    <span v-else-if="r.failType === 'version_conflict'" style="color: #dc2626;">
                      {{ r.error }}
                    </span>
                    <span v-else style="color: #dc2626;">{{ r.error }}</span>
                    <div v-if="r.failType === 'version_conflict' && r.versionBefore !== undefined && r.versionCurrent !== undefined"
                      style="font-size: 11px; color: #991b1b; margin-top: 2px;">
                      页面版本 v{{ r.versionBefore }}，实际已更新至 v{{ r.versionCurrent }}（请刷新页面后重试）
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-primary" @click="showBatchResult = false">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>
