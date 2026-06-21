<template>
  <NuxtLayout>
    <div class="max-w-4xl mx-auto">
      <div class="flex items-center gap-2 mb-6">
        <button @click="goBack" class="text-sm text-gray-500 hover:text-primary transition-colors">&larr; 返回列表</button>
        <span class="text-gray-300">/</span>
        <span class="text-sm text-gray-500">订单详情</span>
      </div>

      <div v-if="order" class="space-y-6">
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h2 class="font-serif text-xl text-primary">{{ order.order_no }}</h2>
              <p class="text-sm text-gray-500 mt-1">{{ order.product_name }}</p>
            </div>
            <div class="flex items-center gap-2">
              <StatusBadge :status="order.status" />
              <ExceptionBadge v-if="order.exception_reason" :reason="order.exception_reason" />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-4 text-sm">
            <div><span class="text-gray-400">社区</span><div class="mt-1">{{ order.community_name }}</div></div>
            <div><span class="text-gray-400">团长</span><div class="mt-1">{{ order.leader_name }}</div></div>
            <div><span class="text-gray-400">团长电话</span><div class="mt-1">{{ order.leader_phone }}</div></div>
            <div><span class="text-gray-400">数量</span><div class="mt-1">{{ order.quantity }}</div></div>
            <div><span class="text-gray-400">单价</span><div class="mt-1">¥{{ order.unit_price.toFixed(2) }}</div></div>
            <div><span class="text-gray-400">总金额</span><div class="mt-1 font-mono text-accent font-medium">¥{{ order.total_amount.toFixed(2) }}</div></div>
          </div>
          <p class="text-xs text-gray-400 mt-4 pt-3 border-t border-gray-50">以上为团购订单原始登记记录</p>
        </div>

        <div v-if="order.corrections && order.corrections.length > 0" class="bg-white rounded-xl shadow-sm border border-amber-200 p-6">
          <div class="flex items-center gap-2 mb-4">
            <h3 class="font-serif text-lg text-amber-800">补录记录</h3>
            <span class="px-2 py-0.5 bg-amber-100 text-amber-700 rounded text-xs">{{ order.corrections.length }} 条补录</span>
          </div>
          <p class="text-xs text-gray-500 mb-4">补录记录不会覆盖原记录，以下为登记员补正提交的更正内容，原记录保留在上</p>
          <div class="space-y-3">
            <div
              v-for="c in order.corrections"
              :key="c.id"
              class="flex items-center gap-4 p-3 bg-amber-50/60 rounded-lg border border-amber-100"
            >
              <div class="flex-1 min-w-0">
                <div class="text-xs text-gray-500 mb-1">{{ FIELD_MAP[c.field_name] || c.field_name }}</div>
                <div class="flex items-center gap-3">
                  <span class="px-2 py-0.5 bg-red-50 text-red-600 rounded text-xs line-through">{{ c.original_value }}</span>
                  <span class="text-gray-300 text-xs">&rarr; 补录为 &rarr;</span>
                  <span class="px-2 py-0.5 bg-green-50 text-green-600 rounded text-xs font-medium">{{ c.corrected_value }}</span>
                </div>
              </div>
              <div class="text-xs text-gray-400 text-right">
                <div>{{ c.reason }}</div>
                <div class="text-[10px] text-gray-300 mt-1">{{ formatDate(c.corrected_at) }}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6" :class="{ 'border-indigo-200': userRole === 'city_manager' }">
          <h3 class="font-serif text-lg text-primary mb-4">处理记录</h3>
          <div class="relative pl-6">
            <div class="absolute left-2 top-0 bottom-0 w-px bg-gray-200"></div>
            <div v-for="pr in order.process_records" :key="pr.id" class="relative mb-4 last:mb-0">
              <div class="absolute -left-[17px] top-1.5 w-3 h-3 rounded-full border-2" :class="actionBorderClass(pr.action)"></div>
              <div class="text-sm">{{ pr.remark }}</div>
              <div class="text-xs text-gray-400 mt-0.5">{{ ROLE_MAP[pr.actor_role] || pr.actor_role }} &middot; {{ formatDate(pr.performed_at) }}</div>
            </div>
          </div>
        </div>

        <div v-if="userRole === 'city_manager'" class="bg-white rounded-xl shadow-sm border border-indigo-200 p-6">
          <div class="flex items-center gap-2 mb-4">
            <h3 class="font-serif text-lg text-indigo-700">团长运营与履约专员记录</h3>
            <span class="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-xs">城市经理专属视图</span>
          </div>
          <p class="text-xs text-gray-500 mb-4">复核前查看团长运营和履约专员的记录，仅供城市经理只读查看</p>
          <div class="space-y-3">
            <div
              v-for="pr in leaderFulfillRecords"
              :key="pr.id"
              class="p-3 bg-indigo-50/50 rounded-lg border border-indigo-100"
            >
              <div class="text-sm">{{ pr.remark }}</div>
              <div class="text-xs text-gray-400 mt-1">{{ ROLE_MAP[pr.actor_role] || pr.actor_role }} &middot; {{ formatDate(pr.performed_at) }}</div>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="font-serif text-lg text-primary mb-4">附件</h3>
          <div v-if="order.attachments && order.attachments.length > 0" class="flex flex-wrap gap-2">
            <div v-for="a in order.attachments" :key="a.id" class="px-3 py-2 bg-gray-50 rounded-lg text-sm flex items-center gap-2">
              <span class="text-gray-400">&#128206;</span>
              {{ a.file_name }}
            </div>
          </div>
          <p v-else class="text-sm text-gray-400">暂无附件</p>
        </div>

        <div v-if="canViewAuditNotes" class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="font-serif text-lg text-primary mb-4">审计备注</h3>
          <div v-if="order.audit_notes && order.audit_notes.length > 0" class="space-y-2">
            <div v-for="n in order.audit_notes" :key="n.id" class="p-3 bg-gray-50 rounded-lg text-sm">
              {{ n.content }}
            </div>
          </div>
          <p v-else class="text-sm text-gray-400">暂无审计备注</p>
        </div>

        <div v-if="order.exception_reasons && order.exception_reasons.length > 0" class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="font-serif text-lg text-primary mb-4">异常原因</h3>
          <div class="space-y-2">
            <div v-for="e in order.exception_reasons" :key="e.id" class="flex items-center gap-3 p-3 bg-red-50/50 rounded-lg">
              <ExceptionBadge :reason="e.reason_type" />
              <span class="text-sm text-gray-600">{{ e.description }}</span>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="font-serif text-lg text-primary mb-4">操作</h3>
          <div class="flex flex-wrap gap-3">
            <button
              v-if="canCorrect"
              @click="navigateTo(`/orders/${order.id}/correct`)"
              class="px-4 py-2 bg-accent text-white rounded-lg text-sm hover:bg-accent-dark transition-colors"
            >
              提交补正
            </button>
            <button
              v-if="canAudit"
              @click="showAuditModal = true"
              class="px-4 py-2 bg-primary text-white rounded-lg text-sm hover:bg-primary-light transition-colors"
            >
              审核办理
            </button>
            <button
              v-if="canAudit"
              @click="showExceptionModal = true"
              class="px-4 py-2 border border-orange-300 text-orange-600 rounded-lg text-sm hover:bg-orange-50 transition-colors"
            >
              标记异常
            </button>
            <button
              v-if="canReview"
              @click="showReviewModal = true"
              class="px-4 py-2 bg-primary text-white rounded-lg text-sm hover:bg-primary-light transition-colors"
            >
              复核归档
            </button>
            <span
              v-if="userRole === 'city_manager'"
              class="px-4 py-2 text-sm text-gray-400"
            >
              只读查看，无操作权限
            </span>
          </div>
        </div>
      </div>

      <div v-else class="text-center py-12 text-gray-400">加载中...</div>

      <AuditModal
        v-if="showAuditModal"
        @close="showAuditModal = false"
        @submit="handleAudit"
      />
      <ReviewModal
        v-if="showReviewModal"
        @close="showReviewModal = false"
        @submit="handleReview"
      />
      <ExceptionModal
        v-if="showExceptionModal"
        @close="showExceptionModal = false"
        @submit="handleException"
      />
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { GroupOrderDetail } from '~/types'
import { FIELD_MAP, ROLE_MAP } from '~/types'
import StatusBadge from '~/components/StatusBadge.vue'
import ExceptionBadge from '~/components/ExceptionBadge.vue'
import AuditModal from '~/components/AuditModal.vue'
import ReviewModal from '~/components/ReviewModal.vue'
import ExceptionModal from '~/components/ExceptionModal.vue'

