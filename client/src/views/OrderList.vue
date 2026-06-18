<template>
  <div>
    <div class="page-header">
      <h2>农机服务单列表</h2>
      <button class="btn btn-primary" @click="showCreate = true">新建服务单</button>
    </div>

    <div class="card">
      <div class="filter-bar">
        <div>
          <label>责任人</label>
          <select v-model="store.filters.responsible_name" @change="onFilter">
            <option value="">全部</option>
            <option value="李主任">李主任</option>
            <option value="赵主任">赵主任</option>
          </select>
        </div>
        <div>
          <label>优先级</label>
          <select v-model="store.filters.priority" @change="onFilter">
            <option value="">全部</option>
            <option value="high">高</option>
            <option value="normal">普通</option>
            <option value="low">低</option>
          </select>
        </div>
        <div>
          <label>截止时间</label>
          <input type="date" v-model="store.filters.deadline" @change="onFilter" />
        </div>
        <div>
          <label>状态</label>
          <select v-model="store.filters.status" @change="onFilter">
            <option value="">全部</option>
            <option value="pending_sign">待签收</option>
            <option value="anomaly_return">异常回传</option>
            <option value="sign_completed">签收完成</option>
          </select>
        </div>
        <div>
          <label>&nbsp;</label>
          <button class="btn btn-outline btn-sm" @click="resetFilters">重置</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div v-if="store.loading" class="loading">加载中...</div>
      <table v-else>
        <thead>
          <tr>
            <th>单号</th>
            <th>农机名称</th>
            <th>作业类型</th>
            <th>责任人</th>
            <th>优先级</th>
            <th>截止时间</th>
            <th>状态</th>
            <th>场景</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in store.orders" :key="o.id">
            <td><router-link :to="`/orders/${o.id}`">{{ o.order_no }}</router-link></td>
            <td>{{ o.machine_name }}</td>
            <td>{{ o.work_type }}</td>
            <td>{{ o.responsible_name }}</td>
            <td><span :class="['priority-badge', `priority-${o.priority}`]">{{ priorityLabel(o.priority) }}</span></td>
            <td>{{ o.deadline }}</td>
            <td><span :class="['status-badge', `status-${o.status}`]">{{ statusLabel(o.status) }}</span></td>
            <td><span :class="['scene-badge', `scene-${o.scene}`]">{{ sceneLabel(o.scene) }}</span></td>
            <td><button class="btn btn-sm btn-outline" @click="$router.push(`/orders/${o.id}`)">详情</button></td>
          </tr>
        </tbody>
      </table>

      <div class="pagination" v-if="totalPages > 1">
        <button :disabled="store.page <= 1" @click="goPage(store.page - 1)">上一页</button>
        <button v-for="p in displayPages" :key="p" :class="{ active: p === store.page }" @click="goPage(p)">{{ p }}</button>
        <button :disabled="store.page >= totalPages" @click="goPage(store.page + 1)">下一页</button>
        <span style="font-size:12px;color:var(--text-secondary)">共 {{ store.total }} 条</span>
      </div>
    </div>

    <div v-if="showCreate" class="modal-overlay" @click.self="showCreate = false">
      <div class="modal">
        <div class="modal-title">新建农机服务单</div>
        <div class="form-row">
          <div class="form-group">
            <label>服务单号 *</label>
            <input v-model="form.order_no" placeholder="NJ-2026-XXX" />
          </div>
          <div class="form-group">
            <label>农机名称</label>
            <input v-model="form.machine_name" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>农机编号</label>
            <input v-model="form.machine_no" />
          </div>
          <div class="form-group">
            <label>预约日期</label>
            <input type="date" v-model="form.reserve_date" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>作业类型</label>
            <select v-model="form.work_type">
              <option value="">请选择</option>
              <option value="收割">收割</option>
              <option value="插秧">插秧</option>
              <option value="翻耕">翻耕</option>
              <option value="播种">播种</option>
              <option value="植保">植保</option>
            </select>
          </div>
          <div class="form-group">
            <label>作业面积</label>
            <input v-model="form.work_area" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>操作员</label>
            <input v-model="form.operator_name" />
          </div>
          <div class="form-group">
            <label>责任人</label>
            <select v-model="form.responsible_name">
              <option value="">请选择</option>
              <option value="李主任">李主任</option>
              <option value="赵主任">赵主任</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>优先级</label>
            <select v-model="form.priority">
              <option value="normal">普通</option>
              <option value="high">高</option>
              <option value="low">低</option>
            </select>
          </div>
          <div class="form-group">
            <label>截止时间</label>
            <input type="date" v-model="form.deadline" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>费用金额</label>
            <input type="number" v-model.number="form.fee_amount" />
          </div>
          <div class="form-group">
            <label>费用状态</label>
            <select v-model="form.fee_status">
              <option value="unsettled">未结算</option>
              <option value="settled">已结算</option>
            </select>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-outline" @click="showCreate = false">取消</button>
          <button class="btn btn-primary" @click="submitCreate">提交</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useOrderStore } from '../stores/orders'

const store = useOrderStore()
const showCreate = ref(false)

const form = ref({
  order_no: '', machine_name: '', machine_no: '', reserve_date: '',
  work_type: '', work_area: '', operator_name: '', responsible_name: '',
  priority: 'normal', deadline: '', fee_amount: 0, fee_status: 'unsettled',
})

onMounted(() => {
  store.loadOrders(true)
})

function onFilter() {
  store.loadOrders(true)
}

function resetFilters() {
  store.filters = { responsible_name: '', priority: '', deadline: '', status: '' }
  store.loadOrders(true)
}

const totalPages = computed(() => Math.ceil(store.total / store.pageSize) || 1)
const displayPages = computed(() => {
  const pages = []
  const start = Math.max(1, store.page - 2)
  const end = Math.min(totalPages.value, store.page + 2)
  for (let i = start; i <= end; i++) pages.push(i)
  return pages
})

function goPage(p) {
  store.page = p
  store.loadOrders()
}

async function submitCreate() {
  if (!form.value.order_no) { alert('请填写服务单号'); return }
  try {
    await store.addOrder(form.value)
    showCreate.value = false
    form.value = {
      order_no: '', machine_name: '', machine_no: '', reserve_date: '',
      work_type: '', work_area: '', operator_name: '', responsible_name: '',
      priority: 'normal', deadline: '', fee_amount: 0, fee_status: 'unsettled',
    }
  } catch (e) {
    alert('创建失败: ' + (e.response?.data?.error || e.message))
  }
}

function priorityLabel(p) {
  const m = { high: '高', normal: '普通', low: '低' }
  return m[p] || p
}

function statusLabel(s) {
  const m = { pending_sign: '待签收', anomaly_return: '异常回传', sign_completed: '签收完成' }
  return m[s] || s
}

function sceneLabel(s) {
  const m = { normal: '顺利', missing_evidence: '缺证据', overdue: '逾期', returned_correction: '退回补正', status_conflict: '状态冲突' }
  return m[s] || s
}
</script>
