import { createSignal } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { useAuth } from "~/lib/auth";

export default function Login() {
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const { login, authState } = useAuth();
  const navigate = useNavigate();

  if (authState().isAuthenticated) {
    if (typeof window !== "undefined") {
      window.location.href = "/dashboard";
    }
  }

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!username() || !password()) {
      setError("请输入用户名和密码");
      return;
    }

    setLoading(true);
    setError("");

    try {
      await login(username(), password());
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败，请检查用户名和密码");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="login-container">
      <div class="login-card">
        <h1 class="login-title">法律服务中心</h1>
        <p class="login-subtitle">批量导入法律账单核验系统</p>

        {error() && <div class="alert alert-error">{error()}</div>}

        <form onSubmit={handleSubmit}>
          <div class="form-group">
            <label class="form-label">用户名</label>
            <input
              type="text"
              class="form-input"
              placeholder="请输入用户名"
              value={username()}
              onInput={(e) => setUsername(e.currentTarget.value)}
              autocomplete="username"
            />
          </div>
          <div class="form-group">
            <label class="form-label">密码</label>
            <input
              type="password"
              class="form-input"
              placeholder="请输入密码"
              value={password()}
              onInput={(e) => setPassword(e.currentTarget.value)}
              autocomplete="current-password"
            />
          </div>
          <button
            type="submit"
            class="btn btn-primary"
            style="width: 100%; padding: 12px; font-size: 16px;"
            disabled={loading()}
          >
            {loading() ? "登录中..." : "登录"}
          </button>
        </form>

        <div style="margin-top: 24px; padding: 16px; background: #f5f7fa; border-radius: 6px;">
          <p style="font-size: 13px; color: #606266; margin-bottom: 8px; font-weight: 500;">测试账号（密码：demo123）：</p>
          <div style="font-size: 12px; color: #909399; line-height: 1.8;">
            <div>法律服务账登记员：registrant1</div>
            <div>法律服务账审核主管：supervisor1</div>
            <div>法务服务中心复核负责人：reviewer1</div>
            <div>案件助理：assistant1</div>
            <div>承办律师：lawyer1</div>
            <div>律所主任：director1</div>
          </div>
        </div>
      </div>
    </div>
  );
}