definePageMeta({ layout: 'default' })

const route = useRoute()
const router = useRouter()
const { userRole, isLoggedIn, restore } = useAuth()
const { fetchOrder, auditOrder, reviewOrder, markException } = useApi()

const order = ref<GroupOrderDetail | null>(null)
const showAuditModal = ref(false)
const showReviewModal = ref(false)
const showExceptionModal = ref(false)

const orderId = computed(() => route.params.id as string)

const canCorrect = computed(() => order.value?.is_correctable === true)
const canAudit = computed(() => userRole.value === 'auditor' && order.value?.status === 'pending')
const canReview = computed(() => userRole.value === 'reviewer' && order.value?.status === 'approved')
const canViewAuditNotes = computed(() => userRole.value === 'auditor' || userRole.value === 'reviewer' || userRole.value === 'city_manager')

const leaderFulfillRecords = computed(() => {
  if (!order.value?.process_records) return []
  return order.value.process_records.filter(
    (pr) => pr.actor_role === 'leader_operator' || pr.actor_role === 'fulfillment_specialist'
  )
})

const goBack = () => {
  if (typeof window !== 'undefined' && window.history.length > 1) {
    router.back()
  } else {
    navigateTo('/orders')
  }
}

const loadOrder = async () => {
  try {
    order.value = await fetchOrder(orderId.value)
  } catch (e) {
    console.error('加载订单详情失败', e)
  }
}

