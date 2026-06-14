<template>
  <div class="header-right">
    <select class="role-switch-select" :value="currentUsername" @change="onSwitch">
      <option v-for="u in authUsers" :key="u.username" :value="u.username">
        {{ u.display_name }}
      </option>
    </select>
    <span v-if="currentUser" :class="['role-badge', `role-${currentRole}`]">
      {{ roleDisplayName }}
    </span>
  </div>
</template>

<script setup lang="ts">
const { currentUser, currentRole, roleDisplayName, login, authUsers } = useAuth()

const currentUsername = computed(() => {
  const user = authUsers.find(u => u.role === currentRole.value)
  return user?.username || ''
})

const onSwitch = async (e: Event) => {
  const target = e.target as HTMLSelectElement
  try {
    await login(target.value)
  } catch (err: any) {
    alert(err.message || '切换角色失败')
  }
}
</script>
