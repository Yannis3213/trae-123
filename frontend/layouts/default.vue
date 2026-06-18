<template>
  <el-container class="layout-container">
    <el-aside width="220px" class="aside">
      <div class="logo">
        <el-icon :size="22" color="#67c23a"><Coin /></el-icon>
        <span class="title">畜牧养殖场</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        router
        class="menu"
        background-color="#001529"
        text-color="#c9d1d9"
        active-text-color="#409eff"
      >
        <el-menu-item index="/">
          <el-icon><List /></el-icon>
          <span>出栏申请单列表</span>
        </el-menu-item>
        <el-menu-item index="/detail-demo">
          <el-icon><Document /></el-icon>
          <span>办理详情演示</span>
        </el-menu-item>
        <el-menu-item index="/import">
          <el-icon><Upload /></el-icon>
          <span>批量导入</span>
        </el-menu-item>
        <el-menu-item index="/batches">
          <el-icon><Tickets /></el-icon>
          <span>导入结果查询</span>
        </el-menu-item>
        <el-menu-item index="/batch-advance">
          <el-icon><Promotion /></el-icon>
          <span>批量推进</span>
        </el-menu-item>
        <el-menu-item index="/audits">
          <el-icon><DataAnalysis /></el-icon>
          <span>批量审计查询</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <div class="breadcrumb">
          <el-breadcrumb separator="/">
            <el-breadcrumb-item>{{ pageTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="user-area">
          <el-tag :type="roleTagType" size="default" effect="light">
            {{ auth.user?.roleName }}
          </el-tag>
          <span class="user-name">
            <el-icon><User /></el-icon>
            {{ auth.user?.realName }}
          </span>
          <el-button type="danger" size="small" text @click="handleLogout">
            <el-icon><SwitchButton /></el-icon>退出
          </el-button>
        </div>
      </el-header>

      <el-main class="main">
        <slot />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
const route = useRoute();
const auth = useAuthStore();

const pageTitleMap: Record<string, string> = {
  '/': '出栏申请单列表',
  '/detail-demo': '办理详情演示',
  '/import': '批量导入出栏申请单',
  '/batches': '导入结果查询',
  '/batch-advance': '批量推进队列',
  '/audits': '批量审计查询',
};

const activeMenu = computed(() => {
  const p = route.path;
  if (p.startsWith('/detail')) return '/';
  if (p.startsWith('/batch')) return '/batches';
  return p;
});

const pageTitle = computed(() => {
  if (route.path.startsWith('/detail/')) return '出栏申请单详情办理';
  return pageTitleMap[route.path] || '畜牧养殖场系统';
});

const roleTagType = computed(() => {
  const role = auth.user?.role;
  if (role === 'FEEDER') return 'warning';
  if (role === 'VET_SUPERVISOR') return 'primary';
  if (role === 'FARM_MANAGER') return 'success';
  return 'info';
});

const handleLogout = () => {
  ElMessageBox.confirm('确定要退出登录吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  }).then(() => {
    auth.logout();
  }).catch(() => {});
};
</script>

<style scoped>
.layout-container {
  height: 100vh;
}

.aside {
  background-color: #001529;
  display: flex;
  flex-direction: column;
}

.logo {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  color: #fff;
}

.title {
  font-size: 16px;
  font-weight: 600;
  white-space: nowrap;
}

.menu {
  border-right: none;
  flex: 1;
}

.menu :deep(.el-menu-item) {
  height: 50px;
  line-height: 50px;
}

.header {
  background-color: #fff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #e4e7ed;
  box-shadow: 0 1px 4px rgba(0, 21, 41, 0.08);
  padding: 0 24px;
}

.breadcrumb {
  font-size: 15px;
  font-weight: 500;
}

.user-area {
  display: flex;
  align-items: center;
  gap: 16px;
}

.user-name {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #303133;
  font-size: 14px;
}

.main {
  background-color: #f5f7fa;
  padding: 20px;
  overflow-y: auto;
}
</style>
