<template>
  <div class="app-layout">
    <aside class="sidebar">
      <div class="sidebar-header">
        <h1>批量导入后校验农机服务单</h1>
        <p>农业合作社管理系统</p>
      </div>
      <ul class="sidebar-nav">
        <li><router-link to="/" exact-active-class="router-link-active">主工作区</router-link></li>
        <li><router-link to="/orders" active-class="router-link-active">服务单列表</router-link></li>
        <li><router-link to="/import" active-class="router-link-active">批量导入</router-link></li>
        <li><router-link to="/logs" active-class="router-link-active">操作记录</router-link></li>
      </ul>
    </aside>
    <main class="main-content">
      <router-view />
    </main>
  </div>
</template>

<script setup>
</script>
