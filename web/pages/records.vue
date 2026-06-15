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
            <option value="补正材料">补正材料</option>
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
      </div>
      
      <table>
        <thead>
          <tr>
            <th>单据编号</th>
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
              #{{ record.order_id }}
            </td>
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
          <tr v-if="records.length === 0">
            <td colspan="8" style="text-align: center; padding: 40px; color: #c0c4cc">
              暂无操作记录
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'

const router = useRouter()

const records = ref<any[]>([])
const filters = ref({
  action: '',
  role: ''
})

onMounted(() => {
  loadData()
})

async function loadData() {
  records.value = []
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
