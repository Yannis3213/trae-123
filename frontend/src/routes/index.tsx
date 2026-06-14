import { component$, useSignal, $ } from '@builder.io/qwik';
import { type DocumentHead, useNavigate } from '@builder.io/qwik-city';
import { login, setToken, saveUser } from '~/api';
import type { Role } from '~/types';
import { ROLE_LABEL } from '~/types';

interface DemoAccount {
  username: string;
  password: string;
  role: Role;
  name: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { username: 'mat01', password: '123456', role: 'material_staff', name: '张伟（物料员）' },
  { username: 'mat02', password: '123456', role: 'material_staff', name: '李娜（物料员）' },
  { username: 'qe01', password: '123456', role: 'quality_engineer', name: '王强（品质工程师）' },
  { username: 'qe02', password: '123456', role: 'quality_engineer', name: '刘芳（品质工程师）' },
  { username: 'pm01', password: '123456', role: 'production_manager', name: '陈磊（生产经理）' },
];

export default component$(() => {
  const nav = useNavigate();
  const username = useSignal('');
  const password = useSignal('');
  const loading = useSignal(false);
  const error = useSignal('');

  const doLogin = $(async () => {
    if (!username.value || !password.value) {
      error.value = '请输入账号和密码';
      return;
    }
    loading.value = true;
    error.value = '';
    try {
      const res = await login(username.value, password.value);
      if (res.code === 200 && res.data) {
        setToken(res.data.token);
        saveUser(res.data.user);
        await nav('/dashboard');
      } else {
        error.value = res.message || '登录失败';
      }
    } catch (e: unknown) {
      error.value = '网络错误，请确认后端已启动（端口 8009）';
    } finally {
      loading.value = loading.value;
      loading.value = false;
    }
  });

  const quickLogin = $((acc: DemoAccount) => {
    username.value = acc.username;
    password.value = acc.password;
  });

  return (
    <div class="login-page">
      <div class="login-box">
        <h1>电子元器件工厂</h1>
        <div class="sub">月底集中处理首检记录系统</div>
        <div class="form-row">
          <label>账号</label>
          <input
            value={username.value}
            onInput$={(e) => (username.value = (e.target as HTMLInputElement).value)}
            placeholder="请输入账号"
          />
        </div>
        <div class="form-row">
          <label>密码</label>
          <input
            type="password"
            value={password.value}
            onInput$={(e) => (password.value = (e.target as HTMLInputElement).value)}
            onKeyDown$={(e) => {
              if ((e as KeyboardEvent).key === 'Enter') doLogin();
            }}
            placeholder="请输入密码"
          />
        </div>
        {error.value && <div class="form-row"><div class="error">{error.value}</div></div>}
        <button class="btn btn-primary" style="width:100%;padding:10px;font-size:15px;" onClick$={doLogin} disabled={loading.value}>
          {loading.value ? '登录中...' : '登 录'}
        </button>
        <div style="margin-top:24px;">
          <div style="color:#6b7280;font-size:12px;margin-bottom:10px;">演示账号（点击快速填充）：</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.username}
                class="btn btn-sm"
                onClick$={() => quickLogin(a)}
                title={`${a.username} / ${a.password}`}
              >
                {ROLE_LABEL[a.role]} {a.name.split('（')[0]}
              </button>
            ))}
          </div>
          <div style="color:#8c8c8c;font-size:12px;margin-top:10px;">统一密码：123456</div>
        </div>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: '登录 - 首检记录月底集中处理系统',
};
