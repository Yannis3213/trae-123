import React, { lazy, Suspense } from 'react';
import { createFileRoute, Outlet, createRoute, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';

const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const LoginPage = lazy(() => import('../pages/LoginPage.jsx'));
const ListPage = lazy(() => import('../pages/ListPage.jsx'));
const DetailPage = lazy(() => import('../pages/DetailPage.jsx'));

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">加载中...</div>}>
      <ListPage />
    </Suspense>
  ),
});

const detailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/followup/$id',
  component: () => (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">加载中...</div>}>
      <DetailPage />
    </Suspense>
  ),
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: () => (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">加载中...</div>}>
      <LoginPage />
    </Suspense>
  ),
});

const routeTree = rootRoute.addChildren([indexRoute, detailRoute, loginRoute]);

export default routeTree;
