<template>
  <div>
    <div class="flex-between mb-3">
      <div class="flex gap-sm" style="align-items: center">
        <button class="btn btn-outline btn-sm" @click="navigateTo('/')">← 返回列表</button>
        <h2>新建备件更换单</h2>
      </div>
    </div>

    <div class="card">
      <div class="card-header">填写更换单信息</div>
      <div class="card-body">
        <div class="form-group">
          <label class="form-label">更换单标题</label>
          <input v-model="form.title" class="form-input" placeholder="请输入更换单标题" />
        </div>
        <div class="form-group">
          <label class="form-label">站点名称</label>
          <input v-model="form.site_name" class="form-input" placeholder="请输入站点名称" />
        </div>
        <div class="form-group">
          <label class="form-label">截止日期</label>
          <input v-model="form.deadline" type="date" class="form-input" />
        </div>
        <div class="form-group">
          <label class="form-label">备注</label>
          <textarea v-model="form.remark" class="form-textarea" placeholder="请输入备注信息..." rows="3"></textarea>
        </div>
        <div v-if="errorMsg" class="error-msg">{{ errorMsg }}</div>
        <div class="flex gap-sm mt-3">
          <button class="btn btn-primary" @click="handleSubmit" :disabled="submitting">
            <span v-if="submitting" class="loading-spinner"></span>
            {{ submitting ? '提交中...' : '提交' }}
          </button>
          <button class="btn btn-outline" @click="navigateTo('/')">取消</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { $post } = useApi()
const { isInspector, isLoggedIn, checkAuth } = useAuth()

const form = reactive({
  title: '',
  site_name: '',
  deadline: '',
  remark: ''
})

const submitting = ref(false)
const errorMsg = ref('')

onMounted(() => {
  checkAuth()
  if (!isLoggedIn.value) {
    navigateTo('/login')
    return
  }
  if (!isInspector.value) {
    navigateTo('/')
  }
})

const handleSubmit = async () => {
  if (!form.title) {
    errorMsg.value = '请输入更换单标题'
    return
  }
  if (!form.site_name) {
    errorMsg.value = '请输入站点名称'
    return
  }
  if (!form.deadline) {
    errorMsg.value = '请选择截止日期'
    return
  }
  errorMsg.value = ''
  submitting.value = true
  try {
    const result = await $post('/api/orders', form)
    navigateTo(`/orders/${result.id}`)
  } catch (e: any) {
    errorMsg.value = e?.data?.detail || '创建失败，请重试'
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.error-msg {
  color: var(--color-danger);
  font-size: 0.85rem;
  padding: 6px 10px;
  background: #fef2f2;
  border-radius: var(--radius-btn);
  margin-bottom: 12px;
}
</style>
