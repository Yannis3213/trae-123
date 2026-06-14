import { createSignal, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { useAuth } from "~/api";

export default function Login() {
  const [username, setUsername] = createSignal("shouyang");
  const [password, setPassword] = createSignal("shouyang123");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const auth = useAuth();
  const nav = useNavigate();

  async function handleLogin() {
    setError("");
    setLoading(true);
    const res = await auth.login(username(), password());
    setLoading(false);
    if (res.success) {
      nav("/");
    } else {
      setError(res.error || "登录失败");
    }
  }

  return (
    <div class="login-page">
      <div class="login-card">
        <h2>食品检测机构复检记录系统</h2>
        <div class="subtitle">批量导入后校验复检记录流转平台</div>
        <Show when={error()}>
          <div class="alert alert-error">{error()}</div>
        </Show>
        <div class="form-group">
          <label>用户名</label>
          <input
            value={username()}
            onInput={(e) => setUsername(e.target.value)}
            placeholder="请输入用户名"
          />
        </div>
        <div class="form-group">
          <label>密码</label>
          <input
            type="password"
            value={password()}
            onInput={(e) => setPassword(e.target.value)}
            placeholder="请输入密码"
            onKeyDown={(e) => e.key === "Enter" && handleLogin()}
          />
        </div>
        <button
          class="btn btn-primary"
          style={{ width: "100%", padding: "10px", fontSize: "14px" }}
          onClick={handleLogin}
          disabled={loading()}
        >
          {loading() ? "登录中..." : "登 录"}
        </button>
        <div class="login-tips">
          <div><b>演示账号：</b></div>
          <div>收样员：shouyang / shouyang123</div>
          <div>检测工程师：jiance / jiance123</div>
          <div>实验室主任：zhuren / zhuren123</div>
        </div>
      </div>
    </div>
  );
}
