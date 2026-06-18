<template>
  <div>
    <div class="page-header">
      <h2>操作记录</h2>
      <button class="btn btn-outline" @click="loadAll">刷新</button>
    </div>

    <div class="card">
      <div class="filter-bar">
        <div>
          <label>服务单ID</label>
          <input type="number" v-model="filterOrderId" placeholder="输入服务单ID" />
        </div>
        <div>
          <label>&nbsp;</label>
          <button class="btn btn-primary btn-sm" @click="loadFiltered">筛选</button>
          <button class="btn btn-outline btn-sm" @click="loadAll" style="margin-left:8px;">全部</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div v-if="store.loading" class="loading">加载中...</div>
      <table v-else>
        <thead>
          <tr><th>时间</th><th>服务单号</th><th>操作人</th><th>动作</th><th>状态变更</th><th>备注</th></tr>
        </thead>
        <tbody>
          <tr v-for="log in store.operationLogs" :key="log.id">
            <td>{{ log.created_at }}</td>
            <td><router-link :to="`/orders/${log.order_id}`">{{ log.order_no }}</router-link></td>
            <td>{{ log.operator }}</td>
            <td>{{ log.action }}</td>
            <td>
              <span v-if="log.from_status && log.to_status">
                {{ statusLabel(log.from_status) }} → {{ statusLabel(log.to_status) }}
              </span>
              <span v-else>-</span>
            </td>
            <td>{{ log.remark || '-' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="store.operationLogs.length === 0" class="empty-state">
        <p>暂无操作记录</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useOrderStore } from '../stores/orders'

const store = useOrderStore()
const filterOrderId = ref('')

onMounted(() => {
  loadAll()
})

function loadAll() {
  filterOrderId.value = ''
  store.loadOperationLogs()
}

function loadFiltered() {
  if (filterOrderId.value) {
    store.loadOperationLogs(parseInt(filterOrderId.value))
  }
}

function statusLabel(s) {
  const m = { pending_sign: '待签收', anomaly_return: '异常回传', sign_completed: '签收完成' }
  return m[s] || s
}
</script>
