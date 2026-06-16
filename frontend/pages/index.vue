<template>
  <div>
    <div class="stat-cards">
      <div class="stat-card">
        <div class="stat-card-title">全部审核单</div>
        <div class="stat-card-value">{{ statistics.total }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-title">待补正</div>
        <div class="stat-card-value warning">{{ statistics.pending_correction }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-title">复核中</div>
        <div class="stat-card-value info">{{ statistics.under_review }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-title">办结</div>
        <div class="stat-card-value success">{{ statistics.completed }}</div>
      </div>
    </div>

    <div class="stat-cards" style="grid-template-columns: repeat(3, 1fr);">
      <div class="stat-card">
        <div class="stat-card-title">正常</div>
        <div class="stat-card-value success">{{ statistics.normal }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-title">临期</div>
        <div class="stat-card-value warning">{{ statistics.approaching_deadline }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-title">逾期</div>
        <div class="stat-card-value danger">{{ statistics.overdue }}</div>
      </div>
    </div>

    <div class="card">
      <div class="page-header">
        <h2 class="page-title">素材审核单列表</h2>
        <div>
          <button v-if="canCreate" class="btn btn-primary" @click="showCreateModal = true">
            + 新建审核单
          </button>
          <button class="btn btn-default" @click="refreshData" style="margin-left: 8px;">
            刷新
          </button>
        </div>
      </div>

      <div class="tabs">
        <div 
          class="tab-item" 
          :class="{ active: activeTab === 'all' }"
          @click="activeTab = 'all'"
        >
          全部
        </div>
        <div 
          class="tab-item" 
          :class="{ active: activeTab === 'pending' }"
          @click="activeTab = 'pending'"
        >
          待补正 ({{ statistics.pending_correction }})
        </div>
        <div 
          class="tab-item" 
          :class="{ active: activeTab === 'reviewing' }"
          @click="activeTab = 'reviewing'"
        >
          复核中 ({{ statistics.under_review }})
        </div>
        <div 
          class="tab-item" 
          :class="{ active: activeTab === 'completed' }"
          @click="activeTab = 'completed'"
        >
          办结 ({{ statistics.completed }})
        </div>
      </div>

      <div class="search-bar">
        <input 
          v-model="keyword" 
          class="form-input" 
          placeholder="搜索审核单号、标题、客户名称..."
          @keyup.enter="loadData"
        />
        <select v-model="urgencyFilter" class="form-select" style="width: 150px;">
          <option value="">全部紧急程度</option>
          <option value="正常">正常</option>
          <option value="临期">临期</option>
          <option value="逾期">逾期</option>
        </select>
        <button class="btn btn-primary" @click="loadData">搜索</button>
      </div>

      <div v-if="selectedIds.length > 0" class="batch-bar">
        <span>已选择 {{ selectedIds.length }} 项</span>
        <button 
          v-if="canBatchCorrect"
          class="btn btn-warning btn-sm" 
          @click="batchCorrect"
        >
          批量发起补正
        </button>
        <button 
          v-if="canBatchReturn"
          class="btn btn-warning btn-sm"
          @click="batchReturn"
        >
          批量退回补正
        </button>
        <button 
          v-if="canBatchProcess"
          class="btn btn-primary btn-sm" 
          @click="batchProcess"
        >
          批量办理
        </button>
        <button 
          v-if="canBatchArchive"
          class="btn btn-success btn-sm" 
          @click="batchArchive"
        >
          批量归档
        </button>
        <button class="btn btn-default btn-sm" @click="clearSelection">取消选择</button>
      </div>

      <div v-if="viewMode === 'grouped'">
        <div v-if="activeTab === 'all' || activeTab === 'pending'" class="group-section">
          <div class="group-header">
            <span class="group-title">待补正</span>
            <span class="group-count">{{ groupedData.status_groups['待补正']?.length || 0 }}</span>
          </div>
          <div v-if="groupedData.status_groups['待补正']?.length > 0">
            <div 
              v-for="order in groupedData.status_groups['待补正']" 
              :key="order.id"
              class="order-card status-pending"
              @click="viewDetail(order.id)"
            >
              <div class="order-card-title">{{ order.title }}</div>
              <div class="order-card-meta">
                <span>单号: {{ order.order_no }}</span>
                <span>客户: {{ order.client_name }}</span>
                <span>类型: {{ order.ad_type }}</span>
              </div>
              <div class="order-card-meta" style="margin-top: 4px;">
                <span style="color: #666;">证据: <span :title="order.evidence">{{ truncate(order.evidence, 30) || '暂无' }}</span></span>
              </div>
              <div v-if="order.anomaly_reason" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #f5222d;">异常: {{ truncate(order.anomaly_reason, 40) }}</span>
              </div>
              <div v-if="order.last_audit_action" class="order-card-meta" style="margin-top: 4px;">
                <span class="status-tag status-reviewing" style="font-size: 11px;">{{ order.last_audit_action }}</span>
                <span style="color: #999; font-size: 12px; margin-left: 4px;">{{ order.last_audit_operator }}</span>
              </div>
              <div v-if="order.last_audit_detail" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #666; font-size: 12px;">详情: {{ truncate(order.last_audit_detail, 35) }}</span>
              </div>
              <div v-if="order.last_audit_status_change" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #999; font-size: 12px;">状态: {{ order.last_audit_status_change }}</span>
              </div>
              <div v-if="order.last_audit_changed_fields" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #1890ff; font-size: 12px;">变更字段: {{ formatChangedFields(order.last_audit_changed_fields) }}</span>
              </div>
              <div class="order-card-tags">
                <span class="status-tag status-pending">待补正</span>
                <span 
                  class="status-tag"
                  :class="{
                    'urgency-normal': order.urgency_status === '正常',
                    'urgency-approaching': order.urgency_status === '临期',
                    'urgency-overdue': order.urgency_status === '逾期'
                  }"
                >
                  {{ order.urgency_status }}
                </span>
              </div>
            </div>
          </div>
          <div v-else class="empty-state">暂无待补正的审核单</div>
        </div>

        <div v-if="activeTab === 'all' || activeTab === 'reviewing'" class="group-section">
          <div class="group-header">
            <span class="group-title">复核中</span>
            <span class="group-count">{{ groupedData.status_groups['复核中']?.length || 0 }}</span>
          </div>
          <div v-if="groupedData.status_groups['复核中']?.length > 0">
            <div 
              v-for="order in groupedData.status_groups['复核中']" 
              :key="order.id"
              class="order-card status-reviewing"
              @click="viewDetail(order.id)"
            >
              <div class="order-card-title">{{ order.title }}</div>
              <div class="order-card-meta">
                <span>单号: {{ order.order_no }}</span>
                <span>客户: {{ order.client_name }}</span>
                <span>类型: {{ order.ad_type }}</span>
              </div>
              <div class="order-card-meta" style="margin-top: 4px;">
                <span style="color: #666;">证据: <span :title="order.evidence">{{ truncate(order.evidence, 30) || '暂无' }}</span></span>
              </div>
              <div v-if="order.anomaly_reason" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #f5222d;">异常: {{ truncate(order.anomaly_reason, 40) }}</span>
              </div>
              <div v-if="order.last_audit_action" class="order-card-meta" style="margin-top: 4px;">
                <span class="status-tag status-reviewing" style="font-size: 11px;">{{ order.last_audit_action }}</span>
                <span style="color: #999; font-size: 12px; margin-left: 4px;">{{ order.last_audit_operator }}</span>
              </div>
              <div v-if="order.last_audit_detail" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #666; font-size: 12px;">详情: {{ truncate(order.last_audit_detail, 35) }}</span>
              </div>
              <div v-if="order.last_audit_status_change" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #999; font-size: 12px;">状态: {{ order.last_audit_status_change }}</span>
              </div>
              <div v-if="order.last_audit_changed_fields" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #1890ff; font-size: 12px;">变更字段: {{ formatChangedFields(order.last_audit_changed_fields) }}</span>
              </div>
              <div class="order-card-tags">
                <span class="status-tag status-reviewing">复核中</span>
                <span 
                  class="status-tag"
                  :class="{
                    'urgency-normal': order.urgency_status === '正常',
                    'urgency-approaching': order.urgency_status === '临期',
                    'urgency-overdue': order.urgency_status === '逾期'
                  }"
                >
                  {{ order.urgency_status }}
                </span>
              </div>
            </div>
          </div>
          <div v-else class="empty-state">暂无复核中的审核单</div>
        </div>

        <div v-if="activeTab === 'all' || activeTab === 'completed'" class="group-section">
          <div class="group-header">
            <span class="group-title">办结</span>
            <span class="group-count">{{ groupedData.status_groups['办结']?.length || 0 }}</span>
          </div>
          <div v-if="groupedData.status_groups['办结']?.length > 0">
            <div 
              v-for="order in groupedData.status_groups['办结']" 
              :key="order.id"
              class="order-card status-completed"
              @click="viewDetail(order.id)"
            >
              <div class="order-card-title">{{ order.title }}</div>
              <div class="order-card-meta">
                <span>单号: {{ order.order_no }}</span>
                <span>客户: {{ order.client_name }}</span>
                <span>类型: {{ order.ad_type }}</span>
              </div>
              <div class="order-card-meta" style="margin-top: 4px;">
                <span style="color: #666;">证据: <span :title="order.evidence">{{ truncate(order.evidence, 30) || '暂无' }}</span></span>
              </div>
              <div v-if="order.anomaly_reason" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #f5222d;">异常: {{ truncate(order.anomaly_reason, 40) }}</span>
              </div>
              <div v-if="order.last_audit_action" class="order-card-meta" style="margin-top: 4px;">
                <span class="status-tag status-completed" style="font-size: 11px;">{{ order.last_audit_action }}</span>
                <span style="color: #999; font-size: 12px; margin-left: 4px;">{{ order.last_audit_operator }}</span>
              </div>
              <div v-if="order.last_audit_detail" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #666; font-size: 12px;">详情: {{ truncate(order.last_audit_detail, 35) }}</span>
              </div>
              <div v-if="order.last_audit_status_change" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #999; font-size: 12px;">状态: {{ order.last_audit_status_change }}</span>
              </div>
              <div v-if="order.last_audit_changed_fields" class="order-card-meta" style="margin-top: 2px;">
                <span style="color: #1890ff; font-size: 12px;">变更字段: {{ formatChangedFields(order.last_audit_changed_fields) }}</span>
              </div>
              <div class="order-card-tags">
                <span class="status-tag status-completed">办结</span>
                <span 
                  class="status-tag"
                  :class="{
                    'urgency-normal': order.urgency_status === '正常',
                    'urgency-approaching': order.urgency_status === '临期',
                    'urgency-overdue': order.urgency_status === '逾期'
                  }"
                >
                  {{ order.urgency_status }}
                </span>
              </div>
            </div>
          </div>
          <div v-else class="empty-state">暂无办结的审核单</div>
        </div>
      </div>

      <div v-else>
        <table>
          <thead>
            <tr>
              <th style="width: 40px;">
                <input type="checkbox" class="checkbox" @change="toggleSelectAll" :checked="isAllSelected" />
              </th>
              <th>单号</th>
              <th>标题</th>
              <th>客户名称</th>
              <th>广告类型</th>
              <th>状态</th>
              <th>紧急程度</th>
              <th>证据材料</th>
              <th>异常原因</th>
              <th>最近审计</th>
              <th>截止时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in orders" :key="order.id">
              <td>
                <input 
                  type="checkbox" 
                  class="checkbox"
                  :checked="selectedIds.includes(order.id)"
                  @change="toggleSelect(order.id)"
                />
              </td>
              <td>{{ order.order_no }}</td>
              <td>{{ order.title }}</td>
              <td>{{ order.client_name }}</td>
              <td>{{ order.ad_type }}</td>
              <td>
                <span 
                  class="status-tag"
                  :class="{
                    'status-pending': order.status === '待补正',
                    'status-reviewing': order.status === '复核中',
                    'status-completed': order.status === '办结'
                  }"
                >
                  {{ order.status }}
                </span>
              </td>
              <td>
                <span 
                  class="status-tag"
                  :class="{
                    'urgency-normal': order.urgency_status === '正常',
                    'urgency-approaching': order.urgency_status === '临期',
                    'urgency-overdue': order.urgency_status === '逾期'
                  }"
                >
                  {{ order.urgency_status }}
                </span>
              </td>
              <td style="max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" :title="order.evidence">
                {{ order.evidence || '-' }}
              </td>
              <td style="max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" :title="order.anomaly_reason">
                <span :style="{ color: order.anomaly_reason ? '#f5222d' : '' }">{{ order.anomaly_reason || '-' }}</span>
              </td>
              <td style="max-width: 220px; font-size: 12px;">
                <div v-if="order.last_audit_action">
                  <div>
                    <span class="status-tag status-reviewing" style="margin-right: 4px;">{{ order.last_audit_action }}</span>
                    <span style="color: #999;">{{ order.last_audit_operator }}</span>
                  </div>
                  <div style="color: #666; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" :title="order.last_audit_detail">详情: {{ order.last_audit_detail || '-' }}</div>
                  <div v-if="order.last_audit_status_change" style="color: #999; margin-top: 2px;">状态: {{ order.last_audit_status_change }}</div>
                  <div v-if="order.last_audit_changed_fields" style="color: #1890ff; margin-top: 2px;">变更: {{ formatChangedFields(order.last_audit_changed_fields) }}</div>
                </div>
                <span v-else style="color: #999;">-</span>
              </td>
              <td>{{ formatDate(order.deadline) }}</td>
              <td>
                <button class="btn btn-default btn-sm" @click="viewDetail(order.id)">查看</button>
                <button 
                  v-if="canEdit(order.status)"
                  class="btn btn-primary btn-sm" 
                  @click="editOrder(order)"
                >
                  编辑
                </button>
                <button 
                  v-if="canReturnCorrectionInList(order.status)"
                  class="btn btn-warning btn-sm"
                  @click="returnCorrectionInList(order)"
                >
                  退回补正
                </button>
              </td>
            </tr>
          </tbody>
        </table>

        <div v-if="orders.length === 0" class="empty-state">暂无数据</div>

        <div class="pagination">
          <button class="page-btn" :disabled="page <= 1" @click="page = 1; loadData()">首页</button>
          <button class="page-btn" :disabled="page <= 1" @click="page--; loadData()">上一页</button>
          <span style="padding: 0 12px;">第 {{ page }} 页 / 共 {{ totalPages }} 页</span>
          <button class="page-btn" :disabled="page >= totalPages" @click="page++; loadData()">下一页</button>
          <button class="page-btn" :disabled="page >= totalPages" @click="page = totalPages; loadData()">末页</button>
        </div>
      </div>

      <div style="margin-top: 16px; text-align: right;">
        <button class="btn btn-default btn-sm" @click="viewMode = viewMode === 'grouped' ? 'list' : 'grouped'">
          {{ viewMode === 'grouped' ? '切换到列表视图' : '切换到分组视图' }}
        </button>
      </div>
    </div>

    <div v-if="showCreateModal" class="modal-overlay" @click.self="showCreateModal = false">
      <div class="modal-content">
        <div class="modal-header">新建素材审核单</div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">标题 *</label>
            <input v-model="formData.title" class="form-input" placeholder="请输入标题" />
          </div>
          <div class="form-group">
            <label class="form-label">客户名称 *</label>
            <input v-model="formData.client_name" class="form-input" placeholder="请输入客户名称" />
          </div>
          <div class="form-group">
            <label class="form-label">广告类型 *</label>
            <select v-model="formData.ad_type" class="form-select">
              <option value="信息流广告">信息流广告</option>
              <option value="视频广告">视频广告</option>
              <option value="横幅广告">横幅广告</option>
              <option value="品牌广告">品牌广告</option>
              <option value="本地推广">本地推广</option>
              <option value="其他">其他</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">截止时间 *</label>
            <input v-model="formData.deadline" type="datetime-local" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">证据材料</label>
            <textarea v-model="formData.evidence" class="form-textarea" placeholder="请输入证据材料说明"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">异常原因</label>
            <textarea v-model="formData.anomaly_reason" class="form-textarea" placeholder="如有异常请说明"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showCreateModal = false">取消</button>
          <button class="btn btn-primary" @click="createOrder" :disabled="creating">
            {{ creating ? '创建中...' : '创建' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showEditModal" class="modal-overlay" @click.self="showEditModal = false">
      <div class="modal-content">
        <div class="modal-header">编辑素材审核单</div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">标题</label>
            <input v-model="editForm.title" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">客户名称</label>
            <input v-model="editForm.client_name" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">广告类型</label>
            <select v-model="editForm.ad_type" class="form-select">
              <option value="信息流广告">信息流广告</option>
              <option value="视频广告">视频广告</option>
              <option value="横幅广告">横幅广告</option>
              <option value="品牌广告">品牌广告</option>
              <option value="本地推广">本地推广</option>
              <option value="其他">其他</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">截止时间</label>
            <input v-model="editForm.deadline" type="datetime-local" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">证据材料</label>
            <textarea v-model="editForm.evidence" class="form-textarea"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">异常原因</label>
            <textarea v-model="editForm.anomaly_reason" class="form-textarea"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showEditModal = false">取消</button>
          <button class="btn btn-primary" @click="updateOrder" :disabled="updating">
            {{ updating ? '保存中...' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showBatchModal" class="modal-overlay" @click.self="closeBatchModal">
      <div class="modal-content">
        <div class="modal-header">{{ batchActionTitle }}</div>
        <div class="modal-body">
          <p style="margin-bottom: 16px;">已选择 {{ selectedIds.length }} 个审核单</p>
          <div class="form-group">
            <label class="form-label">证据材料</label>
            <textarea v-model="batchForm.evidence" class="form-textarea" placeholder="请输入证据材料说明"></textarea>
          </div>
          <div v-if="batchAction === 'correct' || batchAction === 'return'" class="form-group">
            <label class="form-label">{{ batchAction === 'return' ? '退回补正原因' : '异常原因' }}</label>
            <textarea v-model="batchForm.anomaly_reason" class="form-textarea" :placeholder="batchAction === 'return' ? '请输入退回补正原因' : '请输入异常原因'"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="closeBatchModal">取消</button>
          <button class="btn btn-primary" @click="executeBatch" :disabled="batchLoading">
            {{ batchLoading ? '处理中...' : '确认' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { user } = useAuth()
const { get, post, put } = useApi()

const activeTab = ref('all')
const keyword = ref('')
const urgencyFilter = ref('')
const page = ref(1)
const pageSize = ref(10)
const orders = ref<any[]>([])
const total = ref(0)
const viewMode = ref('grouped')
const groupedData = ref<any>({ status_groups: {}, urgency_groups: {}, all_orders: [] })

const statistics = ref({
  total: 0,
  pending_correction: 0,
  under_review: 0,
  completed: 0,
  normal: 0,
  approaching_deadline: 0,
  overdue: 0
})

const selectedIds = ref<number[]>([])

const showCreateModal = ref(false)
const showEditModal = ref(false)
const creating = ref(false)
const updating = ref(false)
const editingOrder = ref<any>(null)

const showBatchModal = ref(false)
const batchAction = ref('')
const batchLoading = ref(false)

const formData = ref({
  title: '',
  client_name: '',
  ad_type: '信息流广告',
  deadline: '',
  evidence: '',
  anomaly_reason: ''
})

const editForm = ref({
  title: '',
  client_name: '',
  ad_type: '',
  deadline: '',
  evidence: '',
  anomaly_reason: ''
})

const batchForm = ref({
  evidence: '',
  anomaly_reason: ''
})

const totalPages = computed(() => Math.ceil(total.value / pageSize.value) || 1)

const canCreate = computed(() => user.value?.role === '素材审核登记员')

const canBatchCorrect = computed(() => {
  if (user.value?.role !== '素材审核登记员') return false
  return selectedIds.value.length > 0
})

const canBatchProcess = computed(() => {
  if (user.value?.role !== '素材审核主管') return false
  return selectedIds.value.length > 0
})

const canBatchArchive = computed(() => {
  if (user.value?.role !== '广告代理公司复核负责人') return false
  return selectedIds.value.length > 0
})

const canBatchReturn = computed(() => {
  if (user.value?.role !== '素材审核主管') return false
  return selectedIds.value.length > 0
})

const batchActionTitle = computed(() => {
  switch (batchAction.value) {
    case 'correct': return '批量发起补正'
    case 'return': return '批量退回补正'
    case 'process': return '批量办理'
    case 'archive': return '批量归档'
    default: return '批量操作'
  }
})

const isAllSelected = computed(() => {
  if (orders.value.length === 0) return false
  return orders.value.every((o: any) => selectedIds.value.includes(o.id))
})

const loadStatistics = async () => {
  try {
    const data: any = await get('/api/statistics')
    statistics.value = data
  } catch (e) {
    console.error('加载统计数据失败', e)
  }
}

const loadData = async () => {
  let status = ''
  if (activeTab.value === 'pending') status = '待补正'
  else if (activeTab.value === 'reviewing') status = '复核中'
  else if (activeTab.value === 'completed') status = '办结'

  try {
    const data: any = await get('/api/orders', {
      status,
      urgency: urgencyFilter.value,
      keyword: keyword.value,
      page: page.value,
      page_size: pageSize.value
    })
    orders.value = data.items
    total.value = data.total
  } catch (e) {
    console.error('加载数据失败', e)
  }
}

const loadGroupedData = async () => {
  try {
    const data: any = await get('/api/orders/grouped')
    groupedData.value = data
  } catch (e) {
    console.error('加载分组数据失败', e)
  }
}

const refreshData = () => {
  loadStatistics()
  loadData()
  loadGroupedData()
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const truncate = (str: string, len: number) => {
  if (!str) return ''
  return str.length > len ? str.slice(0, len) + '...' : str
}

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

const viewDetail = (id: number) => {
  navigateTo(`/orders/${id}`)
}

const canEdit = (status: string) => {
  if (user.value?.role === '素材审核登记员') {
    return status === '复核中' || status === '待补正'
  }
  return false
}

const canReturnCorrectionInList = (status: string) => {
  return user.value?.role === '素材审核主管' && status === '复核中'
}

const returnCorrectionInList = async (order: any) => {
  const reason = prompt('请输入退回补正原因：')
  if (reason === null) return
  try {
    await post(`/api/orders/${order.id}/status`, {
      new_status: '待补正',
      evidence: order.evidence || '',
      anomaly_reason: reason,
      operator: user.value?.name,
      role: user.value?.role
    })
    refreshData()
  } catch (e: any) {
    alert(e.data?.detail || '退回补正失败')
  }
}

const editOrder = (order: any) => {
  editingOrder.value = order
  editForm.value = {
    title: order.title,
    client_name: order.client_name,
    ad_type: order.ad_type,
    deadline: new Date(order.deadline).toISOString().slice(0, 16),
    evidence: order.evidence || '',
    anomaly_reason: order.anomaly_reason || ''
  }
  showEditModal.value = true
}

const createOrder = async () => {
  if (!formData.value.title || !formData.value.client_name || !formData.value.deadline) {
    alert('请填写必填项')
    return
  }

  creating.value = true
  try {
    await post('/api/orders', {
      ...formData.value,
      deadline: new Date(formData.value.deadline).toISOString()
    })
    showCreateModal.value = false
    formData.value = {
      title: '',
      client_name: '',
      ad_type: '信息流广告',
      deadline: '',
      evidence: '',
      anomaly_reason: ''
    }
    refreshData()
  } catch (e: any) {
    alert(e.data?.detail || '创建失败')
  }
  creating.value = false
}

const updateOrder = async () => {
  if (!editingOrder.value) return

  updating.value = true
  try {
    await put(`/api/orders/${editingOrder.value.id}`, editForm.value, {
      operator: user.value?.name,
      role: user.value?.role
    })
    showEditModal.value = false
    refreshData()
  } catch (e: any) {
    alert(e.data?.detail || '更新失败')
  }
  updating.value = false
}

const toggleSelect = (id: number) => {
  const idx = selectedIds.value.indexOf(id)
  if (idx > -1) {
    selectedIds.value.splice(idx, 1)
  } else {
    selectedIds.value.push(id)
  }
}

const toggleSelectAll = () => {
  if (isAllSelected.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = orders.value.map((o: any) => o.id)
  }
}

const clearSelection = () => {
  selectedIds.value = []
}

const batchCorrect = () => {
  batchAction.value = 'correct'
  batchForm.value = { evidence: '', anomaly_reason: '' }
  showBatchModal.value = true
}

const batchReturn = () => {
  batchAction.value = 'return'
  batchForm.value = { evidence: '', anomaly_reason: '' }
  showBatchModal.value = true
}

const batchProcess = () => {
  batchAction.value = 'process'
  batchForm.value = { evidence: '', anomaly_reason: '' }
  showBatchModal.value = true
}

const batchArchive = () => {
  batchAction.value = 'archive'
  batchForm.value = { evidence: '', anomaly_reason: '' }
  showBatchModal.value = true
}

const closeBatchModal = () => {
  showBatchModal.value = false
  batchAction.value = ''
}

const executeBatch = async () => {
  let newStatus = ''
  switch (batchAction.value) {
    case 'correct': newStatus = '待补正'; break
    case 'return': newStatus = '待补正'; break
    case 'process': newStatus = '复核中'; break
    case 'archive': newStatus = '办结'; break
  }

  batchLoading.value = true
  try {
    const result: any = await post('/api/orders/batch-status', {
      order_ids: selectedIds.value,
      new_status: newStatus,
      evidence: batchForm.value.evidence,
      anomaly_reason: batchForm.value.anomaly_reason,
      operator: user.value?.name,
      role: user.value?.role
    })
    
    alert(`成功: ${result.success_count} 个，失败: ${result.failed_count} 个`)
    if (result.failed_count > 0 && result.failed?.length > 0) {
      console.log('失败详情:', result.failed)
    }
    
    closeBatchModal()
    clearSelection()
    refreshData()
  } catch (e: any) {
    alert(e.data?.detail || '批量操作失败')
  }
  batchLoading.value = false
}

definePageMeta({
  layout: 'default',
  middleware: ['auth']
})

watch(activeTab, () => {
  page.value = 1
  loadData()
  loadGroupedData()
})

onMounted(() => {
  refreshData()
})
</script>
