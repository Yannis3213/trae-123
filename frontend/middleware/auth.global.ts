export default defineNuxtRouteMiddleware((to) => {
  const auth = useAuthStore();
  const whiteList = ['/login'];

  if (!auth.isLoggedIn && !whiteList.includes(to.path)) {
    return navigateTo('/login');
  }

  if (auth.isLoggedIn && to.path === '/login') {
    return navigateTo('/');
  }
});
