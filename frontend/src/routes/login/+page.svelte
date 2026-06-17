<script>
  import { goto } from '$app/navigation';
  import { user, toast } from '$lib/stores';
  import { onMount } from 'svelte';

  let username = '';
  let password = '';
  let loading = false;

  onMount(async () => {
    const u = await user.fetchCurrent();
    if (u) {
      goto('/applications');
    }
  });

  async function handleLogin(e) {
    e.preventDefault();
    if (!username || !password) {
      toast.error('请输入用户名和密码');
      return;
    }

    loading = true;
    try {
      await user.login(username, password);
      toast.success('登录成功');
      goto('/applications');
    } catch (err) {
      toast.error(err.message || '登录失败');
    } finally {
      loading = false;
    }
  }

  const demoAccounts = [
    { username: 'jizhuan', role: '计调专员' },
    { username: 'daoyou', role: '导游主管' },
    { username: 'yunying', role: '运营负责人' },
    { username: 'gongyingshang', role: '供应商结算' },
    { username: 'fapiao', role: '发票核对' },
    { username: 'fukuan', role: '付款申请' },
  ];

  function quickLogin(account) {
    username = account.username;
    password = '123456';
  }
</script>

<div class="login-page">
  <div class="login-card">
    <div class="login-header">
      <div class="logo-icon">🏖️</div>
      <h1>旅行社结算申请单校验系统</h1>
      <p>批量导入后校验 · 补正 · 办理 · 复核</p>
    </div>

    <form class="login-form" on:submit={handleLogin}>
      <div class="form-group">
        <label>用户名</label>
        <input type="text" bind:value={username} placeholder="请输入用户名" />
      </div>
      <div class="form-group">
        <label>密码</label>
        <input type="password" bind:value={password} placeholder="请输入密码" />
      </div>
      <button type="submit" class="primary" disabled={loading}>
        {loading ? '登录中...' : '登 录'}
      </button>
    </form>

    <div class="demo-section">
      <div class="demo-title">演示账号（密码均为 123456）</div>
      <div class="demo-grid">
        {#each demoAccounts as account}
          <button class="demo-btn" on:click={() => quickLogin(account)}>
            <span class="demo-role">{account.role}</span>
            <span class="demo-user">{account.username}</span>
          </button>
        {/each}
      </div>
    </div>
  </div>
</div>

<style>
  .login-page {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    padding: 20px;
  }

  .login-card {
    background: white;
    border-radius: 16px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    padding: 40px;
    width: 100%;
    max-width: 420px;
  }

  .login-header {
    text-align: center;
    margin-bottom: 32px;
  }

  .logo-icon {
    font-size: 48px;
    margin-bottom: 12px;
  }

  .login-header h1 {
    font-size: 20px;
    font-weight: 700;
    color: var(--gray-900);
    margin-bottom: 8px;
  }

  .login-header p {
    color: var(--gray-500);
    font-size: 13px;
  }

  .login-form {
    margin-bottom: 24px;
  }

  .form-group {
    margin-bottom: 16px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .form-group label {
    font-weight: 500;
    color: var(--gray-700);
    font-size: 13px;
  }

  .login-form button {
    width: 100%;
    padding: 12px;
    font-size: 15px;
    font-weight: 600;
  }

  .demo-section {
    border-top: 1px solid var(--gray-200);
    padding-top: 20px;
  }

  .demo-title {
    font-size: 13px;
    color: var(--gray-500);
    margin-bottom: 12px;
    text-align: center;
  }

  .demo-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }

  .demo-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 10px;
    border: 1px solid var(--gray-200);
    border-radius: 8px;
    background: var(--gray-50);
    cursor: pointer;
    transition: all 0.2s;
  }

  .demo-btn:hover {
    background: var(--primary);
    border-color: var(--primary);
    color: white;
  }

  .demo-role {
    font-size: 12px;
    font-weight: 500;
  }

  .demo-user {
    font-size: 11px;
    opacity: 0.7;
  }
</style>
