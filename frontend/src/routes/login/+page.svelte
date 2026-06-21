<script lang="ts">
  import { api } from '$lib/api';
  import { currentUser } from '$lib/stores';
  import { goto } from '$app/navigation';
  import type { User, UserRole } from '$lib/types';
  import { onMount } from 'svelte';

  let users: User[] = [];
  let selectedUsername = '';
  let loading = true;
  let error = '';

  onMount(async () => {
    try {
      users = await api.users();
      if (users.length > 0) selectedUsername = users[0].username;
    } catch (e: any) {
      error = e?.body?.error ?? '加载用户列表失败';
    } finally {
      loading = false;
    }
  });

  function roleLabel(role: UserRole) {
    const map: Record<UserRole, string> = {
      hr_specialist: '人事专员',
      salary_supervisor: '薪酬主管',
      hrbp_manager: 'HRBP负责人',
    };
    return map[role];
  }

  async function login() {
    error = '';
    const user = users.find((u) => u.username === selectedUsername);
    if (!user) {
      error = '请选择用户';
      return;
    }
    currentUser.set({ username: user.username, role: user.role, name: user.name });
    goto('/');
  }
</script>

<div class="flex-center" style="min-height:100vh; background: linear-gradient(135deg,#1e3a8a 0%, #1e40af 50%, #0c4a6e 100%);">
  <div class="card" style="width: 420px; padding: 32px;">
    <h2 style="text-align: center; margin: 0 0 8px 0;">企业人事共享中心</h2>
    <p style="text-align: center; color: var(--color-text-muted); margin: 0 0 24px 0;">月底集中处理异动申请系统</p>

    {#if error}
      <div class="alert alert-error">{error}</div>
    {/if}

    <div class="form-group">
      <label class="form-label">选择演示账号</label>
      <select class="form-select" bind:value={selectedUsername} disabled={loading}>
        {#each users as user}
          <option value={user.username}>{user.name}（{roleLabel(user.role)}）- {user.department}</option>
        {/each}
      </select>
    </div>

    <button class="btn btn-primary btn-lg w-full" on:click={login} disabled={loading}>
      {loading ? '加载中...' : '登录系统'}
    </button>

    <div class="divider"></div>

    <div class="text-sm text-muted">
      <p style="margin: 0 0 6px;"><strong>演示账号说明：</strong></p>
      <ul style="margin: 0; padding-left: 18px;">
        <li><strong>张人事（hr_zhang）</strong> - 人事专员：维护入口数据、登记异动申请、补正信息</li>
        <li><strong>李薪酬（salary_li）</strong> - 薪酬主管：核对调岗调薪、校验预算</li>
        <li><strong>王HRBP（hrbp_wang）</strong> - HRBP负责人：确认生效结果、归档</li>
      </ul>
    </div>
  </div>
</div>
