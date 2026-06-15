import { StartServer, createStartHandler, defaultStreamHandler } from '@tanstack/start/server'
import { createRouter, ServerRouterProvider } from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { routeTree } from './routeTree.gen'

export default createStartHandler({
  createRouter: () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60 * 1000 } },
    })
    const router = createRouter({
      routeTree,
      context: { queryClient },
    })
    return router
  },
})(defaultStreamHandler)
