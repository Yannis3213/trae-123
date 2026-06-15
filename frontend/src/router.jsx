import { createRouter } from '@tanstack/react-router';
import { rootRoute } from './routes/__root.jsx';
import { indexRoute } from './routes/index.jsx';
import { loginRoute } from './routes/login.jsx';
import { detailRoute } from './routes/followup-$id.jsx';

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  detailRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
});
