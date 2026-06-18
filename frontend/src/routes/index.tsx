import { component$ } from '@builder.io/qwik';
import { routeLoader$, redirect } from '@builder.io/qwik-city';

export const useRootLoader = routeLoader$(({ cookie }) => {
  const token = cookie.get('auth_token');
  if (token) {
    throw redirect(302, '/applications');
  }
  throw redirect(302, '/login');
});

export default component$(() => {
  return <div></div>;
});
