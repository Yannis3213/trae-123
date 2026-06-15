import { createRoute, createRootRoute } from "@tanstack/react-router";
import RootLayout from "./routes/__root";
import LoginPage from "./routes/login";
import Dashboard from "./routes";
import ReceivablesIndex from "./routes/receivables/index";
import ReceivablesRegistration from "./routes/receivables/registration";
import ReceivablesVerification from "./routes/receivables/verification";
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
});

const receivablesIndexRoute = createRoute({
  getParentRoute: () => receivablesRoute,
  path: "/",
  component: ReceivablesIndex,
});

const receivablesRegistrationRoute = createRoute({
  getParentRoute: () => receivablesRoute,
  path: "registration",
  component: ReceivablesRegistration,
});

const receivablesVerificationRoute = createRoute({
  getParentRoute: () => receivablesRoute,
  path: "verification",
  component: ReceivablesVerification,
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
  receivablesRoute.addChildren([
    receivablesIndexRoute,
    receivablesRegistrationRoute,
    receivablesVerificationRoute,
    receivableDetailRoute,
  ]),
  batchRoute.addChildren([batchDetailRoute]),
]);

export { routeTree };
