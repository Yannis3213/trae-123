<template>
  <NuxtLayout>
    <div class="max-w-2xl mx-auto">
      <div class="flex items-center gap-2 mb-6">
        <button @click="navigateTo('/orders')" class="text-sm text-gray-500 hover:text-primary transition-colors">&larr; 返回列表</button>
        <span class="text-gray-300">/</span>
        <span class="text-sm text-gray-500">发起团购订单</span>
      </div>

      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <h2 class="font-serif text-xl text-primary mb-6">发起团购订单</h2>

        <form @submit.prevent="handleSubmit" class="space-y-5">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">商品名称 *</label>
            <input v-model="form.product_name" type="text" required
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm" />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">数量 *</label>
              <input v-model.number="form.quantity" type="number" min="1" required
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">单价 (元) *</label>
              <input v-model.number="form.unit_price" type="number" min="0.01" step="0.01" required
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm" />
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">社区名称 *</label>
            <input v-model="form.community_name" type="text" required
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm" />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">团长姓名 *</label>
              <input v-model="form.leader_name" type="text" required
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">团长电话 *</label>
              <input v-model="form.leader_phone" type="tel" required
                class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm" />
            </div>
          </div>

          <div class="p-3 bg-primary-50 rounded-lg text-sm">
            <span class="text-gray-600">订单总金额：</span>
            <span class="font-mono text-accent font-medium">¥{{ totalAmount.toFixed(2) }}</span>
          </div>

          <div class="flex gap-3 pt-2">
            <button type="submit" :disabled="submitting"
              class="flex-1 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-light transition-colors disabled:opacity-50 text-sm">
              {{ submitting ? '提交中...' : '提交订单' }}
            </button>
            <button type="button" @click="navigateTo('/orders')"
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
definePageMeta({ layout: 'default' })

const { userRole, isLoggedIn, restore } = useAuth()
const { createOrder } = useApi()

const form = reactive({
  product_name: '',
  quantity: 1,
  unit_price: 0,
  community_name: '',
  leader_name: '',
  leader_phone: '',
})

const submitting = ref(false)

const totalAmount = computed(() => form.quantity * form.unit_price)

const handleSubmit = async () => {
  submitting.value = true
  try {
    const result = await createOrder({ ...form })
    if (result && result.id) {
      navigateTo(`/orders/${result.id}`)
    } else {
      navigateTo('/orders')
    }
  } catch (e) {
    console.error('创建订单失败', e)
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
  if (userRole.value !== 'registrar') {
    navigateTo('/orders')
  }
})
</script>
