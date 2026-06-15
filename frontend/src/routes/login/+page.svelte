<script lang="ts">
  import { userStore } from '$lib/store/user';
  import { goto } from '$app/navigation';
  import { authApi } from '$lib/api/cases';
  import type { Role } from '$lib/types';

  let loading = false;
  let error = '';
  let selectedRole: Role = 'REGISTRAR';

  const roleUsernames: Record<Role, string> = {
    REGISTRAR: 'registrar1',
    AUDITOR: 'auditor1',
    REVIEWER: 'reviewer1'
  };

  const roles = [
    { value: 'REGISTRAR', label: '理赔案件登记员（客户经理）', desc: '发起/补正理赔案件，管理报案材料和补正附件', username: 'registrar1' },
    { value: 'AUDITOR', label: '理赔案件审核主管（核保专员）', desc: '核验报案材料、补正附件，确认赔付材料', username: 'auditor1' },
    { value: 'REVIEWER', label: '保险代理公司复核负责人', desc: '复核归档案件，执行逾期批量推进', username: 'reviewer1' }
  ] as const;

  async function handleLogin() {
    loading = true;
    error = '';
    try {
      const username = roleUsernames[selectedRole];
      const user = await authApi.login(username);
      userStore.login(user, username);
      goto('/');
    } catch (e: any) {
      error = e.message || '登录失败，请重试';
    } finally {
      loading = false;
    }
  }
</script>

<div class="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center p-4">
  <div class="w-full max-w-md">
    <div class="text-center mb-8">
      <div class="w-16 h-16 bg-white rounded-2xl shadow-lg flex items-center justify-center mx-auto mb-4">
        <svg class="w-10 h-10 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      </div>
      <h1 class="text-2xl font-bold text-white mb-2">保险代理公司</h1>
      <p class="text-blue-100">月底集中处理理赔案件系统</p>
    </div>

    <div class="bg-white rounded-2xl shadow-xl p-8">
      <h2 class="text-xl font-semibold text-gray-800 mb-6 text-center">角色登录</h2>

      {#if error}
        <div class="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>
      {/if}

      <div class="space-y-3 mb-6">
        <p class="text-sm font-medium text-gray-700">选择登录角色：</p>
        {#each roles as role}
          <button
            on:click={() => selectedRole = role.value}
            class="w-full text-left p-4 border-2 rounded-xl transition-all {
              selectedRole === role.value
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-200 hover:border-gray-300'
            }">
            <div class="font-medium text-gray-800">{role.label}</div>
            <div class="text-sm text-gray-500 mt-1">{role.desc}</div>
            <div class="text-xs text-blue-600 mt-1">登录用户名：{role.username}</div>
          </button>
        {/each}
      </div>

      <button
        on:click={handleLogin}
        disabled={loading}
        class="w-full py-3 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition-colors disabled:opacity-50">
        {loading ? '登录中...' : '进入系统'}
      </button>

      <p class="text-xs text-gray-400 text-center mt-4">
        演示系统，无需密码，选择角色后直接登录
      </p>
    </div>
  </div>
</div>
