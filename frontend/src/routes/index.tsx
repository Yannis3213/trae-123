import { useNavigate } from "@solidjs/router";
import { Component, createSignal, Show } from "solid-js";
import { api, LoginRequest, setUser } from "../lib/api";

const LoginPage: Component = () => {
  const nav = useNavigate();
  const [username, setUsername] = createSignal("vet01");
  const [password, setPassword] = createSignal("vet123456");
  const [loading, setLoading] = createSignal(false);
  const [err, setErr] = createSignal("");

  const submit = async (e: Event) => {
    e.preventDefault();
    setLoading(true);
    setErr("");
    const req: LoginRequest = { username: username(), password: password() };
    const res = await api.login(req);
    setLoading(false);
    if (res.code === 0 && res.data) {
      if (typeof window !== "undefined") {
        localStorage.setItem("token", res.data.token);
      }
      setUser(res.data.user);
      nav("/dashboard");
    } else {
      setErr(res.message);
    }
  };

  return (
    <div class="login-container">
      <div class="login-card">
        <h2>🐾 寄养申请校验系统</h2>
        <p class="subtitle">宠物医院 · 批量导入后审核工作台</p>
        <form onSubmit={submit}>
          <div class="form-item" style="margin-bottom: 14px">
            <label>账号<span class="required">*</span></label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入账号"
              required
            />
          </div>
          <div class="form-item" style="margin-bottom: 18px">
            <label>密码<span class="required">*</span></label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              required
            />
          </div>
          <Show when={err()}>
            <div class="alert-box alert-danger" style="margin-bottom: 14px">
              {err()}
            </div>
          </Show>
          <button
            type="submit"
            class="btn btn-primary"
            style={{ width: "100%", padding: "10px", fontSize: "14px" }}
            disabled={loading()}
          >
            {loading() ? "登录中..." : "登 录"}
          </button>
        </form>
        <div class="tip-box">
          <strong>演示账号：</strong>
          <div>🩺 兽医师 vet01 / vet02 · 密码 vet123456</div>
          <div>✅ 复核员 admin · 密码 admin123456</div>
          <div>📝 办理员 nurse · 密码 nurse123456</div>
          <div style="margin-top: 8px; color: var(--primary)">
            后端地址: http://127.0.0.1:8005 · 前端端口: 3005
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
