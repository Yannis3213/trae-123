import { component$, useSignal, $ } from "@builder.io/qwik";
import { useNavigate, type DocumentHead } from "@builder.io/qwik-city";
import { login } from "~/lib/auth";

export default component$(() => {
  const navigate = useNavigate();
  const username = useSignal("");
  const password = useSignal("123456");
  const selectedRole = useSignal("consultant");
  const error = useSignal("");
  const loading = useSignal(false);

  const roleAccounts: Record<string, { username: string; name: string }> = {
    consultant: { username: "consultant", name: "张顾问 (会籍顾问)" },
    trainer: { username: "trainer", name: "李主管 (私教主管)" },
    manager: { username: "manager", name: "王经理 (门店经理)" },
  };

  const handleLogin = $(async () => {
    error.value = "";
    loading.value = true;
    try {
      const account = roleAccounts[selectedRole.value];
      username.value = account.username;
      await login(username.value, password.value);
      navigate("/dashboard");
    } catch (e: any) {
      error.value = e.message || "登录失败，请检查账号密码";
    } finally {
      loading.value = false;
    }
  });

  return (
    <div class="login-container">
      <div class="login-card">
        <h1 class="login-title">社区健身房</h1>
        <p class="login-subtitle">器械巡检管理系统</p>

        {error.value && <div class="alert alert-error">{error.value}</div>}

        <div class="form-group">
          <label class="form-label">选择角色</label>
          <div class="role-selector">
            {Object.entries(roleAccounts).map(([key, account]) => (
              <button
                type="button"
                key={key}
                class={`role-btn ${selectedRole.value === key ? "active" : ""}`}
                onClick$={() => (selectedRole.value = key)}
              >
                {account.name.split(" ")[1].replace(/[()]/g, "")}
              </button>
            ))}
          </div>
          <div style="font-size: 13px; color: #64748b; margin-top: 8px;">
            登录账号: {roleAccounts[selectedRole.value].username} / 密码: 123456
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">密码</label>
          <input
            type="password"
            class="form-input"
            value={password.value}
            onInput$={(e) => (password.value = (e.target as HTMLInputElement).value)}
            placeholder="请输入密码"
          />
        </div>

        <button
          class="btn btn-primary"
          style={{ width: "100%", justifyContent: "center", padding: "12px" }}
          onClick$={handleLogin}
          disabled={loading.value}
        >
          {loading.value ? "登录中..." : "登 录"}
        </button>

        <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #e2e8f0;">
          <p style="font-size: 12px; color: #64748b; text-align: center;">
            演示账号： consultant / trainer / manager，密码均为 123456
          </p>
        </div>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: "登录 - 社区健身房器械巡检系统",
};