const handleAudit = async (data: { action: string; remark: string; reason_type?: string; description?: string }) => {
  try {
    await auditOrder(orderId.value, data.action, data.remark, data.reason_type, data.description)
    showAuditModal.value = false
    await loadOrder()
  } catch (e) {
    console.error('审核操作失败', e)
  }
}

const handleReview = async (data: { action: string; remark: string; reason_type?: string; description?: string }) => {
  try {
    await reviewOrder(orderId.value, data.action, data.remark, data.reason_type, data.description)
    showReviewModal.value = false
    await loadOrder()
  } catch (e) {
    console.error('复核操作失败', e)
  }
}

const handleException = async (data: { reason_type: string; description: string }) => {
  try {
    await markException(orderId.value, data.reason_type, data.description)
    showExceptionModal.value = false
    await loadOrder()
  } catch (e) {
    console.error('标记异常失败', e)
  }
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const actionBorderClass = (action: string) => {
  if (action.includes('approve')) return 'border-emerald-400 bg-emerald-50'
  if (action.includes('reject')) return 'border-red-400 bg-red-50'
  if (action.includes('exception')) return 'border-orange-400 bg-orange-50'
  if (action.includes('correct')) return 'border-amber-400 bg-amber-50'
  if (action.includes('leader')) return 'border-indigo-400 bg-indigo-50'
  if (action.includes('fulfillment')) return 'border-indigo-400 bg-indigo-50'
  return 'border-gray-300 bg-gray-50'
}

onMounted(async () => {
  await restore()
  if (!isLoggedIn.value) {
    navigateTo('/login')
    return
  }
  await loadOrder()
})
</script>
