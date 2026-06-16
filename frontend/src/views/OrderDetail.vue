<template>
  <div class="order-detail">
    <div class="detail-header">
      <div class="header-left">
        <button class="btn btn-sm" @click="goBack">← 返回列表</button>
        <h2 class="order-no">{{ order?.order_no }}</h2>
        <span :class="['tag', 'tag-' + order?.status]">{{ order?.status_label }}</span>
        <span :class="['tag', 'tag-' + order?.warning_level]">{{ order?.warning_level_label }}</span>
      </div>
      <div class="header-right">
        <button class="btn btn-sm" @click="refresh">刷新</button>
        <button 
          v-if="canReturn" 
          class="btn btn-sm btn-danger" 
          @click="showReturnModal = true"
        >退回</button>
        <button 
          v-if="order?.status === 'returned'" 
          class="btn btn-sm btn-primary" 
          @click="showResubmitModal = true"
        >重新提交</button>
      </div>
    </div>

    <div class="detail-grid">
      <div class="main-col">
        <div class="card info-card">
          <h3 class="section-title">基本信息</h3>
          <div class="info-grid">
            <div class="info-item">
              <label>客户名称</label>
              <span>{{ order?.customer_name }}</span>
            </div>
            <div class="info-item">
              <label>责任人</label>
              <span>{{ order?.responsible_person }}</span>
            </div>
            <div class="info-item">
              <label>当前环节</label>
              <span :class="['tag', 'tag-stage-' + stageClass(order?.current_stage)]">
                {{ order?.current_stage_label }}
              </span>
            </div>
            <div class="info-item">
              <label>截止时间</label>
              <span :class="{ 'text-danger': order?.warning_level === 'overdue' }">
                {{ order?.deadline }}
              </span>
            </div>
            <div class="info-item">
              <label>商品总数</label>
              <span>{{ order?.total_quantity }} 件</span>
            </div>
            <div class="info-item">
              <label>总金额</label>
              <span>¥{{ order?.total_amount?.toFixed(2) }}</span>
            </div>
          </div>
          <div v-if="order?.exception_reason" class="exception-box">
            <div class="exception-label">异常说明</div>
            <div class="exception-text">{{ order.exception_reason }}</div>
          </div>
          <div v-if="order?.return_reason" class="return-box">
            <div class="return-label">退回原因（{{ order.return_operator }}）</div>
            <div class="return-text">{{ order.return_reason }}</div>
          </div>
        </div>

        <div class="card">
          <h3 class="section-title">商品明细</h3>
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>商品名称</th>
                <th class="num">计划数量</th>
                <th class="num">拣货数量</th>
                <th class="num">复核数量</th>
                <th class="num">单价</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in order?.items" :key="item.id">
                <td>{{ item.sku }}</td>
                <td>{{ item.product_name }}</td>
                <td class="num">{{ item.quantity }}</td>
                <td class="num">
                  <span :class="{ 'text-warn': item.picked_quantity < item.quantity }">
                    {{ item.picked_quantity }}
                  </span>
                </td>
                <td class="num">
                  <span :class="{ 'text-warn': item.reviewed_quantity < item.quantity }">
                    {{ item.reviewed_quantity }}
                  </span>
                </td>
                <td class="num">¥{{ item.unit_price.toFixed(2) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="stages-card">
          <div class="stages-title">处理环节</div>
          <div class="stages-flow">
            <div 
              v-for="(stage, idx) in stages" 
              :key="stage.key"
              :class="['stage-node', { active: isStageActive(stage.key), done: isStageDone(stage.key) }]"
            >
              <div class="stage-icon">{{ idx + 1 }}</div>
              <div class="stage-name">{{ stage.label }}</div>
              <div class="stage-status">
                <span v-if="isStageDone(stage.key)" class="status-done">已完成</span>
                <span v-else-if="isStageActive(stage.key)" class="status-active">进行中</span>
                <span v-else class="status-pending">待处理</span>
              </div>
            </div>
          </div>
        </div>

        <div class="card operation-card" v-if="showOperationCard">
          <div class="tabs">
            <div 
              v-for="tab in availableOpTabs" 
              :key="tab.key"
              :class="['tab', { active: activeOpTab === tab.key }]"
              @click="activeOpTab = tab.key"
            >
              {{ tab.label }}
            </div>
          </div>
          <div class="tab-content">
            <div v-if="activeOpTab === 'picking'">
              <h4>拣货操作</h4>
              <p class="op-desc">核对商品数量，录入拣货结果，上传拣货凭证</p>
              
              <table class="op-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>商品名称</th>
                    <th class="num">计划数</th>
                    <th class="num">拣货数</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in pickingItems" :key="item.id">
                    <td>{{ item.sku }}</td>
                    <td>{{ item.product_name }}</td>
                    <td class="num">{{ item.quantity }}</td>
                    <td class="num">
                      <input type="number" v-model.number="item.picked_quantity" :min="0" class="qty-input" />
                    </td>
                  </tr>
                </tbody>
              </table>

              <div class="form-item">
                <label>证据类型</label>
                <select v-model="pickingForm.evidence_type">
                  <option value="拣货单">拣货单</option>
                  <option value="PDA扫码记录">PDA扫码记录</option>
                  <option value="拍照凭证">拍照凭证</option>
                </select>
              </div>
              <div class="form-item">
                <label>证据内容</label>
                <textarea v-model="pickingForm.evidence_value" placeholder="请输入拣货凭证信息"></textarea>
              </div>
              <div class="form-item">
                <label>异常原因（如有）</label>
                <textarea v-model="pickingForm.exception_reason" placeholder="如有缺件、破损等异常，请在此说明"></textarea>
              </div>
              <div class="form-item">
                <label>备注</label>
                <textarea v-model="pickingForm.remark" placeholder="选填"></textarea>
              </div>

              <button class="btn btn-primary" @click="submitPicking" :disabled="submitting">
                {{ submitting ? '提交中...' : '提交拣货' }}
              </button>
            </div>

            <div v-if="activeOpTab === 'review'">
              <h4>复核打包操作</h4>
              <p class="op-desc">二次核对商品，确保数量和质量无误后打包</p>
              
              <table class="op-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>商品名称</th>
                    <th class="num">拣货数</th>
                    <th class="num">复核数</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in reviewItems" :key="item.id">
                    <td>{{ item.sku }}</td>
                    <td>{{ item.product_name }}</td>
                    <td class="num">{{ item.picked_quantity }}</td>
                    <td class="num">
                      <input type="number" v-model.number="item.reviewed_quantity" :min="0" class="qty-input" />
                    </td>
                  </tr>
                </tbody>
              </table>

              <div class="form-item">
                <label>证据类型</label>
                <select v-model="reviewForm.evidence_type">
                  <option value="复核单">复核单</option>
                  <option value="称重记录">称重记录</option>
                  <option value="打包照片">打包照片</option>
                </select>
              </div>
              <div class="form-item">
                <label>证据内容</label>
                <textarea v-model="reviewForm.evidence_value" placeholder="请输入复核凭证信息"></textarea>
              </div>
              <div class="form-item">
                <label>异常原因（如有）</label>
                <textarea v-model="reviewForm.exception_reason" placeholder="如有数量差异、破损等异常，请在此说明"></textarea>
              </div>
              <div class="form-item">
                <label>备注</label>
                <textarea v-model="reviewForm.remark" placeholder="选填"></textarea>
              </div>

              <button class="btn btn-primary" @click="submitReview" :disabled="submitting || !order?.is_picking_done">
                {{ submitting ? '提交中...' : '提交复核' }}
              </button>
              <span v-if="!order?.is_picking_done" class="tip-text">请先完成拣货</span>
            </div>

            <div v-if="activeOpTab === 'handover'">
              <h4>出库交接操作</h4>
              <p class="op-desc">与配送员交接出库，上传交接凭证</p>
              
              <div class="handover-summary">
                <div class="summary-item">
                  <span>商品总数：</span>
                  <strong>{{ order?.total_quantity }} 件</strong>
                </div>
                <div class="summary-item">
                  <span>SKU 数量：</span>
                  <strong>{{ order?.items?.length }} 个</strong>
                </div>
                <div class="summary-item">
                  <span>复核状态：</span>
                  <strong :class="{ 'text-success': order?.is_review_done, 'text-warn': !order?.is_review_done }">
                    {{ order?.is_review_done ? '已完成' : '未完成' }}
                  </strong>
                </div>
              </div>

              <div class="form-item">
                <label>证据类型</label>
                <select v-model="handoverForm.evidence_type">
                  <option value="交接单">交接单</option>
                  <option value="签收单">签收单</option>
                  <option value="配送单号">配送单号</option>
                </select>
              </div>
              <div class="form-item">
                <label>证据内容</label>
                <textarea v-model="handoverForm.evidence_value" placeholder="请输入交接凭证信息"></textarea>
              </div>
              <div class="form-item">
                <label>异常原因（如有）</label>
                <textarea v-model="handoverForm.exception_reason" placeholder="如有异常，请在此说明"></textarea>
              </div>
              <div class="form-item">
                <label>备注</label>
                <textarea v-model="handoverForm.remark" placeholder="选填"></textarea>
              </div>

              <button class="btn btn-primary" @click="submitHandover" :disabled="submitting || !order?.is_review_done">
                {{ submitting ? '提交中...' : '确认出库交接' }}
              </button>
              <span v-if="!order?.is_review_done" class="tip-text">请先完成复核</span>
            </div>
          </div>
        </div>

        <div class="card" v-if="order?.status === 'returned'">
          <h3 class="section-title">单据状态</h3>
          <div class="returned-notice">
            <div class="notice-icon">⚠</div>
            <div class="notice-content">
              <p><strong>当前状态：已退回</strong></p>
              <p>退回原因：{{ order.return_reason }}</p>
              <p>退回人：{{ order.return_operator }}</p>
              <p style="margin-top: 10px;">请根据退回原因补正后，点击「重新提交」继续流程。</p>
            </div>
          </div>
        </div>
      </div>

      <div class="side-col">
        <div class="card">
          <h3 class="section-title">证据记录</h3>
          <div class="evidence-list">
            <div v-if="order?.evidences?.length === 0" class="empty-list">暂无证据</div>
            <div v-for="e in order?.evidences" :key="e.id" class="evidence-item">
              <div class="evidence-header">
                <span :class="['tag', 'tag-stage-' + stageClass(e.stage)]">{{ e.stage_label }}</span>
                <span class="evidence-type">{{ e.evidence_type }}</span>
              </div>
              <div class="evidence-value">{{ e.evidence_value }}</div>
              <div class="evidence-meta">
                <span>{{ e.operator }}</span>
                <span>{{ e.created_at }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="section-title">审计轨迹</h3>
          <div class="timeline">
            <div v-if="order?.status_logs?.length === 0" class="empty-list">暂无状态变更</div>
            <div v-for="log in order?.status_logs" :key="log.id" class="timeline-item">
              <div class="timeline-dot"></div>
              <div class="timeline-content">
                <div class="timeline-header">
                  <span :class="['tag', 'tag-' + log.to_status]">{{ log.to_status_label }}</span>
                </div>
                <div class="timeline-desc" v-if="log.from_status">
                  从 {{ log.from_status_label }} → {{ log.to_status_label }}
                </div>
                <div class="timeline-desc" v-if="log.to_stage">
                  环节：{{ log.to_stage_label }}
                </div>
                <div class="timeline-remark" v-if="log.remark">{{ log.remark }}</div>
                <div class="timeline-meta">
                  <span>{{ log.operator }}（{{ log.operator_role_label }}）</span>
                  <span>{{ log.created_at }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="section-title">操作记录</h3>
          <div class="op-log-list">
            <div v-if="order?.operation_logs?.length === 0" class="empty-list">暂无操作记录</div>
            <div v-for="log in order?.operation_logs" :key="log.id" class="op-log-item">
              <div class="op-log-header">
                <span :class="['tag', 'tag-stage-' + stageClass(log.stage)]">{{ log.stage_label }}</span>
                <span class="op-action">{{ log.action }}</span>
              </div>
              <div class="op-log-detail" v-if="log.detail">{{ log.detail }}</div>
              <div class="op-log-meta">
                <span>{{ log.operator }}（{{ log.operator_role_label }}）</span>
                <span>{{ log.created_at }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="modal-mask" v-if="showReturnModal" @click.self="showReturnModal = false">
      <div class="modal-box">
        <div class="modal-header">退回出库单</div>
        <div class="modal-body">
          <div class="form-item">
            <label>退回环节</label>
            <select v-model="returnForm.current_stage">
              <option value="picking">拣货任务</option>
              <option value="review_packing">复核打包</option>
              <option value="outbound_handover">出库交接</option>
            </select>
          </div>
          <div class="form-item">
            <label>退回原因</label>
            <textarea v-model="returnForm.return_reason" placeholder="请详细说明退回原因"></textarea>
          </div>
          <div class="form-item">
            <label>异常说明（可选）</label>
            <textarea v-model="returnForm.exception_reason" placeholder="请说明异常情况，将写入异常原因字段"></textarea>
          </div>
          <div class="form-item">
            <label>证据类型（可选）</label>
            <select v-model="returnForm.evidence_type">
              <option value="">无</option>
              <option value="异常照片">异常照片</option>
              <option value="质检报告">质检报告</option>
              <option value="客户反馈">客户反馈</option>
              <option value="其他">其他</option>
            </select>
          </div>
          <div class="form-item" v-if="returnForm.evidence_type">
            <label>证据内容</label>
            <textarea v-model="returnForm.evidence_value" placeholder="请输入证据内容"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" @click="showReturnModal = false">取消</button>
          <button class="btn btn-danger" @click="confirmReturn">确认退回</button>
        </div>
      </div>
    </div>

    <div class="modal-mask" v-if="showResubmitModal" @click.self="showResubmitModal = false">
      <div class="modal-box">
        <div class="modal-header">重新提交</div>
        <div class="modal-body">
          <p style="margin-bottom: 12px; color: #6b7280;">确认将此单据重新提交？请填写补正说明。</p>
          <div class="form-item">
            <label>补正说明</label>
            <textarea v-model="resubmitForm.remark" placeholder="请说明补正情况"></textarea>
          </div>
          <div class="form-item">
            <label>异常说明（可选）</label>
            <textarea v-model="resubmitForm.exception_reason" placeholder="如有残留异常，请在此说明"></textarea>
          </div>
          <div class="form-item">
            <label>证据类型（可选）</label>
            <select v-model="resubmitForm.evidence_type">
              <option value="">无</option>
              <option value="补正凭证">补正凭证</option>
              <option value="补货记录">补货记录</option>
              <option value="整改说明">整改说明</option>
              <option value="其他">其他</option>
            </select>
          </div>
          <div class="form-item" v-if="resubmitForm.evidence_type">
            <label>证据内容</label>
            <textarea v-model="resubmitForm.evidence_value" placeholder="请输入证据内容"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" @click="showResubmitModal = false">取消</button>
          <button class="btn btn-primary" @click="confirmResubmit">确认提交</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, inject, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { orderApi } from '../api'

const route = useRoute()
const router = useRouter()
const currentUser = inject('currentUser')

const order = ref(null)
const submitting = ref(false)
const showReturnModal = ref(false)
const showResubmitModal = ref(false)
const activeOpTab = ref('picking')

const pickingForm = reactive({
  evidence_type: '拣货单',
  evidence_value: '',
  exception_reason: '',
  remark: '',
})

const reviewForm = reactive({
  evidence_type: '复核单',
  evidence_value: '',
  exception_reason: '',
  remark: '',
})

const handoverForm = reactive({
  evidence_type: '交接单',
  evidence_value: '',
  exception_reason: '',
  remark: '',
})

const returnForm = reactive({
  return_reason: '',
  current_stage: 'picking',
  exception_reason: '',
  evidence_type: '',
  evidence_value: '',
})

const resubmitForm = reactive({
  remark: '',
  exception_reason: '',
  evidence_type: '',
  evidence_value: '',
})

const pickingItems = ref([])
const reviewItems = ref([])

const stages = [
  { key: 'picking', label: '拣货任务' },
  { key: 'review', label: '复核打包' },
  { key: 'handover', label: '出库交接' },
]

const opTabs = [
  { key: 'picking', label: '拣货任务', stage: 'picking', role: 'warehouse_keeper' },
  { key: 'review', label: '复核打包', stage: 'review_packing', role: 'warehouse_keeper' },
  { key: 'handover', label: '出库交接', stage: 'outbound_handover', role: 'warehouse_keeper' },
]

const stageClass = (stage) => {
  const map = {
    picking: 'picking',
    review_packing: 'review',
    outbound_handover: 'handover',
  }
  return map[stage] || 'picking'
}

const showOperationCard = computed(() => {
  if (!order.value) return false
  if (!currentUser.value) return false
  const status = order.value.status
  if (status === 'returned') return false
  return availableOpTabs.value.length > 0
})

const availableOpTabs = computed(() => {
  if (!order.value || !currentUser.value) return []
  const role = currentUser.value.role
  const currentStage = order.value.current_stage
  const isPickingDone = order.value.is_picking_done
  const isReviewDone = order.value.is_review_done
  const isHandoverDone = order.value.is_handover_done

  return opTabs.filter(tab => {
    if (tab.role !== role) return false

    if (tab.key === 'picking') {
      return currentStage === 'picking' && !isPickingDone
    }
    if (tab.key === 'review') {
      if (!isPickingDone) return false
      return currentStage === 'review_packing' && !isReviewDone
    }
    if (tab.key === 'handover') {
      if (!isReviewDone) return false
      return currentStage === 'outbound_handover' && !isHandoverDone
    }
    return false
  })
})

const canReturn = computed(() => {
  if (!order.value) return false
  if (!currentUser.value) return false
  const role = currentUser.value.role
  const status = order.value.status
  const currentStage = order.value.current_stage

  if (status === 'returned') return false
  if (role === 'warehouse_supervisor') {
    return currentStage !== 'outbound_handover'
  }
  if (role === 'operation_manager') {
    return true
  }
  return false
})

const canResubmit = computed(() => {
  if (!order.value) return false
  if (!currentUser.value) return false
  const role = currentUser.value.role
  const status = order.value.status
  return status === 'returned' && role === 'warehouse_keeper'
})

const isStageActive = (key) => {
  if (!order.value) return false
  const stageMap = {
    picking: 'picking',
    review: 'review_packing',
    handover: 'outbound_handover',
  }
  return order.value.current_stage === stageMap[key]
}

const isStageDone = (key) => {
  if (!order.value) return false
  if (key === 'picking') return order.value.is_picking_done
  if (key === 'review') return order.value.is_review_done
  if (key === 'handover') return order.value.is_handover_done
  return false
}

const loadDetail = async () => {
  try {
    const id = route.params.id
    order.value = await orderApi.detail(id)

    pickingItems.value = order.value.items.map(i => ({
      id: i.id,
      sku: i.sku,
      product_name: i.product_name,
      quantity: i.quantity,
      picked_quantity: i.picked_quantity || i.quantity,
    }))

    reviewItems.value = order.value.items.map(i => ({
      id: i.id,
      sku: i.sku,
      product_name: i.product_name,
      picked_quantity: i.picked_quantity,
      reviewed_quantity: i.reviewed_quantity || i.picked_quantity,
    }))

    if (route.query.action === 'operate') {
      if (order.value.current_stage === 'picking') activeOpTab.value = 'picking'
      else if (order.value.current_stage === 'review_packing') activeOpTab.value = 'review'
      else if (order.value.current_stage === 'outbound_handover') activeOpTab.value = 'handover'
    }

    if (availableOpTabs.value.length > 0 && !availableOpTabs.value.find(t => t.key === activeOpTab.value)) {
      activeOpTab.value = availableOpTabs.value[0].key
    }
  } catch (e) {
    console.error('加载详情失败', e)
  }
}

const refresh = () => {
  loadDetail()
}

const goBack = () => {
  router.push('/orders')
}

const submitPicking = async () => {
  if (!pickingForm.evidence_value.trim()) {
    alert('请输入证据内容')
    return
  }
  submitting.value = true
  try {
    const operator = currentUser.value?.username || 'warehouse_keeper_01'
    const res = await orderApi.submitPicking(order.value.id, {
      operator,
      items: pickingItems.value.map(i => ({ id: i.id, picked_quantity: i.picked_quantity })),
      evidence_type: pickingForm.evidence_type,
      evidence_value: pickingForm.evidence_value,
      exception_reason: pickingForm.exception_reason,
      remark: pickingForm.remark,
    })
    if (res.success) {
      alert('拣货提交成功')
      pickingForm.evidence_value = ''
      pickingForm.exception_reason = ''
      pickingForm.remark = ''
      refresh()
    } else {
      alert(res.message || '提交失败')
    }
  } catch (e) {
    console.error('提交失败', e)
    alert('提交失败')
  } finally {
    submitting.value = false
  }
}

const submitReview = async () => {
  if (!reviewForm.evidence_value.trim()) {
    alert('请输入证据内容')
    return
  }
  submitting.value = true
  try {
    const operator = currentUser.value?.username || 'warehouse_keeper_01'
    const res = await orderApi.submitReview(order.value.id, {
      operator,
      items: reviewItems.value.map(i => ({ id: i.id, reviewed_quantity: i.reviewed_quantity })),
      evidence_type: reviewForm.evidence_type,
      evidence_value: reviewForm.evidence_value,
      exception_reason: reviewForm.exception_reason,
      remark: reviewForm.remark,
    })
    if (res.success) {
      alert('复核提交成功')
      reviewForm.evidence_value = ''
      reviewForm.exception_reason = ''
      reviewForm.remark = ''
      refresh()
    } else {
      alert(res.message || '提交失败')
    }
  } catch (e) {
    console.error('提交失败', e)
    alert('提交失败')
  } finally {
    submitting.value = false
  }
}

const submitHandover = async () => {
  if (!handoverForm.evidence_value.trim()) {
    alert('请输入证据内容')
    return
  }
  submitting.value = true
  try {
    const operator = currentUser.value?.username || 'warehouse_keeper_01'
    const res = await orderApi.submitHandover(order.value.id, {
      operator,
      evidence_type: handoverForm.evidence_type,
      evidence_value: handoverForm.evidence_value,
      exception_reason: handoverForm.exception_reason,
      remark: handoverForm.remark,
    })
    if (res.success) {
      alert('出库交接成功')
      handoverForm.evidence_value = ''
      handoverForm.exception_reason = ''
      handoverForm.remark = ''
      refresh()
    } else {
      alert(res.message || '提交失败')
    }
  } catch (e) {
    console.error('提交失败', e)
    alert('提交失败')
  } finally {
    submitting.value = false
  }
}

const confirmReturn = async () => {
  if (!returnForm.return_reason.trim()) {
    alert('请输入退回原因')
    return
  }
  if (returnForm.evidence_type && !returnForm.evidence_value.trim()) {
    alert('请输入证据内容')
    return
  }
  try {
    const operator = currentUser.value?.username || 'supervisor_01'
    const res = await orderApi.returnOrder(order.value.id, {
      operator,
      return_reason: returnForm.return_reason,
      current_stage: returnForm.current_stage,
      exception_reason: returnForm.exception_reason,
      evidence_type: returnForm.evidence_type,
      evidence_value: returnForm.evidence_value,
    })
    if (res.success) {
      showReturnModal.value = false
      returnForm.return_reason = ''
      returnForm.exception_reason = ''
      returnForm.evidence_type = ''
      returnForm.evidence_value = ''
      alert('退回成功')
      refresh()
    } else {
      alert(res.message || '退回失败')
    }
  } catch (e) {
    console.error('退回失败', e)
    alert('退回失败')
  }
}

const confirmResubmit = async () => {
  if (!resubmitForm.remark.trim()) {
    alert('请输入补正说明')
    return
  }
  if (resubmitForm.evidence_type && !resubmitForm.evidence_value.trim()) {
    alert('请输入证据内容')
    return
  }
  try {
    const operator = currentUser.value?.username || 'warehouse_keeper_01'
    const res = await orderApi.resubmit(order.value.id, {
      operator,
      remark: resubmitForm.remark,
      exception_reason: resubmitForm.exception_reason,
      evidence_type: resubmitForm.evidence_type,
      evidence_value: resubmitForm.evidence_value,
    })
    if (res.success) {
      showResubmitModal.value = false
      resubmitForm.remark = ''
      resubmitForm.exception_reason = ''
      resubmitForm.evidence_type = ''
      resubmitForm.evidence_value = ''
      alert('重新提交成功')
      refresh()
    } else {
      alert(res.message || '提交失败')
    }
  } catch (e) {
    console.error('提交失败', e)
    alert('提交失败')
  }
}

watch(() => currentUser.value, () => {
  if (order.value) {
    refresh()
  }
}, { deep: true })

onMounted(() => {
  loadDetail()
})
</script>

<style scoped>
.order-detail {
  max-width: 1400px;
  margin: 0 auto;
}

.detail-header {
  background: #fff;
  border-radius: 8px;
  padding: 16px 20px;
  margin-bottom: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.order-no {
  font-size: 18px;
  font-weight: 600;
  margin: 0;
}

.header-right {
  display: flex;
  gap: 8px;
}

.detail-grid {
  display: grid;
  grid-template-columns: 1fr 380px;
  gap: 16px;
}

.main-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.side-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-item label {
  font-size: 12px;
  color: #9ca3af;
}

.info-item > span {
  font-size: 14px;
  font-weight: 500;
}

.exception-box {
  margin-top: 12px;
  padding: 12px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 6px;
}

.exception-label {
  font-size: 12px;
  color: #d97706;
  font-weight: 600;
  margin-bottom: 4px;
}

.exception-text {
  font-size: 13px;
  color: #92400e;
}

.return-box {
  margin-top: 12px;
  padding: 12px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.return-label {
  font-size: 12px;
  color: #dc2626;
  font-weight: 600;
  margin-bottom: 4px;
}

.return-text {
  font-size: 13px;
  color: #991b1b;
}

.num {
  text-align: right;
}

.text-warn {
  color: #f59e0b;
  font-weight: 600;
}

.text-danger {
  color: #dc2626;
  font-weight: 600;
}

.text-success {
  color: #059669;
}

.stages-card {
  background: #fff;
  border-radius: 8px;
  padding: 20px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}

.stages-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 16px;
  padding-left: 8px;
  border-left: 3px solid #2563eb;
}

.stages-flow {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.stage-node {
  flex: 1;
  text-align: center;
  position: relative;
}

.stage-node:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 18px;
  left: 60%;
  right: -40%;
  height: 2px;
  background: #e5e7eb;
}

.stage-node.done:not(:last-child)::after {
  background: #059669;
}

.stage-icon {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #e5e7eb;
  color: #9ca3af;
  line-height: 36px;
  margin: 0 auto 8px;
  font-weight: 600;
  position: relative;
  z-index: 1;
}

.stage-node.active .stage-icon {
  background: #2563eb;
  color: #fff;
}

.stage-node.done .stage-icon {
  background: #059669;
  color: #fff;
}

.stage-name {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 4px;
}

.stage-status {
  font-size: 12px;
  color: #9ca3af;
}

.status-done { color: #059669; }
.status-active { color: #2563eb; }

.operation-card .tabs {
  display: flex;
  border-bottom: 2px solid #e5e7eb;
  margin-bottom: 16px;
}

.tab {
  padding: 10px 20px;
  cursor: pointer;
  font-weight: 500;
  color: #6b7280;
  border-bottom: 2px solid transparent;
  margin-bottom: -2px;
}

.tab.active {
  color: #2563eb;
  border-bottom-color: #2563eb;
}

.tab-content h4 {
  font-size: 15px;
  margin-bottom: 6px;
}

.op-desc {
  font-size: 13px;
  color: #6b7280;
  margin-bottom: 16px;
}

.op-table {
  margin-bottom: 16px;
}

.qty-input {
  width: 80px;
  padding: 4px 8px;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  text-align: right;
}

.tip-text {
  margin-left: 10px;
  font-size: 12px;
  color: #f59e0b;
}

.handover-summary {
  background: #f9fafb;
  border-radius: 6px;
  padding: 16px;
  margin-bottom: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.summary-item {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
}

.returned-notice {
  display: flex;
  gap: 12px;
  padding: 16px;
  background: #fef2f2;
  border-radius: 6px;
  border: 1px solid #fecaca;
}

.notice-icon {
  font-size: 28px;
}

.notice-content p {
  margin-bottom: 4px;
  font-size: 13px;
  color: #991b1b;
}

.empty-list {
  padding: 20px;
  text-align: center;
  color: #9ca3af;
  font-size: 13px;
}

.evidence-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.evidence-item {
  padding: 10px;
  background: #f9fafb;
  border-radius: 6px;
}

.evidence-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.evidence-type {
  font-size: 12px;
  color: #6b7280;
}

.evidence-value {
  font-size: 13px;
  color: #374151;
  margin-bottom: 6px;
  word-break: break-all;
}

.evidence-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #9ca3af;
}

.timeline {
  position: relative;
  padding-left: 20px;
}

.timeline-item {
  position: relative;
  padding-bottom: 16px;
}

.timeline-item:not(:last-child)::before {
  content: '';
  position: absolute;
  left: -15px;
  top: 8px;
  bottom: 0;
  width: 2px;
  background: #e5e7eb;
}

.timeline-dot {
  position: absolute;
  left: -18px;
  top: 4px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #2563eb;
}

.timeline-content {
  font-size: 13px;
}

.timeline-header {
  margin-bottom: 4px;
}

.timeline-desc {
  color: #6b7280;
  font-size: 12px;
  margin-bottom: 2px;
}

.timeline-remark {
  background: #f3f4f6;
  padding: 6px 8px;
  border-radius: 4px;
  margin: 4px 0;
  font-size: 12px;
  color: #374151;
}

.timeline-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #9ca3af;
  margin-top: 4px;
}

.op-log-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.op-log-item {
  padding: 10px;
  background: #f9fafb;
  border-radius: 6px;
}

.op-log-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.op-action {
  font-weight: 600;
  font-size: 13px;
}

.op-log-detail {
  font-size: 12px;
  color: #6b7280;
  margin-bottom: 4px;
}

.op-log-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #9ca3af;
}
</style>
