<template>
  <div class="h-full flex flex-col bg-primary">
    <div class="px-6 py-5 flex items-center gap-3 border-b border-white/10">
      <div class="w-8 h-8 rounded bg-accent flex items-center justify-center">
        <span class="text-white font-bold text-sm">PR</span>
      </div>
      <span class="text-white font-bold text-base">发布确认系统</span>
    </div>
    <el-menu
      :default-active="activeRoute"
      class="sidebar-menu flex-1 border-r-0"
      background-color="#1B2A4A"
      text-color="rgba(255,255,255,0.7)"
      active-text-color="#ffffff"
      @select="handleSelect"
    >
      <el-menu-item index="/">
        <el-icon><List /></el-icon>
        <span>发布确认单列表</span>
      </el-menu-item>
      <el-menu-item index="/batch-import">
        <el-icon><Upload /></el-icon>
        <span>批量导入</span>
      </el-menu-item>
      <el-menu-item index="/audit-trail">
        <el-icon><Clock /></el-icon>
        <span>审计轨迹</span>
      </el-menu-item>
    </el-menu>
    <div class="px-6 py-4 border-t border-white/10">
      <div class="text-white/40 text-xs">v1.0.0</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { List, Upload, Clock } from '@element-plus/icons-vue'

const route = useRoute()
const router = useRouter()

const activeRoute = computed(() => {
  if (route.path.startsWith('/confirmation/')) return '/'
  if (route.path.startsWith('/batch-result/')) return '/batch-import'
  return route.path
})

function handleSelect(index: string) {
  router.push(index)
}
</script>
