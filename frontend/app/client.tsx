import { createRouter } from '@tanstack/react-router'
import { StartClient } from '@tanstack/start/client'
import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { routeTree } from './routeTree.gen'

const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  scrollRestoration: true,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

function ClientApp() {
  return (
    <StrictMode>
      <StartClient router={router} />
    </StrictMode>
  )
}

hydrateRoot(document, <ClientApp />)
