<script setup lang="ts">
const { currentUser } = useAuth()
const { get } = useApi()
const config = useRuntimeConfig()

const pageData = ref<any>({ list: [], total: 0, page: 1, pageSize: 20 })
const loading = ref(false)
const sysConfig = ref<any>({ modules: {}, status: {} })

const filters = ref({
  applicationNo: '',
  operator: '',
  operationType: '',
  module: '',
  startDate: '',
  endDate: ''
})

const loadConfig = async () => {
  try {
    const res = await get('/config')
    sysConfig.value = res.data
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
    const res = await get('/audit-logs', params)
    pageData.value = res.data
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
    operator: '',
    operationType: '',
    module: '',
    startDate: '',
    endDate: ''
  }
  pageData.value.page = 1
  loadData()
}

const goToApplication = (applicationId: number) => {
  if (applicationId) {
    navigateTo(`/vehicle-applications/${applicationId}`)
  }
}

const statusClass = (status: string) => {
  switch (status) {
    case '草稿': return 'status-draft'
    case '待复核': return 'status-pending'
    case '已归档': return 'status-archived'
    case '已退回': return 'status-returned'
    default: return 'status-draft'
  }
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
          <h2>📝 审计轨迹</h2>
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
            <label>操作人</label>
            <input v-model="filters.operator" placeholder="请输入操作人" />
          </div>
          <div class="filter-item">
            <label>操作类型</label>
            <select v-model="filters.operationType">
              <option value="">全部</option>
              <option value="创建">创建</option>
              <option value="修改">修改</option>
              <option value="提交复核">提交复核</option>
              <option value="复核退回">复核退回</option>
              <option value="归档确认">归档确认</option>
              <option value="重新编辑">重新编辑</option>
              <option value="批量导入">批量导入</option>
              <option value="批量提交复核">批量提交复核</option>
              <option value="批量归档">批量归档</option>
            </select>
          </div>
          <div class="filter-item">
            <label>所属模块</label>
            <select v-model="filters.module">
              <option value="">全部</option>
              <option v-for="(label, key) in sysConfig.modules" :key="key" :value="label">
                {{ label }}
              </option>
            </select>
          </div>
          <div class="filter-item">
            <label>操作日期起</label>
            <input type="date" v-model="filters.startDate" />
          </div>
          <div class="filter-item">
            <label>操作日期止</label>
            <input type="date" v-model="filters.endDate" />
          </div>
          <div class="filter-item" style="justify-content: flex-end;">
            <label>&nbsp;</label>
            <div style="display: flex; gap: 8px;">
              <button class="btn btn-primary btn-sm" @click="handleSearch">查询</button>
              <button class="btn btn-default btn-sm" @click="handleReset">重置</button>
            </div>
          </div>
        </div>

        <div v-if="loading" class="loading">加载中...</div>

        <div v-else-if="pageData.list.length === 0" class="empty-state">
          <div class="empty-state-icon">📭</div>
          <div class="empty-state-text">暂无审计记录</div>
          <div class="empty-state-hint">所有操作都会在此处记录审计轨迹</div>
        </div>

        <div v-else>
          <div v-for="log in pageData.list" :key="log.id" class="audit-item">
            <div class="audit-timeline">
              <div class="audit-dot"></div>
              <div v-if="pageData.list.indexOf(log) < pageData.list.length - 1" class="audit-line"></div>
            </div>
            <div class="audit-content">
              <div class="audit-header">
                <span class="audit-operator">
                  {{ log.operator_name }}
                  <span style="font-size: 12px; color: #6b7280; font-weight: normal;">({{ log.operator_role }})</span>
                </span>
                <span class="audit-time">{{ log.created_at?.slice(0, 16) }}</span>
              </div>
              <div class="audit-operation">
                <strong>{{ log.operation_type }}</strong>
                <span style="color: #6b7280;"> · </span>
                <span>{{ log.module }}</span>
                <span v-if="log.application_no" style="color: #6b7280;">
                  · 申请单：<strong>{{ log.application_no }}</strong>
                  <button class="btn btn-default btn-sm" style="margin-left: 8px; padding: 2px 8px; font-size: 11px;" @click="goToApplication(log.application_id)">
                    查看
                  </button>
                </span>
                <span v-if="log.status_before && log.status_after" style="margin-left: 8px;">
                  <span :class="['status-badge', statusClass(log.status_before)]" style="font-size: 11px; padding: 2px 8px;">
                    {{ log.status_before }}
                  </span>
                  <span style="color: #9ca3af; margin: 0 4px;">→</span>
                  <span :class="['status-badge', statusClass(log.status_after)]" style="font-size: 11px; padding: 2px 8px;">
                    {{ log.status_after }}
                  </span>
                </span>
              </div>
              <div v-if="log.remark" class="audit-remark">
                💬 {{ log.remark }}
              </div>
              <div v-if="log.failure_reason" class="audit-remark" style="background: #fef2f2; color: #b91c1c;">
                ❌ {{ log.failure_reason }}
              </div>
              <div v-if="log.ip_address" style="margin-top: 4px; font-size: 12px; color: #9ca3af;">
                IP地址：{{ log.ip_address }}
              </div>
            </div>
          </div>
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
  </div>
</template>
