import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/pages/LoginPage.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/',
    name: 'list',
    component: () => import('@/pages/ConfirmationListPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/confirmation/:id',
    name: 'detail',
    component: () => import('@/pages/ConfirmationDetailPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/batch-import',
    name: 'batch-import',
    component: () => import('@/pages/BatchImportPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/batch-result/:batchId',
    name: 'batch-result',
    component: () => import('@/pages/BatchResultPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/audit-trail',
    name: 'audit-trail',
    component: () => import('@/pages/AuditTrailPage.vue'),
    meta: { requiresAuth: true },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach((to, _from, next) => {
  const authStore = useAuthStore()
  if (to.meta.requiresAuth !== false && !authStore.isAuthenticated) {
    next('/login')
  } else if (to.path === '/login' && authStore.isAuthenticated) {
    next('/')
  } else {
    next()
  }
})

export default router
