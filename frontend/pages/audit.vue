<template>
  <div>
    <div class="page-header">
      <h2 class="page-title">审计轨迹</h2>
      <div>
        <button class="btn btn-default" @click="loadData">刷新</button>
      </div>
    </div>

    <div class="card">
      <div class="search-bar">
        <input 
          v-model="keyword" 
          class="form-input" 
          placeholder="搜索操作、操作人、详情..."
          @keyup.enter="loadData"
        />
        <button class="btn btn-primary" @click="loadData">搜索</button>
      </div>

      <table>
        <thead>
          <tr>
            <th>时间</th>
            <th>操作</th>
            <th>操作人</th>
            <th>角色</th>
            <th>关联审核单</th>
            <th>详情</th>
            <th>状态变更</th>
            <th>变更字段</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="log in logs" :key="log.id">
            <td>{{ formatDate(log.created_at) }}</td>
            <td>
              <span class="status-tag status-reviewing">{{ log.action }}</span>
            </td>
            <td>{{ log.operator }}</td>
            <td>{{ log.role }}</td>
            <td>
              <span class="link" @click="viewOrder(log.order_id)">查看 #{{ log.order_id }}</span>
            </td>
            <td>{{ log.detail }}</td>
            <td>
              <span v-if="log.previous_status || log.new_status">
                「{{ log.previous_status || '-' }}」 → 「{{ log.new_status || '-' }}」
              </span>
              <span v-else>-</span>
            </td>
            <td>
              <span v-if="log.changed_fields" style="color: #1890ff;">
                {{ formatChangedFields(log.changed_fields) }}
              </span>
              <span v-else>-</span>
            </td>
          </tr>
        </tbody>
      </table>

      <div v-if="logs.length === 0" class="empty-state">暂无记录</div>

      <div class="pagination">
        <button class="page-btn" :disabled="page <= 1" @click="page = 1; loadData()">首页</button>
        <button class="page-btn" :disabled="page <= 1" @click="page--; loadData()">上一页</button>
        <span style="padding: 0 12px;">第 {{ page }} 页 / 共 {{ totalPages }} 页</span>
        <button class="page-btn" :disabled="page >= totalPages" @click="page++; loadData()">下一页</button>
        <button class="page-btn" :disabled="page >= totalPages" @click="page = totalPages; loadData()">末页</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { get } = useApi()

const keyword = ref('')
const page = ref(1)
const pageSize = ref(20)
const logs = ref<any[]>([])
const total = ref(0)

const totalPages = computed(() => Math.ceil(total.value / pageSize.value) || 1)

const formatChangedFields = (fields: string) => {
  if (!fields) return ''
  const fieldMap: Record<string, string> = {
    status: '状态',
    evidence: '证据',
    anomaly_reason: '异常原因',
    title: '标题',
    client_name: '客户名称',
    ad_type: '广告类型',
    deadline: '截止时间'
  }
  return fields.split(',').map(f => fieldMap[f] || f).join('、')
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

const loadData = async () => {
  try {
    const data: any = await get('/api/audit-logs', {
      keyword: keyword.value,
      page: page.value,
      page_size: pageSize.value
    })
    logs.value = data.items
    total.value = data.total
  } catch (e) {
    console.error('加载审计日志失败', e)
  }
}

const viewOrder = (id: number) => {
  navigateTo(`/orders/${id}`)
}

definePageMeta({
  layout: 'default',
  middleware: ['auth']
})

onMounted(() => {
  loadData()
})
</script>
