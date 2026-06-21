<template>
  <NuxtLayout>
    <div class="max-w-2xl mx-auto">
      <div class="flex items-center gap-2 mb-6">
        <button @click="navigateTo(`/orders/${orderId}`)" class="text-sm text-gray-500 hover:text-primary transition-colors">&larr; 返回详情</button>
        <span class="text-gray-300">/</span>
        <span class="text-sm text-gray-500">补正</span>
      </div>

      <div v-if="order" class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <h2 class="font-serif text-xl text-primary mb-2">补正订单 {{ order.order_no }}</h2>
        <p class="text-sm text-gray-500 mb-6">补正不会覆盖原记录，原值与补录值将并列展示</p>

        <form @submit.prevent="handleSubmit" class="space-y-5">
          <div v-for="field in correctableFields" :key="field.key" class="p-4 bg-gray-50 rounded-lg">
            <div class="flex items-center justify-between mb-2">
              <label class="text-sm font-medium text-gray-700">{{ field.label }}</label>
              <label class="flex items-center gap-2 text-xs text-gray-500 cursor-pointer">
                <input type="checkbox" v-model="field.selected" class="rounded" />
                需要补正
              </label>
            </div>
            <div v-if="field.selected" class="grid grid-cols-2 gap-3 mt-2">
              <div>
                <span class="text-xs text-gray-400">原值</span>
                <div class="mt-1 px-3 py-1.5 bg-white border border-gray-200 rounded text-sm text-gray-500">{{ field.originalValue }}</div>
              </div>
              <div>
                <span class="text-xs text-accent">补录值</span>
                <input v-model="field.correctedValue" type="text"
                  class="mt-1 w-full px-3 py-1.5 border border-accent/30 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent" />
              </div>
            </div>
            <div v-else class="mt-2 text-sm text-gray-400">{{ field.originalValue }}</div>
            <div v-if="field.selected" class="mt-2">
              <input v-model="field.reason" type="text" placeholder="补正原因"
                class="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" />
            </div>
          </div>

          <div class="flex gap-3 pt-2">
            <button type="submit" :disabled="submitting || !hasSelectedFields"
              class="flex-1 py-2.5 bg-accent text-white rounded-lg hover:bg-accent-dark transition-colors disabled:opacity-50 text-sm">
              {{ submitting ? '提交中...' : '提交补正' }}
            </button>
            <button type="button" @click="navigateTo(`/orders/${orderId}`)"
              class="px-6 py-2.5 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors text-sm">
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { GroupOrderDetail } from '~/types'
import { FIELD_MAP } from '~/types'

definePageMeta({ layout: 'default' })

const route = useRoute()
const { userRole, isLoggedIn, restore } = useAuth()
const { fetchOrder, correctOrder } = useApi()

const orderId = computed(() => route.params.id as string)
const order = ref<GroupOrderDetail | null>(null)
const submitting = ref(false)

const correctableFields = ref<Array<{
  key: string
  label: string
  originalValue: string
  correctedValue: string
  reason: string
  selected: boolean
}>>([])

const hasSelectedFields = computed(() => correctableFields.value.some(f => f.selected))

const loadOrder = async () => {
  try {
    order.value = await fetchOrder(orderId.value)
    const o = order.value!

    if (!o.is_correctable) {
      console.warn('此订单不可补正，跳转回详情页')
      navigateTo(`/orders/${orderId.value}`)
      return
    }

    correctableFields.value = [
      { key: 'product_name', label: FIELD_MAP['product_name'], originalValue: String(o.product_name), correctedValue: '', reason: '', selected: false },
      { key: 'quantity', label: FIELD_MAP['quantity'], originalValue: String(o.quantity), correctedValue: '', reason: '', selected: false },
      { key: 'unit_price', label: FIELD_MAP['unit_price'], originalValue: String(o.unit_price), correctedValue: '', reason: '', selected: false },
      { key: 'community_name', label: FIELD_MAP['community_name'], originalValue: String(o.community_name), correctedValue: '', reason: '', selected: false },
      { key: 'leader_name', label: FIELD_MAP['leader_name'], originalValue: String(o.leader_name), correctedValue: '', reason: '', selected: false },
      { key: 'leader_phone', label: FIELD_MAP['leader_phone'], originalValue: String(o.leader_phone), correctedValue: '', reason: '', selected: false },
    ]
  } catch (e) {
    console.error('加载订单失败', e)
  }
}

const handleSubmit = async () => {
  const corrections = correctableFields.value
    .filter(f => f.selected && f.correctedValue)
    .map(f => ({
      field_name: f.key,
      corrected_value: f.correctedValue,
      reason: f.reason,
    }))
  if (corrections.length === 0) return

  submitting.value = true
  try {
    await correctOrder(orderId.value, corrections)
    navigateTo(`/orders/${orderId.value}`)
  } catch (e) {
    console.error('补正失败', e)
  } finally {
    submitting.value = false
  }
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
