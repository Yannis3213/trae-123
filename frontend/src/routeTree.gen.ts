import { Route as rootRoute } from './routes/__root';
import { Route as indexRoute } from './routes/index';
import { Route as dashboardRoute } from './routes/dashboard';
import { Route as requisitionDetailRoute } from './routes/requisitions.$id';

const routeTree = rootRoute.addChildren([
  indexRoute,
  dashboardRoute,
  requisitionDetailRoute,
]);

export { routeTree };
