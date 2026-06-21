<template>
  <aside class="fixed left-0 top-0 h-screen w-64 bg-primary text-white flex flex-col z-50">
    <div class="p-5 border-b border-primary-light">
      <h1 class="font-serif text-lg leading-tight">社区团购平台</h1>
      <p class="text-xs text-white/60 mt-1">历史记录追溯团购订单</p>
    </div>

    <nav class="flex-1 py-4 overflow-y-auto">
      <div v-for="group in navGroups" :key="group.label" class="mb-4">
        <div class="px-5 text-xs text-white/40 uppercase tracking-wider mb-2">{{ group.label }}</div>
        <NuxtLink
          v-for="item in group.items"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-3 px-5 py-2.5 text-sm transition-colors hover:bg-primary-light"
          :class="[$route.path === item.to ? 'bg-primary-light text-white' : 'text-white/70']"
        >
          <span class="w-1.5 h-1.5 rounded-full" :class="item.active ? 'bg-accent' : 'bg-white/30'"></span>
          {{ item.label }}
        </NuxtLink>
      </div>
    </nav>

    <div class="p-4 border-t border-primary-light">
      <div class="flex items-center gap-3">
        <div class="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center text-xs">{{ roleInitial }}</div>
        <div class="flex-1 min-w-0">
          <div class="text-sm truncate">{{ userName }}</div>
          <div class="text-xs text-white/50">{{ roleLabel }}</div>
        </div>
        <button @click="logout" class="text-white/50 hover:text-white text-xs">退出</button>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { ROLE_MAP } from '~/types'

const { userName, userRole, logout } = useAuth()

const roleLabel = computed(() => ROLE_MAP[userRole.value] || userRole.value)
const roleInitial = computed(() => userName.value.charAt(0))

const navGroups = computed(() => {
  const groups = [
    {
      label: '订单管理',
      items: [
        { to: '/orders', label: '团购订单列表', active: false },
      ],
    },
  ]

  if (userRole.value === 'registrar') {
    groups.push({
      label: '登记业务线',
      items: [
        { to: '/orders/create', label: '发起团购订单', active: false },
      ],
    })
  }

  if (userRole.value === 'auditor') {
    groups.push({
      label: '过程核验业务线',
      items: [
        { to: '/verify', label: '审核办理', active: false },
      ],
    })
  }

  if (userRole.value === 'reviewer') {
    groups.push({
      label: '复核归档业务线',
      items: [
        { to: '/archive', label: '复核归档', active: false },
      ],
    })
  }

  if (userRole.value === 'city_manager') {
    groups.push({
      label: '复核归档业务线',
      items: [
        { to: '/archive', label: '查看记录', active: false },
      ],
    })
  }

  return groups
})
</script>
