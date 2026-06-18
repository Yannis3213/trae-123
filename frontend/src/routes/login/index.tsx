import { component$, useStylesScoped$, $, useSignal } from '@builder.io/qwik';
import { Form, routeAction$, z, zod$ } from '@builder.io/qwik-city';
import { api } from '~/api';

export const useLoginAction = routeAction$(
  async (data, { cookie, redirect }) => {
    try {
      const result = await api.login(data.username, data.password);
      cookie.set('auth_token', result.access_token, { path: '/', httpOnly: false, maxAge: 60 * 60 * 24 });
      cookie.set('auth_user', JSON.stringify(result.user), { path: '/', httpOnly: false, maxAge: 60 * 60 * 24 });
      throw redirect(302, '/applications');
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  },
  zod$({
    username: z.string().min(1, '请输入用户名'),
    password: z.string().min(1, '请输入密码'),
  })
);

export default component$(() => {
  const action = useLoginAction();
  const errorMsg = useSignal('');

  const onSubmit$ = $(async (e: Event, form: HTMLFormElement) => {
    errorMsg.value = '';
  });

  return (
    <div class="login-page">
      <div class="login-box">
        <h2>长租公寓退租管理</h2>
        <div class="subtitle">月底集中处理退租申请系统</div>

        <Form action={action} onSubmit$={onSubmit$}>
          <div class="form-row">
            <label>用户名</label>
            <input type="text" name="username" placeholder="请输入用户名" />
          </div>
          <div class="form-row">
            <label>密码</label>
            <input type="password" name="password" placeholder="请输入密码" />
          </div>

          {(action.value?.error || errorMsg.value) && (
            <div class="alert alert-error">{action.value?.error || errorMsg.value}</div>
          )}

          <button type="submit" class="btn btn-primary" style={{ width: '100%', padding: '10px', fontSize: '15px', marginTop: '8px' }}>
            登录
          </button>
        </Form>

        <div class="tip">
          <div style={{ marginBottom: '8px', fontWeight: 600 }}>演示账号：</div>
          <div>租务专员：<b>rental1</b> / 123456</div>
          <div>维修协调员：<b>maint1</b> / 123456</div>
          <div>门店经理：<b>manager1</b> / 123456</div>
        </div>
      </div>
    </div>
  );
});
