<script>
  import { goto } from '$app/navigation';
  import { login, setCurrentUser, getCurrentUser } from '$lib/api';
  import { onMount } from 'svelte';

  let username = '';
  let password = '';
  let loading = false;
  let error = '';

  const demoAccounts = [
    { username: 'zhujun', name: '朱骏', role: '项目助理（缺陷处理登记员）' },
    { username: 'chenggong', name: '程功', role: '开发负责人（缺陷处理审核主管）' },
    { username: 'mengxiang', name: '孟翔', role: '交付经理（复核负责人）' }
  ];

  onMount(() => {
    if (getCurrentUser()) {
      goto('/defects');
    }
  });

  async function handleLogin() {
    if (!username || !password) {
      error = '请输入用户名和密码';
      return;
    }

    loading = true;
    error = '';

    try {
      const result = await login(username, password);
      if (result.success) {
        setCurrentUser(result.user);
        goto('/defects');
      }
    } catch (e) {
      error = e.message || '登录失败';
    } finally {
      loading = false;
    }
  }

  function quickLogin(account) {
    username = account.username;
    password = account.username + '123';
  }
</script>

<div class="login-page">
  <div class="login-card">
    <div class="login-header">
      <h1>软件外包项目组</h1>
      <h2>月底集中处理缺陷处理单系统</h2>
    </div>
    
    <form class="login-form" on:submit|preventDefault={handleLogin}>
      <div class="form-group">
        <label>用户名</label>
        <input 
          type="text" 
          bind:value={username}
          placeholder="请输入用户名"
          disabled={loading}
        />
      </div>
      
      <div class="form-group">
        <label>密码</label>
        <input 
          type="password" 
          bind:value={password}
          placeholder="请输入密码"
          disabled={loading}
          on:keydown={(e) => e.key === 'Enter' && handleLogin()}
        />
      </div>

      {#if error}
        <div class="error-message">{error}</div>
      {/if}

      <button type="submit" class="login-btn" disabled={loading}>
        {loading ? '登录中...' : '登 录'}
      </button>
    </form>

    <div class="demo-section">
      <h3>演示账号</h3>
      <div class="demo-accounts">
        {#each demoAccounts as account}
          <div class="demo-account" on:click={() => quickLogin(account)}>
            <span class="demo-name">{account.name}</span>
            <span class="demo-role">{account.role}</span>
          </div>
        {/each}
      </div>
      <p class="demo-tip">点击账号可快速填充，密码为：用户名 + 123</p>
    </div>
  </div>
</div>

<style>
  .login-page {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #1e3a5f 0%, #2c5282 50%, #3182ce 100%);
    padding: 20px;
  }

  .login-card {
    width: 100%;
    max-width: 420px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    padding: 40px;
  }

  .login-header {
    text-align: center;
    margin-bottom: 32px;
  }

  .login-header h1 {
    font-size: 20px;
    color: #1a365d;
    margin: 0 0 8px 0;
    font-weight: 600;
  }

  .login-header h2 {
    font-size: 16px;
    color: #4a5568;
    margin: 0;
    font-weight: 400;
  }

  .login-form {
    margin-bottom: 24px;
  }

  .form-group {
    margin-bottom: 20px;
  }

  .form-group label {
    display: block;
    margin-bottom: 8px;
    color: #2d3748;
    font-size: 14px;
    font-weight: 500;
  }

  .form-group input {
    width: 100%;
    padding: 12px 14px;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    font-size: 14px;
    box-sizing: border-box;
    transition: border-color 0.2s;
  }

  .form-group input:focus {
    outline: none;
    border-color: #3182ce;
    box-shadow: 0 0 0 3px rgba(49, 130, 206, 0.1);
  }

  .form-group input:disabled {
    background: #f7fafc;
  }

  .error-message {
    padding: 10px 12px;
    background: #fff5f5;
    border: 1px solid #feb2b2;
    color: #c53030;
    border-radius: 6px;
    font-size: 13px;
    margin-bottom: 16px;
  }

  .login-btn {
    width: 100%;
    padding: 12px;
    background: linear-gradient(135deg, #2c5282 0%, #3182ce 100%);
    color: white;
    border: none;
    border-radius: 6px;
    font-size: 15px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .login-btn:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(49, 130, 206, 0.4);
  }

  .login-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .demo-section {
    border-top: 1px solid #e2e8f0;
    padding-top: 20px;
  }

  .demo-section h3 {
    font-size: 13px;
    color: #718096;
    margin: 0 0 12px 0;
    font-weight: 500;
  }

  .demo-accounts {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .demo-account {
    padding: 10px 12px;
    background: #f7fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    transition: all 0.2s;
  }

  .demo-account:hover {
    background: #edf2f7;
    border-color: #cbd5e0;
  }

  .demo-name {
    font-size: 14px;
    color: #2d3748;
    font-weight: 500;
  }

  .demo-role {
    font-size: 12px;
    color: #718096;
  }

  .demo-tip {
    margin: 12px 0 0 0;
    font-size: 12px;
    color: #a0aec0;
    text-align: center;
  }
</style>
