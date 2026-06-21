<script lang="ts">
  import { goto } from '$app/navigation';
  import { setCurrentUser } from '$lib/stores';
  import type { User } from '$lib/types';

  let selectedUser = '';
  let users: User[] = [];
  let loading = false;
  let error = '';

  async function loadUsers() {
    loading = true;
    error = '';
    try {
      const res = await fetch('/api/users');
      users = await res.json();
      if (users.length > 0 && !selectedUser) {
        selectedUser = users[0].id;
      }
    } catch (e) {
      error = '加载用户失败，请确保后端服务已启动（端口 8001）';
    } finally {
      loading = false;
    }
  }

  function login() {
    const user = users.find((u) => u.id === selectedUser);
    if (user) {
      setCurrentUser(user);
      goto('/reservations');
    }
  }

  $: roleLabel = (() => {
    const u = users.find((x) => x.id === selectedUser);
    return u ? `${u.name} - ${u.role} (${u.college})` : '';
  })();

  loadUsers();
</script>

<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#1e3a8a 0%,#3b82f6 100%);padding:24px;">
  <div class="card" style="max-width:420px;width:100%;">
    <div style="text-align:center;margin-bottom:24px;">
      <div style="font-size:32px;font-weight:600;color:var(--color-primary);margin-bottom:8px;">
        🧪 高校实验室预约系统
      </div>
      <div style="color:var(--color-text-muted);">历史记录追溯 · 实验预约单管理</div>
    </div>

    {#if loading}
      <div class="alert alert-warning">正在加载演示账号...</div>
    {/if}
    {#if error}
      <div class="alert alert-error">{error}</div>
    {/if}

    <div class="form-group">
      <label class="form-label">选择演示账号 <span class="required">*</span></label>
      <select class="form-select" bind:value={selectedUser}>
        {#each users as u}
          <option value={u.id}>{u.name} - {u.role} ({u.college})</option>
        {/each}
      </select>
    </div>

    {#if selectedUser && roleLabel}
      <div style="padding:12px;background:#eff6ff;border-radius:8px;margin-bottom:16px;font-size:13px;color:#1e40af;">
        <div style="font-weight:500;margin-bottom:4px;">当前选择：</div>
        <div>{roleLabel}</div>
      </div>
    {/if}

    <div class="form-group" style="margin-bottom:0;">
      <button class="btn btn-primary" style="width:100%;justify-content:center;" on:click={login} disabled={!selectedUser || loading}>
        登 录 系 统
      </button>
    </div>

    <div style="margin-top:20px;padding:12px;background:#f9fafb;border-radius:8px;font-size:12px;color:var(--color-text-muted);line-height:1.8;">
      <div style="font-weight:500;margin-bottom:4px;color:var(--color-text);">演示账号说明：</div>
      <div>• 实验助教：创建实验预约单、提交补正记录</div>
      <div>• 实验室管理员：处理预约（待派发 → 处理中）</div>
      <div>• 学院负责人：复核并关闭（处理中 → 已关闭）</div>
    </div>
  </div>
</div>
