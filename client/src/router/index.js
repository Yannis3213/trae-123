import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: '/', name: 'Workspace', component: () => import('../views/Workspace.vue') },
  { path: '/orders', name: 'OrderList', component: () => import('../views/OrderList.vue') },
  { path: '/orders/:id', name: 'OrderDetail', component: () => import('../views/OrderDetail.vue') },
  { path: '/import', name: 'BatchImport', component: () => import('../views/BatchImport.vue') },
  { path: '/logs', name: 'OperationLogs', component: () => import('../views/OperationLogs.vue') },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

export default router
