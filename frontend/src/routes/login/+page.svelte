<script>
  import { auth } from '$lib/stores/auth';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';

  let username = '';
  let password = '';
  let error = '';
  let loading = false;

  const handleSubmit = async (e) => {
    e.preventDefault();
    error = '';

    if (!username || !password) {
      error = '请输入用户名和密码';
      return;
    }

    loading = true;
    try {
      const result = await auth.login(username, password);
      if (result.success) {
        goto('/');
      } else {
        error = result.error;
      }
    } catch (err) {
      error = err.message || '登录失败';
    } finally {
      loading = false;
    }
  };

  onMount(() => {
    if ($auth.isAuthenticated) {
      goto('/');
    }
  });
</script>

<div class="login-container">
  <div class="login-card">
    <div class="login-header">
      <div class="logo-icon">👁️</div>
      <h1>眼科诊所检查记录系统</h1>
      <p>请登录您的账户</p>
    </div>

    <form class="login-form" on:submit={handleSubmit}>
      {#if error}
        <div class="error-message">{error}</div>
      {/if}

      <div class="form-group">
        <label for="username">用户名</label>
        <input
          id="username"
          type="text"
          bind:value={username}
          placeholder="请输入用户名"
          disabled={loading}
          autocomplete="username"
        />
      </div>

      <div class="form-group">
        <label for="password">密码</label>
        <input
          id="password"
          type="password"
          bind:value={password}
          placeholder="请输入密码"
          disabled={loading}
          autocomplete="current-password"
        />
      </div>

      <button type="submit" class="login-btn" disabled={loading}>
        {loading ? '登录中...' : '登 录'}
      </button>
    </form>

    <div class="login-footer">
      <p>测试账号：</p>
      <div class="test-accounts">
        <span>验光师: yanguangshi / 123456</span>
        <span>眼科医生: yanke / 123456</span>
        <span>运营主管: yunying / 123456</span>
      </div>
    </div>
  </div>
</div>

<style>
  .login-container {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    padding: 20px;
  }

  .login-card {
    width: 100%;
    max-width: 420px;
    background: white;
    border-radius: 16px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    overflow: hidden;
  }

  .login-header {
    padding: 40px 40px 20px;
    text-align: center;
    background: linear-gradient(135deg, #1e3a5f 0%, #1e40af 100%);
    color: white;
  }

  .logo-icon {
    font-size: 48px;
    margin-bottom: 12px;
  }

  .login-header h1 {
    margin: 0 0 8px 0;
    font-size: 22px;
    font-weight: 600;
  }

  .login-header p {
    margin: 0;
    opacity: 0.8;
    font-size: 14px;
  }

  .login-form {
    padding: 30px 40px 20px;
  }

  .error-message {
    background: #fef2f2;
    color: #dc2626;
    padding: 12px 16px;
    border-radius: 8px;
    margin-bottom: 20px;
    font-size: 14px;
  }

  .form-group {
    margin-bottom: 20px;
  }

  .form-group label {
    display: block;
    margin-bottom: 8px;
    font-size: 14px;
    font-weight: 500;
    color: #374151;
  }

  .form-group input {
    width: 100%;
    padding: 12px 16px;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    font-size: 15px;
    outline: none;
    transition: all 0.2s;
  }

  .form-group input:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
  }

  .form-group input::placeholder {
    color: #9ca3af;
  }

  .form-group input:disabled {
    background: #f9fafb;
    cursor: not-allowed;
  }

  .login-btn {
    width: 100%;
    padding: 14px;
    background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
    color: white;
    border: none;
    border-radius: 8px;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
    margin-top: 10px;
  }

  .login-btn:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(37, 99, 235, 0.4);
  }

  .login-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .login-footer {
    padding: 20px 40px 30px;
    background: #f9fafb;
    border-top: 1px solid #e5e7eb;
  }

  .login-footer p {
    margin: 0 0 8px 0;
    font-size: 13px;
    color: #6b7280;
  }

  .test-accounts {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .test-accounts span {
    font-size: 12px;
    color: #9ca3af;
    font-family: monospace;
  }
</style>
