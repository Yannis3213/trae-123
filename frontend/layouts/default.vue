<template>
  <div class="min-h-screen bg-gray-50">
    <header class="bg-white shadow-sm border-b border-gray-200">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex justify-between items-center h-16">
          <div class="flex items-center">
            <div class="flex-shrink-0">
              <h1 class="text-xl font-bold text-blue-600">🏥 养老护理院护理计划单系统</h1>
            </div>
            <nav v-if="isLoggedIn" class="ml-8 flex space-x-4">
              <NuxtLink
                to="/care-plans"
                class="text-gray-700 hover:text-blue-600 px-3 py-2 text-sm font-medium"
                :class="{ 'text-blue-600 border-b-2 border-blue-600': route.path.startsWith('/care-plans') }"
              >
                护理计划单
              </NuxtLink>
              <NuxtLink
                v-if="hasRole('registrar', 'admin')"
                to="/appeals"
                class="text-gray-700 hover:text-blue-600 px-3 py-2 text-sm font-medium"
                :class="{ 'text-blue-600 border-b-2 border-blue-600': route.path.startsWith('/appeals') }"
              >
                异常申诉
              </NuxtLink>
            </nav>
          </div>
          <div v-if="isLoggedIn" class="flex items-center space-x-4">
            <div class="text-sm text-gray-600">
              <span class="font-medium text-gray-900">{{ user?.name }}</span>
              <span class="ml-2 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs rounded">
                {{ roleLabel }}
              </span>
            </div>
            <button
              @click="logout"
              class="text-sm text-gray-500 hover:text-gray-700"
            >
              退出
            </button>
          </div>
        </div>
      </div>
    </header>

    <main class="py-6">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <slot />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
const { user, isLoggedIn, roleLabel, hasRole, logout, fetchUser } = useAuth();
const route = useRoute();

onMounted(async () => {
  if (!user.value) {
    await fetchUser();
  }
});
</script>
