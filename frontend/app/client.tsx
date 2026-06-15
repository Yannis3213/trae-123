import React from 'react';
import { ClientOnly, createStartClient } from '@tanstack/start/client';
import { RouterProvider } from '@tanstack/react-router';
import { createRouter } from './router.js';

export default createStartClient(() => {
  const router = createRouter();
  return (
    <ClientOnly>
      <RouterProvider router={router} />
    </ClientOnly>
  );
});
