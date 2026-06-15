import { createRoute, createRootRoute } from "@tanstack/react-router";
import RootLayout from "./routes/__root";
import LoginPage from "./routes/login";
import Dashboard from "./routes";
import ReceivablesList from "./routes/receivables";
import ReceivableDetail from "./routes/receivables/$id";
import BatchResults from "./routes/batch";
import BatchDetail from "./routes/batch/$id";

const rootRoute = createRootRoute({
  component: RootLayout,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Dashboard,
});

const receivablesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/receivables",
  component: ReceivablesList,
});

const receivableDetailRoute = createRoute({
  getParentRoute: () => receivablesRoute,
  path: "$id",
  component: ReceivableDetail,
});

const batchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/batch",
  component: BatchResults,
});

const batchDetailRoute = createRoute({
  getParentRoute: () => batchRoute,
  path: "$id",
  component: BatchDetail,
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  indexRoute,
  receivablesRoute.addChildren([receivableDetailRoute]),
  batchRoute.addChildren([batchDetailRoute]),
]);

export { routeTree };
