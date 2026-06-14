import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { RoleMap } from '@/utils/constants'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { title: '登录', noAuth: true }
  },
  {
    path: '/',
    component: () => import('@/components/Layout.vue'),
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/Dashboard.vue'),
        meta: { title: '工作台', icon: 'Odometer' }
      },
      {
        path: 'receipts',
        name: 'ReceiptList',
        component: () => import('@/views/ReceiptList.vue'),
        meta: { title: '证照领取单', icon: 'Document' }
      },
      {
        path: 'receipts/:id',
        name: 'ReceiptDetail',
        component: () => import('@/views/ReceiptDetail.vue'),
        meta: { title: '领取单详情', hideMenu: true }
      },
      {
        path: 'batches',
        name: 'BatchList',
        component: () => import('@/views/BatchList.vue'),
        meta: { title: '导入批次', icon: 'Files' }
      },
      {
        path: 'batches/:id',
        name: 'BatchDetail',
        component: () => import('@/views/BatchDetail.vue'),
        meta: { title: '批次详情', hideMenu: true }
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/NotFound.vue'),
    meta: { title: '404', noAuth: true }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const userStore = useUserStore()
  document.title = `${to.meta.title || ''} - 证照领取管理系统`

  if (to.meta.noAuth) {
    next()
    return
  }

  if (!userStore.isLoggedIn) {
    next({ path: '/login', query: { redirect: to.fullPath } })
    return
  }

  if (!userStore.userInfo) {
    userStore.fetchUserInfo().finally(() => next())
    return
  }

  next()
})

router.afterEach(() => {
})

export default router
