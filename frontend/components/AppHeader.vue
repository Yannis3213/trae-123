<script setup lang="ts">
const { currentUser, setCurrentUser } = useAuth()
const users = ref<any[]>([])
const { get } = useApi()

const loadUsers = async () => {
  try {
    const res = await get('/users')
    users.value = res.data
  } catch (err) {
    console.error('加载用户列表失败', err)
  }
}

const onUserChange = (e: Event) => {
  const target = e.target as HTMLSelectElement
  const username = target.value
  if (username) {
    const user = users.value.find(u => u.username === username)
    if (user) {
      setCurrentUser(user)
    }
  }
}

onMounted(() => {
  loadUsers()
})
</script>

<template>
  <div class="container">
    <div class="page-header">
      <h1>🚗 行政后勤中心-用车申请单管理系统</h1>
      <p>批量导入后校验 · 用车申请 · 车辆调度 · 里程回写</p>
    </div>

    <div class="user-selector">
      <label>👤 当前身份：</label>
      <select :value="currentUser?.username || ''" @change="onUserChange">
        <option value="">请选择登录身份</option>
        <option v-for="user in users" :key="user.username" :value="user.username">
          {{ user.name }} - {{ user.role_name }}
        </option>
      </select>
      <span v-if="currentUser" style="color: #6b7280; font-size: 14px;">
        当前角色：<strong>{{ currentUser.role_name }}</strong>
      </span>
    </div>

    <nav class="nav-tabs">
      <NuxtLink to="/" class="nav-tab" exact-active-class="active">
        📋 用车申请单列表
      </NuxtLink>
      <NuxtLink to="/batch-imports" class="nav-tab" exact-active-class="active">
        📥 批量导入结果
      </NuxtLink>
      <NuxtLink to="/audit-logs" class="nav-tab" exact-active-class="active">
        📝 审计轨迹
      </NuxtLink>
    </nav>
  </div>
</template>
