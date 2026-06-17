import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { routeTree } from '../app/routeTree.gen';

let router: ReturnType<typeof createTanStackRouter> | null = null;

export function getRouter() {
  if (!router) {
    router = createTanStackRouter({ routeTree });
  }
  return router;
}

export function createRouter() {
  return createTanStackRouter({ routeTree });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createRouter>;
  }
}
