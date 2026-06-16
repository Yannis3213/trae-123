<template>
  <div class="app">
    <header class="app-header">
      <div class="header-left">
        <h1 class="app-title">仓储配送中心 · 月底集中处理出库单系统</h1>
      </div>
      <div class="header-right">
        <select v-model="currentUser" class="user-select" @change="onUserChange">
          <option v-for="u in users" :key="u.username" :value="u">
            {{ u.name }}（{{ u.role_label }}）
          </option>
        </select>
      </div>
    </header>
    <main class="app-main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { ref, onMounted, provide } from 'vue'
import { userApi } from './api'

const users = ref([])
const currentUser = ref(null)

const loadUsers = async () => {
  try {
    users.value = await userApi.list()
    if (users.value.length > 0) {
      currentUser.value = users.value[0]
      provide('currentUser', currentUser)
    }
  } catch (e) {
    console.error('加载用户失败', e)
  }
}

const onUserChange = () => {
  provide('currentUser', currentUser)
  window.dispatchEvent(new CustomEvent('user-changed', { detail: currentUser.value }))
}

onMounted(loadUsers)

provide('currentUser', currentUser)
</script>

<style scoped>
.app {
  min-height: 100vh;
  background: #f0f2f5;
}
.app-header {
  height: 60px;
  background: #1f2937;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.15);
}
.app-title {
  font-size: 18px;
  font-weight: 600;
  margin: 0;
}
.user-select {
  padding: 6px 12px;
  border-radius: 4px;
  border: 1px solid #4b5563;
  background: #374151;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
}
.app-main {
  padding: 20px;
}
</style>
