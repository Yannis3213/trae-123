import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@/stores/user'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/LoginView.vue'),
    meta: { requiresAuth: false }
  },
  {
    path: '/',
    component: () => import('@/views/HomeView.vue'),
    meta: { requiresAuth: true },
    redirect: '/materials',
    children: [
      {
        path: 'materials',
        name: 'MaterialList',
        component: () => import('@/views/MaterialListView.vue'),
        meta: { title: '诉讼材料单列表' }
      },
      {
        path: 'materials/:id',
        name: 'MaterialDetail',
        component: () => import('@/views/MaterialDetailView.vue'),
        meta: { title: '诉讼材料单详情' }
      },
      {
        path: 'evidence',
        name: 'Evidence',
        component: () => import('@/views/EvidenceView.vue'),
        meta: { title: '证据清单管理' }
      },
      {
        path: 'tracking',
        name: 'CaseTracking',
        component: () => import('@/views/CaseTrackingView.vue'),
        meta: { title: '立案跟踪' }
      },
      {
        path: 'statistics',
        name: 'Statistics',
        component: () => import('@/views/StatisticsView.vue'),
        meta: { title: '统计看板' }
      },
      {
        path: 'batch-import',
        name: 'BatchImport',
        component: () => import('@/views/BatchImportView.vue'),
        meta: { title: '批量导入结果' }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const userStore = useUserStore()
  if (to.meta.requiresAuth !== false && !userStore.token) {
    next('/login')
  } else {
    next()
  }
})

export default router
