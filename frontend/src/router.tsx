import { createRouter } from '@tanstack/react-start';
import { routeTree } from './routeTree.gen';
import { queryClient } from './utils/queryClient';

export const router = createRouter({
  routeTree,
  context: {
    queryClient,
  },
  defaultPreload: 'intent',
  defaultStaleTime: 0,
  scrollRestoration: true,
});

declare module '@tanstack/react-start' {
  interface Register {
    router: typeof router;
  }
}
