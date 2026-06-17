import React from 'react';
import ReactDOM from 'react-dom/client';
import { createStartClient } from '@tanstack/react-start/client';
import { RouterProvider, createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';
import '../src/styles/global.css';

const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

createStartClient({
  router,
});
