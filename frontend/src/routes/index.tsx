import { createSignal } from "solid-js";
import { api, setToken, saveUser } from "../api";
import { useNavigate } from "@solidjs/router";

export default function LoginPage() {
  const nav = useNavigate();
  const [username, setUsername] = createSignal("clerk01");
  const [password, setPassword] = createSignal("clerk01");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");

  async function handleLogin(e: Event) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.login(username(), password());
      setToken(res.token);
      saveUser(res.user);
      nav("/dashboard", { replace: true });
    } catch (e: any) {
      setError(e.message || "登录失败");
    } finally {
      setLoading(false);
    }
  }

  function fillAccount(u: string, p: string) {
    setUsername(u);
    setPassword(p);
  }

  return (
    <div class="login-wrap">
      <form class="login-card" onSubmit={handleLogin}>
        <div class="login-header">
          <div class="login-badge">政</div>
          <h1 class="login-title">政务服务大厅</h1>
          <p class="login-subtitle">批量导入后校验政务投诉单系统</p>
        </div>

        <div class="login-form">
          <div>
            <label>账号</label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.currentTarget.value)}
              placeholder="请输入账号"
              autocomplete="username"
            />
          </div>
          <div>
            <label>密码</label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.currentTarget.value)}
              placeholder="请输入密码"
              autocomplete="current-password"
            />
          </div>

          {error() && <p class="error-text">⚠️ {error()}</p>}

          <button class="btn-primary" type="submit" disabled={loading()}>
            {loading() ? "登录中..." : "登 录"}
          </button>
        </div>

        <div class="demo-accounts">
          <p class="demo-accounts-title">🎯 演示账号（点击一键填入）</p>
          <ul class="demo-accounts-list">
            <li>
              <button type="button" onClick={() => fillAccount("clerk01", "clerk01")} class="link-btn">窗口受理员 · 张敏</button>
              <span>clerk01 / clerk01</span>
            </li>
            <li>
              <button type="button" onClick={() => fillAccount("approval01", "approval01")} class="link-btn">审批科员 · 李刚</button>
              <span>approval01 / approval01</span>
            </li>
            <li>
              <button type="button" onClick={() => fillAccount("leader01", "leader01")} class="link-btn">大厅负责人 · 王建国</button>
              <span>leader01 / leader01</span>
            </li>
            <li>
              <button type="button" onClick={() => fillAccount("admin", "admin")} class="link-btn">系统管理员</button>
              <span>admin / admin</span>
            </li>
          </ul>
        </div>
      </form>
    </div>
  );
}
