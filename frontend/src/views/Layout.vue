<template>
  <div v-if="userStore.isLoggedIn">
    <div class="sidebar">
      <div class="sidebar-logo">🐾 宠物医院护理</div>
      <div class="sidebar-section-title">工作台</div>
      <div class="sidebar-menu">
        <router-link to="/dashboard" class="sidebar-item" :class="{ 'sidebar-item-active': $route.name === 'Dashboard' }">
          📊 数据概览
        </router-link>
        <router-link to="/orders" class="sidebar-item" :class="{ 'sidebar-item-active': $route.name === 'Orders' || $route.name === 'OrderDetail' }">
          📋 住院护理单
        </router-link>
        <router-link v-if="canImport" to="/import" class="sidebar-item" :class="{ 'sidebar-item-active': $route.name === 'Import' }">
          📥 批量导入
        </router-link>
        <router-link v-if="canAudit" to="/audit" class="sidebar-item" :class="{ 'sidebar-item-active': $route.name === 'Audit' }">
          🔍 审计追溯
        </router-link>
      </div>
      <div class="sidebar-section-title">角色权限</div>
      <div class="sidebar-menu" style="padding:0 20px 20px; font-size:12px; color:#64748b; line-height:1.8;">
        <div><span class="role-tag" :class="'role-REGISTER'">登记员</span> 登记/补正</div>
        <div><span class="role-tag" :class="'role-VET'">兽医师</span> 接单/退回</div>
        <div><span class="role-tag" :class="'role-SUPERVISOR'">主管</span> 验收/核对</div>
        <div><span class="role-tag" :class="'role-DIRECTOR'">院长</span> 复核归档</div>
      </div>
    </div>
    <div class="main-container">
      <div class="topbar">
        <div>
          <span class="role-tag" :class="'role-' + userStore.role">{{ userStore.roleText }}</span>
          <span class="text-sm text-gray">{{ viewHint }}</span>
        </div>
        <div style="display:flex;align-items:center;gap:16px;">
          <span class="text-sm">
            👤 <b>{{ userStore.user?.realName }}</b>
            <span class="text-gray">({{ userStore.user?.department }})</span>
          </span>
          <button class="btn btn-default btn-sm" @click="handleLogout">退出</button>
        </div>
      </div>
      <div class="content-wrap">
        <router-view />
      </div>
    </div>
  </div>
  <router-view v-else />
</template>

<script setup>
import { computed, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'

const userStore = useUserStore()
const router = useRouter()
const toast = inject('toast')

const canImport = computed(() => ['REGISTER', 'DIRECTOR'].includes(userStore.role))
const canAudit = computed(() => ['SUPERVISOR', 'DIRECTOR'].includes(userStore.role))

const viewHint = computed(() => {
  const map = {
    REGISTER: ' - 仅可见本人创建单据',
    VET: ' - 可见待接单/本人接管单据',
    SUPERVISOR: ' - 可见已接/验收中单据',
    DIRECTOR: ' - 全量可见所有单据'
  }
  return map[userStore.role] || ''
})

async function handleLogout() {
  await userStore.logout()
  toast.success('已安全退出')
  router.push('/login')
}
</script>
