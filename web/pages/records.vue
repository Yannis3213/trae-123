<template>
  <div>
    <div class="page-header">
      <h2 class="page-title">操作记录</h2>
      <button class="btn" @click="loadData">↻ 刷新</button>
    </div>
    
    <div class="card">
      <div class="filter-bar">
        <div class="filter-item">
          <label>操作类型：</label>
          <select v-model="filters.action" class="form-select" style="width: 150px">
            <option value="">全部</option>
            <option value="创建">创建</option>
            <option value="提交复核">提交复核</option>
            <option value="退回补正">退回补正</option>
            <option value="合规通过">合规通过</option>
            <option value="经理办结">经理办结</option>
            <option value="经理退回">经理退回</option>
            <option value="补正材料">补正材料</option>
            <option value="回访确认">回访确认</option>
            <option value="留痕归档">留痕归档</option>
          </select>
        </div>
        <div class="filter-item">
          <label>操作人角色：</label>
          <select v-model="filters.role" class="form-select" style="width: 150px">
            <option value="">全部</option>
            <option value="advisor">理财顾问</option>
            <option value="compliance">合规专员</option>
            <option value="manager">营业部经理</option>
          </select>
        </div>
        <button class="btn btn-primary" @click="loadData">查询</button>
      </div>
      
      <table>
        <thead>
          <tr>
            <th>单据编号</th>
            <th>客户姓名</th>
            <th>操作类型</th>
            <th>操作人</th>
            <th>角色</th>
            <th>原状态</th>
            <th>新状态</th>
            <th>备注</th>
            <th>操作时间</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="record in records" :key="record.id">
            <td class="text-primary" style="cursor: pointer" @click="goToDetail(record.order_id)">
              {{ record.order_no }}
            </td>
            <td>{{ record.customer_name }}</td>
            <td>
              <span v-if="record.is_return" class="text-danger">{{ record.action }}</span>
              <span v-else-if="record.is_supplement" class="text-warning">{{ record.action }}</span>
              <span v-else>{{ record.action }}</span>
            </td>
            <td>{{ record.operator }}</td>
            <td>
              <span class="badge">{{ getRoleLabel(record.operator_role) }}</span>
            </td>
            <td>{{ getStatusLabel(record.from_status) || '-' }}</td>
            <td>{{ getStatusLabel(record.to_status) }}</td>
            <td>{{ record.remark || '-' }}</td>
            <td>{{ formatDateTime(record.created_at) }}</td>
          </tr>
          <tr v-if="records.length === 0 && !loading">
            <td colspan="9" style="text-align: center; padding: 40px; color: #c0c4cc">
              暂无操作记录
            </td>
          </tr>
        </tbody>
      </table>
      
      <div class="pagination" v-if="total > 0">
        <span>共 {{ total }} 条</span>
        <button class="btn" @click="prevPage" :disabled="page <= 1">上一页</button>
        <span>第 {{ page }} 页 / 共 {{ Math.ceil(total / pageSize) }} 页</span>
        <button class="btn" @click="nextPage" :disabled="page >= Math.ceil(total / pageSize)">下一页</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { apiGet } from '~/composables/useApi'

const router = useRouter()

const records = ref<any[]>([])
const loading = ref(false)
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const filters = ref({
  action: '',
  role: ''
})

onMounted(() => {
  loadData()
})

async function loadData() {
  loading.value = true
  try {
    const params = new URLSearchParams()
    if (filters.value.action) params.append('action', filters.value.action)
    if (filters.value.role) params.append('role', filters.value.role)
    params.append('page', page.value.toString())
    params.append('page_size', pageSize.value.toString())
    
    const data: any = await apiGet(`/records?${params.toString()}`)
    records.value = data.list
    total.value = data.total
  } catch (error: any) {
    alert(error.data?.error || '加载失败')
  } finally {
    loading.value = false
  }
}

function prevPage() {
  if (page.value > 1) {
    page.value--
    loadData()
  }
}

function nextPage() {
  if (page.value < Math.ceil(total.value / pageSize.value)) {
    page.value++
    loadData()
  }
}

function goToDetail(orderId: number) {
  router.push(`/orders/${orderId}`)
}

function getStatusLabel(status: string) {
  const map: Record<string, string> = {
    pending_supplement: '待补正',
    under_review: '复核中',
    completed: '办结'
  }
  return map[status] || status
}

function getRoleLabel(role: string) {
  const map: Record<string, string> = {
    advisor: '理财顾问',
    compliance: '合规专员',
    manager: '营业部经理'
  }
  return map[role] || role
}

function formatDateTime(date: string) {
  return dayjs(date).format('YYYY-MM-DD HH:mm:ss')
}
</script>
