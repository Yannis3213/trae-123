import { createStartServer } from '@tanstack/start/server';
import { getRouterManifest } from '@tanstack/start/router-manifest';
import { createRouter } from './app/router.js';

export default createStartServer({
  router: createRouter,
  getRouterManifest,
});
