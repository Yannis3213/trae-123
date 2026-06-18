import { StrictMode, startTransition } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { getRouter } from './router'

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <RouterProvider router={getRouter()} />
    </StrictMode>,
  )
})
