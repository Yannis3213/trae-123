<script>
  import { goto } from '$app/navigation';
  import { auth } from '$stores/auth';
  import api from '$lib/api';

  let username = '';
  let password = '';
  let loading = false;
  let errMsg = '';

  const demoUsers = [
    { username: 'registrar', name: '李小雅（疗程卡登记员）' },
    { username: 'auditor', name: '王审核（疗程卡审核主管）' },
    { username: 'reviewer', name: '张复核（美容连锁门店复核负责人）' },
    { username: 'manager', name: '陈店长（门店店长）' }
  ];

  function fillDemo(u) {
    username = u;
    password = '123456';
  }

  async function doLogin() {
    if (!username || !password) {
      errMsg = '请输入用户名和密码';
      return;
    }
    loading = true;
    errMsg = '';
    try {
      const data = await api.post('/auth/login', { username, password });
      auth.login(data.token, data.user);
      goto('/');
    } catch (e) {
      errMsg = e.message;
    } finally {
      loading = false;
    }
  }
</script>

<div class="login-page">
  <div class="login-box">
    <h1>💄 美容连锁门店</h1>
    <div class="sub">月底集中处理疗程卡记录系统</div>
    {#if errMsg}
      <div class="alert danger">{errMsg}</div>
    {/if}
    <div class="form-row">
      <label>用户名</label>
      <input bind:value={username} placeholder="registrar / auditor / reviewer / manager" on:keydown={(e) => e.key === 'Enter' && doLogin()} />
    </div>
    <div class="form-row">
      <label>密码</label>
      <input type="password" bind:value={password} placeholder="123456" on:keydown={(e) => e.key === 'Enter' && doLogin()} />
    </div>
    <div class="form-actions">
      <button class="btn" disabled={loading} on:click={doLogin}>{loading ? '登录中...' : '登 录'}</button>
    </div>
    <div class="demo-list" style="margin-top: 20px;">
      <h5>演示账号（密码统一为 123456，点击快速填充）</h5>
      <div class="demo">
        {#each demoUsers as d}
          <button on:click={() => fillDemo(d.username)}>{d.name}</button>
        {/each}
      </div>
    </div>
  </div>
</div>
