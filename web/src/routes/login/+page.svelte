<script lang="ts">
  import { goto } from '$app/navigation';
  import { userStore, warningStore } from '$lib/stores';
  import { login } from '$lib/utils/api';
  import { roleDisplayNames } from '$lib/types';
  import type { Role } from '$lib/types';

  let loading = false;
  let errorMsg = '';

  const demoUsers: { username: string; role: Role; name: string; desc: string }[] = [
    {
      username: 'registrar',
      role: 'registrar',
      name: '张登记',
      desc: '负责材料报验单的创建、提交和补正'
    },
    {
      username: 'supervisor',
      role: 'supervisor',
      name: '李审核',
      desc: '负责材料报验单的审核，可通过或退回补正'
    },
    {
      username: 'reviewer',
      role: 'reviewer',
      name: '王复核',
      desc: '负责材料报验单的复核和归档'
    }
  ];

  async function handleLogin(username: string) {
    loading = true;
    errorMsg = '';
    try {
      const res = await login(username);
      if (res.success && res.data) {
        userStore.login(res.data.user);
        warningStore.load();
        goto('/');
      } else {
        errorMsg = res.message;
      }
    } catch (e) {
      errorMsg = '登录失败，请检查后端服务是否启动';
    } finally {
      loading = false;
    }
  }
</script>

<div class="login-page">
  <div class="login-card">
    <div class="login-header">
      <div class="logo">🏗️</div>
      <h1>建筑施工项目部</h1>
      <p>材料报验单管理系统</p>
    </div>

    {#if errorMsg}
      <div class="error-box">{errorMsg}</div>
    {/if}

    <div class="demo-users">
      <h3>选择演示账号登录</h3>
      {#each demoUsers as user}
        <button
          class="user-card"
          on:click={() => handleLogin(user.username)}
          disabled={loading}
        >
          <div class="avatar">{user.name.charAt(0)}</div>
          <div class="user-info">
            <div class="user-name">{user.name}</div>
            <div class="user-role">{roleDisplayNames[user.role]}</div>
            <div class="user-desc">{user.desc}</div>
          </div>
          <div class="arrow">→</div>
        </button>
      {/each}
    </div>

    <div class="tip">
      <p>💡 提示：请确保后端服务已在 8006 端口启动</p>
    </div>
  </div>
</div>

<style>
  .login-page {
    min-height: calc(100vh - 64px);
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    padding: 20px;
  }

  .login-card {
    background: white;
    border-radius: 16px;
    padding: 40px;
    width: 100%;
    max-width: 460px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
  }

  .login-header {
    text-align: center;
    margin-bottom: 30px;
  }

  .logo {
    font-size: 48px;
    margin-bottom: 12px;
  }

  .login-header h1 {
    font-size: 24px;
    color: #1f2937;
    margin: 0 0 6px 0;
  }

  .login-header p {
    color: #6b7280;
    margin: 0;
    font-size: 14px;
  }

  .error-box {
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #dc2626;
    padding: 12px;
    border-radius: 8px;
    margin-bottom: 20px;
    font-size: 14px;
  }

  .demo-users h3 {
    font-size: 15px;
    color: #374151;
    margin: 0 0 16px 0;
    font-weight: 500;
  }

  .user-card {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 16px;
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 10px;
    cursor: pointer;
    transition: all 0.2s;
    margin-bottom: 10px;
    text-align: left;
  }

  .user-card:hover:not(:disabled) {
    background: #eff6ff;
    border-color: #93c5fd;
    transform: translateX(4px);
  }

  .user-card:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .avatar {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: linear-gradient(135deg, #3b82f6, #8b5cf6);
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    font-weight: 600;
    flex-shrink: 0;
  }

  .user-info {
    flex: 1;
    min-width: 0;
  }

  .user-name {
    font-size: 15px;
    font-weight: 600;
    color: #1f2937;
  }

  .user-role {
    font-size: 12px;
    color: #3b82f6;
    margin-top: 2px;
  }

  .user-desc {
    font-size: 12px;
    color: #9ca3af;
    margin-top: 4px;
  }

  .arrow {
    color: #d1d5db;
    font-size: 18px;
  }

  .tip {
    margin-top: 24px;
    padding-top: 20px;
    border-top: 1px solid #f3f4f6;
  }

  .tip p {
    font-size: 12px;
    color: #9ca3af;
    margin: 0;
    text-align: center;
  }
</style>
