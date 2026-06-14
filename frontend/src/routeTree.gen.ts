/* eslint-disable */

import { Route as rootRoute } from './routes/__root';
import { Route as LoginRoute } from './routes/login';
import { Route as IndexRoute } from './routes/index';
import { Route as CreateRoute } from './routes/create';
import { Route as BatchRoute } from './routes/batch';
import { Route as OrderIdRoute } from './routes/orders/$id';

const routeTree = rootRoute.addChildren([
  LoginRoute,
  IndexRoute,
  CreateRoute,
  BatchRoute,
  OrderIdRoute,
]);

declare module '@tanstack/react-router' {
  interface Register {
    routeTree: typeof routeTree;
  }
}

export default routeTree;
export { routeTree };
