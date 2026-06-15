<template>
  <div>
    <div class="page-header">
      <div class="flex gap-10 items-center">
        <button class="btn" @click="goBack">← 返回</button>
        <h2 class="page-title">新建投顾服务单</h2>
      </div>
    </div>
    
    <div class="card" style="max-width: 700px; margin: 0 auto">
      <div class="form-item">
        <label class="form-label">客户姓名 <span class="text-danger">*</span></label>
        <input v-model="form.customer_name" type="text" class="form-input" placeholder="请输入客户姓名" />
      </div>
      
      <div class="form-item">
        <label class="form-label">客户账号 <span class="text-danger">*</span></label>
        <input v-model="form.customer_account" type="text" class="form-input" placeholder="请输入客户资金账号" />
      </div>
      
      <div class="form-item">
        <label class="form-label">产品名称 <span class="text-danger">*</span></label>
        <input v-model="form.product_name" type="text" class="form-input" placeholder="请输入产品名称" />
      </div>
      
      <div class="form-item">
        <label class="form-label">服务类型 <span class="text-danger">*</span></label>
        <select v-model="form.service_type" class="form-select">
          <option value="">请选择服务类型</option>
          <option value="投资顾问服务">投资顾问服务</option>
          <option value="理财规划服务">理财规划服务</option>
          <option value="资产配置服务">资产配置服务</option>
          <option value="专项咨询服务">专项咨询服务</option>
        </select>
      </div>
      
      <div class="form-item">
        <label class="form-label">到期日期 <span class="text-danger">*</span></label>
        <input v-model="form.due_date" type="date" class="form-input" />
      </div>
      
      <div class="form-item">
        <label class="form-label">备注</label>
        <textarea v-model="form.remark" class="form-input" rows="4" placeholder="请输入备注信息"></textarea>
      </div>
      
      <div class="alert alert-info">
        <strong>提示：</strong>创建后单据状态为「待补正」，您需要上传完整的证据材料后才能提交复核。
      </div>
      
      <div class="flex gap-10 mt-20" style="justify-content: flex-end">
        <button class="btn" @click="goBack">取消</button>
        <button class="btn btn-primary" @click="handleSubmit" :disabled="loading">
          {{ loading ? '创建中...' : '创建服务单' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '~/stores/auth'
import { apiPost } from '~/composables/useApi'
import dayjs from 'dayjs'

const router = useRouter()
const authStore = useAuthStore()

const loading = ref(false)

const form = ref({
  customer_name: '',
  customer_account: '',
  product_name: '',
  service_type: '',
  due_date: dayjs().add(7, 'day').format('YYYY-MM-DD'),
  remark: ''
})

function goBack() {
  router.push('/orders')
}

async function handleSubmit() {
  if (!form.value.customer_name || !form.value.customer_account || 
      !form.value.product_name || !form.value.service_type || !form.value.due_date) {
    alert('请填写必填项')
    return
  }
  
  loading.value = true
  
  try {
    const data: any = await apiPost('/orders', {
      customer_name: form.value.customer_name,
      customer_account: form.value.customer_account,
      product_name: form.value.product_name,
      service_type: form.value.service_type,
      due_date: form.value.due_date + 'T00:00:00Z',
      remark: form.value.remark
    })
    
    alert('创建成功')
    window.location.href = `/orders/${data.order.id}`
  } catch (error: any) {
    alert(error.data?.error || '创建失败')
  } finally {
    loading.value = false
  }
}
</script>
