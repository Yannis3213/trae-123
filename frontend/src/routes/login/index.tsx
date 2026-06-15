import { component$, useStore, $ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { authApi } from '~/api';

interface LoginForm {
  username: string;
  password: string;
  loading: boolean;
  error: string;
}

export default component$(() => {
  const nav = useNavigate();
  const form = useStore<LoginForm>({
    username: 'sales01',
    password: 'sales123',
    loading: false,
    error: '',
  });

  const handleSubmit = $(async (e: Event) => {
    e.preventDefault();
    form.loading = true;
    form.error = '';
    try {
      await authApi.login(form.username, form.password);
      nav('/');
    } catch (err: any) {
      form.error = err.message || '登录失败';
    } finally {
      form.loading = false;
    }
  });

  return (
    <div class="login-page">
      <div class="login-card">
        <h1 class="login-title">订舱申请系统</h1>
        <p class="login-subtitle">外贸公司批量导入后校验订舱申请平台</p>

        {form.error && (
          <div class="alert alert-error">{form.error}</div>
        )}

        <form onSubmit$={handleSubmit}>
          <div class="form-item">
            <label class="form-label">用户名</label>
            <input
              type="text"
              class="form-input"
              value={form.username}
              onInput$={(e: any) => (form.username = e.target.value)}
              placeholder="请输入用户名"
            />
          </div>

          <div class="form-item">
            <label class="form-label">密码</label>
            <input
              type="password"
              class="form-input"
              value={form.password}
              onInput$={(e: any) => (form.password = e.target.value)}
              placeholder="请输入密码"
            />
          </div>

          <button
            type="submit"
            class="btn btn-primary btn-block"
            disabled={form.loading}
          >
            {form.loading ? '登录中...' : '登录'}
          </button>
        </form>

        <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #eee' }}>
          <p style={{ fontSize: '13px', color: '#888', marginBottom: '8px' }}>演示账号：</p>
          <div style={{ fontSize: '12px', color: '#666', lineHeight: 1.8 }}>
            <div>外贸业务员：sales01 / sales123</div>
            <div>单证主管：doc01 / doc123</div>
            <div>业务经理：manager01 / manager123</div>
          </div>
        </div>
      </div>
    </div>
  );
});
