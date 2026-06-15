import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { AuthProvider } from "./lib/auth-context";

export function createRouter() {
  const router = createTanStackRouter({
    routeTree,
    context: {},
    defaultPreload: "intent",
    Wrap: ({ children }) => <AuthProvider>{children}</AuthProvider>,
  });

  return router;
}

export default createRouter;

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createRouter>;
  }
}
