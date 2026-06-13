import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    redirect: '/dashboard'
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: () => import('@/views/Dashboard.vue'),
    meta: { title: '工作台', icon: 'HomeFilled' }
  },
  {
    path: '/applications',
    name: 'ApplicationList',
    component: () => import('@/views/ApplicationList.vue'),
    meta: { title: '申请列表', icon: 'Document' }
  },
  {
    path: '/applications/:id',
    name: 'ApplicationDetail',
    component: () => import('@/views/ApplicationDetail.vue'),
    meta: { title: '申请详情', icon: 'Document' },
    props: true
  },
  {
    path: '/warnings',
    name: 'WarningQueue',
    component: () => import('@/views/WarningQueue.vue'),
    meta: { title: '预警队列', icon: 'Warning' }
  },
  {
    path: '/process',
    name: 'ProcessRecords',
    component: () => import('@/views/ProcessRecords.vue'),
    meta: { title: '处理记录', icon: 'List' }
  },
  {
    path: '/statistics',
    name: 'Statistics',
    component: () => import('@/views/Statistics.vue'),
    meta: { title: '数据统计', icon: 'DataAnalysis' }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 }
  }
})

router.beforeEach((to, from, next) => {
  const title = to.meta?.title
  if (title) {
    document.title = `${title} - 补课申请管理系统`
  } else {
    document.title = '补课申请管理系统'
  }
  next()
})

export default router
