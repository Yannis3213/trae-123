import React from 'react'
import ReactDOM from 'react-dom/client'
import {
  Router,
  RouterProvider,
  createRootRoute,
  createRoute,
} from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/router-devtools'
import { AuthProvider, AppLayout } from './App'
import LoginPage from './pages/Login'
import Dashboard from './pages/Dashboard'
import RecordsList from './pages/Records'
import RecordDetail from './pages/RecordDetail'
import AbnormalRecords from './pages/Abnormal'
import './index.css'

const rootRoute = createRootRoute({
  component: () => (
    <AuthProvider>
      <AppLayout />
      <TanStackRouterDevtools />
    </AuthProvider>
  ),
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LoginPage,
})

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: Dashboard,
})

const recordsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/records',
  component: RecordsList,
})

const recordDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/records/$id',
  component: RecordDetail,
})

const abnormalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/abnormal',
  component: AbnormalRecords,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  dashboardRoute,
  recordsRoute,
  recordDetailRoute,
  abnormalRoute,
])

const router = new Router({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
)
