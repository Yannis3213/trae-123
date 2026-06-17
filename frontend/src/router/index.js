import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useSystemStore } from '@/stores/system'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { title: '登录' }
  },
  {
    path: '/',
    component: () => import('@/views/Layout.vue'),
    redirect: '/payments',
    meta: { requiresAuth: true },
    children: [
      {
        path: 'payments',
        name: 'Payments',
        component: () => import('@/views/PaymentList.vue'),
        meta: { title: '付款申请单列表' }
      },
      {
        path: 'payments/:id',
        name: 'PaymentDetail',
        component: () => import('@/views/PaymentDetail.vue'),
        meta: { title: '付款申请单详情' }
      },
      {
        path: 'imports',
        name: 'ImportBatches',
        component: () => import('@/views/ImportBatches.vue'),
        meta: { title: '批量导入结果' }
      },
      {
        path: 'imports/:id',
        name: 'ImportBatchDetail',
        component: () => import('@/views/ImportBatchDetail.vue'),
        meta: { title: '导入批次详情' }
      },
      {
        path: 'rectify',
        name: 'RectifyList',
        component: () => import('@/views/RectifyList.vue'),
        meta: { title: '补正工作台' }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach(async (to, from, next) => {
  const userStore = useUserStore()
  const systemStore = useSystemStore()
  await systemStore.ensureLoaded()

  document.title = to.meta.title
    ? `${to.meta.title} - ${systemStore.systemName}`
    : systemStore.systemName

  if (to.meta.requiresAuth && !userStore.isLoggedIn) {
    next('/login')
  } else if (to.path === '/login' && userStore.isLoggedIn) {
    next('/')
  } else {
    next()
  }
})

export default router
