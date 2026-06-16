import { createSignal, createEffect, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { authStore } from "../store/auth";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [error, setError] = createSignal("");

  createEffect(() => {
    if (authStore.user()) {
      navigate("/");
    }
  });

  const handleSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    setError("");
    try {
      await authStore.login(username(), password());
      navigate("/");
    } catch (e: any) {
      setError(e.message || "登录失败");
    }
  };

  return (
    <div class="login-page">
      <div class="login-box">
        <h1>园区招商管理系统</h1>
        <p class="subtitle">企业入驻全流程管理</p>
        <form class="login-form" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="用户名"
            value={username()}
            onInput={(e) => setUsername(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="密码"
            value={password()}
            onInput={(e) => setPassword(e.target.value)}
            required
          />
          <Show when={error()}>
            <div class="alert alert-danger">{error()}</div>
          </Show>
          <button type="submit" class="btn btn-primary" disabled={authStore.loading()}>
            {authStore.loading() ? "登录中..." : "登录"}
          </button>
        </form>
        <div class="login-tips">
          <div><strong>演示账号：</strong></div>
          <div>招商专员：commissioner / 123456</div>
          <div>招商主管：supervisor / 123456</div>
          <div>园区负责人：director / 123456</div>
        </div>
      </div>
    </div>
  );
}
