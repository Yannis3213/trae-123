export default defineNuxtRouteMiddleware((to, from) => {
  const { isLoggedIn, fetchUser } = useAuth();

  if (process.client && !isLoggedIn.value && to.path !== '/login') {
    return navigateTo('/login');
  }
});
