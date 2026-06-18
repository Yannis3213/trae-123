<template>
  <div>
    <div class="page-header">
      <h2>主工作区</h2>
      <button class="btn btn-primary" @click="refreshAll">刷新数据</button>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-value">{{ store.stats.total }}</div>
        <div class="stat-label">总服务单</div>
      </div>
      <div class="stat-card warning">
        <div class="stat-value">{{ store.stats.pending_sign }}</div>
        <div class="stat-label">待签收</div>
      </div>
      <div class="stat-card danger">
        <div class="stat-value">{{ store.stats.anomaly_return }}</div>
        <div class="stat-label">异常回传</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">{{ store.stats.sign_completed }}</div>
        <div class="stat-label">签收完成</div>
      </div>
      <div class="stat-card danger">
        <div class="stat-value">{{ store.stats.overdue }}</div>
        <div class="stat-label">逾期</div>
      </div>
    </div>

    <div class="workspace-columns">
      <div class="card">
        <div class="card-title">农机服务单登记</div>
        <div v-if="store.pendingSignOrders.length === 0" class="empty-state">
          <p>暂无待登记服务单</p>
        </div>
        <table v-else>
          <thead>
            <tr><th>单号</th><th>农机</th><th>责任人</th><th>优先级</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="o in store.pendingSignOrders" :key="o.id">
              <td><router-link :to="`/orders/${o.id}`">{{ o.order_no }}</router-link></td>
              <td>{{ o.machine_name }}</td>
              <td>{{ o.responsible_name }}</td>
              <td><span :class="['priority-badge', `priority-${o.priority}`]">{{ priorityLabel(o.priority) }}</span></td>
              <td><button class="btn btn-sm btn-outline" @click="goDetail(o.id)">查看</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-title">过程核验</div>
        <div v-if="store.anomalyReturnOrders.length === 0" class="empty-state">
          <p>暂无异常回传服务单</p>
        </div>
        <table v-else>
          <thead>
            <tr><th>单号</th><th>异常原因</th><th>场景</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="o in store.anomalyReturnOrders" :key="o.id">
              <td><router-link :to="`/orders/${o.id}`">{{ o.order_no }}</router-link></td>
              <td>{{ o.anomaly_reason || '-' }}</td>
              <td><span :class="['scene-badge', `scene-${o.scene}`]">{{ sceneLabel(o.scene) }}</span></td>
              <td><button class="btn btn-sm btn-warning" @click="goDetail(o.id)">核验</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-title">复核归档</div>
        <div v-if="store.signCompletedOrders.length === 0" class="empty-state">
          <p>暂无签收完成服务单</p>
        </div>
        <table v-else>
          <thead>
            <tr><th>单号</th><th>农机</th><th>费用</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="o in store.signCompletedOrders" :key="o.id">
              <td><router-link :to="`/orders/${o.id}`">{{ o.order_no }}</router-link></td>
              <td>{{ o.machine_name }}</td>
              <td>{{ o.fee_amount }}元 ({{ o.fee_status === 'settled' ? '已结' : '未结' }})</td>
              <td><button class="btn btn-sm btn-outline" @click="goDetail(o.id)">归档</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useOrderStore } from '../stores/orders'

const store = useOrderStore()
const router = useRouter()

onMounted(() => {
  refreshAll()
})

function refreshAll() {
  store.loadStats()
  store.loadOrders()
}

function goDetail(id) {
  router.push(`/orders/${id}`)
}

function priorityLabel(p) {
  const m = { high: '高', normal: '普通', low: '低' }
  return m[p] || p
}

function sceneLabel(s) {
  const m = { normal: '顺利', missing_evidence: '缺证据', overdue: '逾期', returned_correction: '退回补正', status_conflict: '状态冲突' }
  return m[s] || s
}
</script>
