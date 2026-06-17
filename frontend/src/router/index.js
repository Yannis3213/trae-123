import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { title: '登录' }
  },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    redirect: '/acceptance',
    children: [
      {
        path: 'acceptance',
        name: 'Acceptance',
        component: () => import('@/views/AcceptanceList.vue'),
        meta: { title: '药材验收单列表' }
      },
      {
        path: 'acceptance/:id',
        name: 'AcceptanceDetail',
        component: () => import('@/views/AcceptanceDetail.vue'),
        meta: { title: '验收单详情' }
      },
      {
        path: 'statistics',
        name: 'Statistics',
        component: () => import('@/views/Statistics.vue'),
        meta: { title: '统计看板' }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token')
  if (to.path === '/login') {
    next()
  } else if (!token) {
    next('/login')
  } else {
    next()
  }
})

export default router
