<template>
  <div>
    <header class="layout-header">
      <div style="display: flex; align-items: center;">
        <div class="logo">广告代理公司-月底集中处理素材审核单系统</div>
        <nav class="nav-menu">
          <div 
            class="nav-item" 
            :class="{ active: route.path === '/' || route.path.startsWith('/orders') }"
            @click="navigateTo('/')"
          >
            素材审核单
          </div>
          <div 
            class="nav-item" 
            :class="{ active: route.path === '/audit' }"
            @click="navigateTo('/audit')"
          >
            审计轨迹
          </div>
        </nav>
      </div>
      <div class="user-info">
        <span class="user-role">{{ user?.role }}</span>
        <span class="user-name">{{ user?.name }}</span>
        <button class="btn btn-default btn-sm" @click="logout">退出</button>
      </div>
    </header>
    <div class="container">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
const { user, logout } = useAuth()
const route = useRoute()
</script>
