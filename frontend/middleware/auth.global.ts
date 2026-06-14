export default defineNuxtRouteMiddleware((to) => {
  const auth = useAuthStore()
  auth.initializeFromStorage()

  const publicRoutes = ['/login']
  const isPublicRoute = publicRoutes.includes(to.path)

  if (!auth.isLoggedIn && !isPublicRoute) {
    return navigateTo('/login')
  }

  if (auth.isLoggedIn && to.path === '/login') {
    return navigateTo('/')
  }
})
