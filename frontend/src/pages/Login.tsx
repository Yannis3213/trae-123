import { createSignal, For, Show } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { setCurrentUser, demoAccounts, normalizeUser } from '../lib/store';
import { post } from '../lib/api';
import type { UserInfo, UserRole } from '../types';
import { ROLE_LABEL } from '../types';

interface DemoAccount {
  username: string;
  password: string;
  realName: string;
  role: UserRole;
  label: string;
}

const displayAccounts: DemoAccount[] = [
  { username: 'registrar01', password: '123456', realName: '王小芳', role: 'registrar', label: '登记员' },
  { username: 'registrar02', password: '123456', realName: '李小梅', role: 'registrar', label: '登记员' },
  { username: 'auditor01',   password: '123456', realName: '张丽华', role: 'auditor_supervisor', label: '审核主管' },
  { username: 'auditor02',   password: '123456', realName: '陈大伟', role: 'auditor_supervisor', label: '审核主管' },
  { username: 'principal01', password: '123456', realName: '赵园长', role: 'kindergarten_principal', label: '园长' },
];

export default function Login() {
  const navigate = useNavigate();
  const [loading, setLoading] = createSignal<string | null>(null);
  const [errorMsg, setErrorMsg] = createSignal<{ code: string; message: string } | null>(null);

  function showToast(msg: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  async function handleLogin(account: DemoAccount) {
    setLoading(account.username);
    setErrorMsg(null);

    try {
      const resp = await post<{ user: any; token?: string }>('/api/auth/login', {
        username: account.username,
        password: account.password,
      });

      const rawUser = resp.data?.user || resp.data;
      if (!rawUser) {
        throw { code: 'EMPTY_RESPONSE', message: '登录成功但未返回用户信息' };
      }

      const normalized: UserInfo = normalizeUser(rawUser);
      setCurrentUser(normalized);

      showToast(`欢迎回来，${normalized.realName || normalized.username}！`, 'success');
      setTimeout(() => navigate('/records', { replace: true }), 300);
    } catch (err: unknown) {
      const e = err as { code?: string | number; message?: string };
      const codeStr = String(e.code ?? 'UNKNOWN_ERROR');
      const msg = e.message ?? '登录失败';
      setErrorMsg({ code: codeStr, message: msg });

      let hint = '';
      switch (codeStr) {
        case 'PERMISSION_DENIED':
          hint = '（权限不足，请联系管理员）';
          break;
        case 'UNAUTHORIZED':
          hint = '（账号或密码错误，请核对）';
          break;
        case 'USER_NOT_FOUND':
          hint = '（账号不存在）';
          break;
        case 'ACCOUNT_DISABLED':
          hint = '（账号已被禁用）';
          break;
        case 'INVALID_CREDENTIALS':
          hint = '（凭证无效，请重新登录）';
          break;
        case 'NETWORK_ERROR':
          hint = '（网络不通，请检查后端服务 localhost:8108）';
          break;
      }
      showToast(`登录失败[${codeStr}]：${msg} ${hint}`, 'error');
    } finally {
      setLoading(null);
    }
  }

  function getAvatarText(name: string) {
    return name.charAt(name.length - 1);
  }

  function getRoleBadgeClass(role: string) {
    switch (role) {
      case 'registrar':
        return 'role-badge-registrar';
      case 'auditor_supervisor':
        return 'role-badge-auditor';
      case 'kindergarten_principal':
        return 'role-badge-principal';
      default:
        return '';
    }
  }

  return (
    <div class="login-container">
      <div class="login-card">
        <h1 class="login-title">幼儿园-月底集中处理接送记录系统</h1>
        <p class="login-subtitle">月底集中处理 · 请选择登录账号</p>

        <Show when={errorMsg()}>
          <div class="login-error-box">
            <div class="login-error-title">
              ⚠️ 登录错误
            </div>
            <div class="login-error-code">错误码：<b>{errorMsg()!.code}</b></div>
            <div class="login-error-msg">{errorMsg()!.message}</div>
          </div>
        </Show>

        <div class="login-user-list">
          <For each={displayAccounts}>
            {(account) => (
              <div
                class={`login-user-item ${loading() === account.username ? 'loading' : ''}`}
                onClick={() => handleLogin(account)}
                role="button"
                tabindex="0"
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !loading()) handleLogin(account);
                }}
              >
                <div class="login-user-avatar">{getAvatarText(account.realName)}</div>
                <div class="login-user-info">
                  <div class="login-user-name">
                    {account.realName}
                    <Show when={loading() === account.username}>
                      <span class="login-loading-spinner"></span>
                    </Show>
                  </div>
                  <div class="login-user-role">
                    <span class={`login-user-role-badge ${getRoleBadgeClass(account.role)}`}>
                      {ROLE_LABEL[account.role]}
                    </span>
                    <span style={{ 'margin-left': '8px', color: '#c0c4cc', 'font-size': '12px' }}>
                      账号：{account.username}
                    </span>
                  </div>
                </div>
                <span style={{ color: loading() === account.username ? '#c0c4cc' : '#a8abb2', 'font-size': '18px' }}>
                  {loading() === account.username ? '⏳' : '→'}
                </span>
              </div>
            )}
          </For>
        </div>

        <div style={{ 'margin-top': '24px', 'text-align': 'center', 'font-size': '12px', color: '#c0c4cc' }}>
          前端端口 3108 · 后端端口 8108 · 所有演示账号密码均为 <code style={{ padding: '2px 6px', background: '#f5f7fa', 'border-radius': '3px' }}>123456</code>
        </div>
      </div>
    </div>
  );
}
