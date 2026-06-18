import type { RequestHandler } from '@builder.io/qwik-city';

export const onRequest: RequestHandler = async ({ cookie, redirect, pathname }) => {
  const token = cookie.get('auth_token');
  const userStr = cookie.get('auth_user');
  
  if (pathname !== '/login' && pathname !== '/') {
    if (!token || !userStr) {
      throw redirect(302, '/login');
    }
  }
  if (pathname === '/login' && token && userStr) {
    throw redirect(302, '/applications');
  }
};
