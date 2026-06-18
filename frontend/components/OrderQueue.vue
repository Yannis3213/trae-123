<template>
  <div class="queue-list">
    <div
      v-for="order in filteredOrders"
      :key="order.id"
      :class="itemClass(order)"
      class="queue-item"
      @click="$emit('select', order.id)"
    >
      <div class="queue-item-main">
        <div class="queue-item-row">
          <span class="queue-item-title" @click.stop="navigateToDetail(order.id)">{{ order.title }}</span>
          <StatusBadge :status="order.status" />
          <span v-if="order.exception_type" class="badge badge-exception">⚠ 异常</span>
        </div>
        <div class="queue-item-meta">
          <span>📍 {{ order.site_name }}</span>
          <span>👤 {{ order.current_handler_name }}（{{ order.current_handler_role }}）</span>
          <span :class="deadlineClass(order)">{{ deadlineText(order) }}</span>
        </div>
        <div class="evidence-summary" @click.stop>
          <EvidenceSummary
            type="evidence"
            :count="order.evidence_count || 0"
            :order-id="order.id"
            @open="onEvidenceOpen"
          />
          <EvidenceSummary
            type="materials"
            :count="order.material_count || 0"
            :order-id="order.id"
            @open="onEvidenceOpen"
          />
          <EvidenceSummary
            type="inventory"
            :count="order.inventory_count || 0"
            :order-id="order.id"
            @open="onEvidenceOpen"
          />
        </div>
      </div>
    </div>
    <div v-if="filteredOrders.length === 0" class="empty-state">
      <div class="empty-state-icon">📭</div>
      <div class="empty-state-text">暂无订单数据</div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Order {
  id: string
  title: string
  site_name: string
  status: string
  current_handler_name: string
  current_handler_role: string
  deadline: string
  exception_type?: string
  evidence_count?: number
  material_count?: number
  inventory_count?: number
}

const props = defineProps<{
  orders: Order[]
  activeGroup: string
}>()

const emit = defineEmits<{
  select: [orderId: string]
  changeGroup: [group: string]
  openEvidence: [type: string, orderId: string]
}>()

const filteredOrders = computed(() => {
  if (props.activeGroup === '全部') return props.orders
  if (props.activeGroup === '临期') return props.orders.filter(o => isUpcoming(o))
  if (props.activeGroup === '逾期') return props.orders.filter(o => isOverdue(o))
  return props.orders.filter(o => o.status === props.activeGroup)
})

const isOverdue = (order: Order) => {
  return new Date(order.deadline) < new Date() && order.status !== '已归档'
}

const isUpcoming = (order: Order) => {
  const dl = new Date(order.deadline)
  const now = new Date()
  const diff = dl.getTime() - now.getTime()
  return diff > 0 && diff <= 3 * 24 * 60 * 60 * 1000 && order.status !== '已归档'
}

const itemClass = (order: Order) => ({
  'queue-item-overdue': isOverdue(order),
  'queue-item-upcoming': isUpcoming(order) && !isOverdue(order)
})

const deadlineText = (order: Order) => {
  const dl = new Date(order.deadline)
  const now = new Date()
  const diff = dl.getTime() - now.getTime()
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000))
  if (order.status === '已归档') return `截止: ${formatDate(order.deadline)}`
  if (diff < 0) return `截止: ${formatDate(order.deadline)} (逾期${Math.abs(days)}天)`
  if (days <= 3) return `截止: ${formatDate(order.deadline)} (临期${days}天)`
  return `截止: ${formatDate(order.deadline)} (${days}天)`
}

const deadlineClass = (order: Order) => {
  if (isOverdue(order)) return 'countdown-overdue'
  if (isUpcoming(order)) return 'countdown-upcoming'
  return ''
}

const formatDate = (d: string) => {
  return new Date(d).toLocaleDateString('zh-CN')
}

const navigateToDetail = (id: string) => {
  navigateTo(`/orders/${id}`)
}

const onEvidenceOpen = (type: string, orderId: string) => {
  emit('openEvidence', type, orderId)
}
</script>

<style scoped>
.queue-item-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.queue-item-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.queue-item-meta {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}
</style>
