import type { ReactNode } from 'react'
import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from '@tanstack/react-router'
import { AuthProvider, useAuth } from '../lib/auth'
import { Layout } from '../components/Layout'
import '../app.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: '4S店备件订单系统' },
    ],
  }),
  component: RootComponent,
})

function RootComponent() {
  return (
    <AuthProvider>
      <RootInner />
    </AuthProvider>
  )
}

function RootInner() {
  const { isAuthenticated } = useAuth()

  return (
    <RootDocument>
      {isAuthenticated ? (
        <Layout>
          <Outlet />
        </Layout>
      ) : (
        <Outlet />
      )}
    </RootDocument>
  )
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
