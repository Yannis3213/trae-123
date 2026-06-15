<script lang="ts">
  import { userStore, roleLabels } from '$lib/store/user';
  import { goto } from '$app/navigation';

  export let onToggleSidebar: () => void;
  
  let showRoleMenu = false;
  let showUserMenu = false;

  const roles = [
    { value: 'REGISTRAR', label: '登记员/客户经理' },
    { value: 'AUDITOR', label: '审核主管/核保专员' },
    { value: 'REVIEWER', label: '复核负责人/业务负责人' }
  ] as const;

  function switchRole(role: 'REGISTRAR' | 'AUDITOR' | 'REVIEWER') {
    userStore.switchRole(role);
    showRoleMenu = false;
    goto('/');
  }

  function logout() {
    userStore.logout();
    goto('/login');
  }
</script>

<nav class="bg-white shadow-sm border-b border-gray-200 h-16 flex items-center justify-between px-4 shrink-0">
  <div class="flex items-center gap-4">
    <button
      on:click={onToggleSidebar}
      class="p-2 rounded-lg hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-colors"
    >
      <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    </button>
    <h1 class="text-xl font-bold text-gray-800">
      <span class="text-primary-600">保险代理公司</span>
      <span class="text-gray-600">-</span>
      月底集中处理理赔案件系统
    </h1>
  </div>

  <div class="flex items-center gap-4">
    <div class="relative">
      <button
        on:click={() => { showRoleMenu = !showRoleMenu; showUserMenu = false; }}
        class="flex items-center gap-2 px-4 py-2 bg-primary-50 text-primary-700 rounded-lg hover:bg-primary-100 transition-colors"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        <span class="font-medium">
          当前角色：{roleLabels[$userStore?.role || 'REGISTRAR']}
        </span>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {#if showRoleMenu}
        <div class="absolute right-0 top-full mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
          <div class="px-4 py-2 text-sm text-gray-500 border-b border-gray-100">切换角色</div>
          {#each roles as role}
            <button
              on:click={() => switchRole(role.value)}
              class="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors {
                $userStore?.role === role.value ? 'bg-primary-50 text-primary-700' : 'text-gray-700'
              }"
            >
              <div class="font-medium">{role.label}</div>
              <div class="text-xs text-gray-500 mt-0.5">{role.value}</div>
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="relative">
      <button
        on:click={() => { showUserMenu = !showUserMenu; showRoleMenu = false; }}
        class="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors"
      >
        <div class="w-9 h-9 rounded-full bg-primary-500 text-white flex items-center justify-center font-medium">
          {$userStore?.name?.charAt(0) || '用'}
        </div>
        <div class="text-left">
          <div class="text-sm font-medium text-gray-700">{$userStore?.name}</div>
          <div class="text-xs text-gray-500">{$userStore?.role}</div>
        </div>
      </button>

      {#if showUserMenu}
        <div class="absolute right-0 top-full mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
          <button
            on:click={logout}
            class="w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-50 transition-colors"
          >
            退出登录
          </button>
        </div>
      {/if}
    </div>
  </div>
</nav>
