import { component$, useStore, $, useVisibleTask$ } from "@builder.io/qwik";
import { useNavigate } from "@builder.io/qwik-city";
import { apiCall, setCurrentUser, UserInfo, getRoleName } from "~/api";

export default component$(() => {
  const nav = useNavigate();
  const form = useStore({ username: "", password: "" });
  const state = useStore({ loading: false, error: "" });

  const demoAccounts: { user: string; pwd: string; role: string; name: string }[] = [
    { user: "jizhang", pwd: "123456", role: "planner", name: "张计调" },
    { user: "daoli", pwd: "123456", role: "guide_chief", name: "李导游主管" },
    { user: "wangyun", pwd: "123456", role: "operator", name: "王运营负责人" },
    { user: "admin", pwd: "123456", role: "operator", name: "超级管理员" },
  ];

  const onLogin = $(async (u?: string, p?: string) => {
    state.loading = true;
    state.error = "";
    try {
      const res = await apiCall<{ user: UserInfo; token: string }>("/api/login", {
        method: "POST",
        body: JSON.stringify({
          username: u ?? form.username,
          password: p ?? form.password,
        }),
      });
      setCurrentUser(res.user);
      nav("/orders/");
    } catch (e: any) {
      state.error = e.message || "登录失败";
    } finally {
      state.loading = false;
    }
  });

  return (
    <div class="login-page">
      <div class="login-card">
        <h1>🌏 旅行社-历史记录追溯旅游订单系统</h1>
        <div class="subtitle">线路报价驱动的处理工作台</div>

        <div class="form-row">
          <label>账号</label>
          <input
            type="text"
            placeholder="请输入账号"
            value={form.username}
            onInput$={(ev: any) => (form.username = (ev.target as HTMLInputElement).value)}
            onKeyDown$={(ev: any) => {
              if ((ev as KeyboardEvent).key === "Enter") {
                onLogin();
              }
            }}
          />
        </div>

        <div class="form-row">
          <label>密码</label>
          <input
            type="password"
            placeholder="请输入密码"
            value={form.password}
            onInput$={(ev: any) => (form.password = (ev.target as HTMLInputElement).value)}
            onKeyDown$={(ev: any) => {
              if ((ev as KeyboardEvent).key === "Enter") {
                onLogin();
              }
            }}
          />
        </div>

        {state.error && (
          <div
            style={{
              color: "#dc2626",
              fontSize: 13,
              marginBottom: 14,
              padding: "8px 12px",
              background: "#fef2f2",
              borderRadius: 6,
            }}
          >
            ⚠️ {state.error}
          </div>
        )}

        <button
          class="btn btn-primary"
          onClick$={() => onLogin()}
          disabled={state.loading || !form.username || !form.password}
        >
          {state.loading ? "登录中..." : "登 录"}
        </button>

        <div class="login-accounts">
          <h4>🔑 演示账号（密码均为 123456）</h4>
          {demoAccounts.map((a, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "8px 10px",
                margin: "4px 0",
                background: "#f9fafb",
                borderRadius: 6,
                cursor: "pointer",
                transition: "background 0.15s",
              }}
              onMouseEnter$={(ev: any) =>
                ((ev.currentTarget as HTMLDivElement).style.background = "#eff6ff")
              }
              onMouseLeave$={(ev: any) =>
                ((ev.currentTarget as HTMLDivElement).style.background = "#f9fafb")
              }
              onClick$={() => {
                form.username = a.user;
                form.password = a.pwd;
                onLogin(a.user, a.pwd);
              }}
            >
              <span>
                <strong>{a.name}</strong>
                <span style={{ color: "#6b7280" }}> / {a.user}</span>
              </span>
              <span class="badge badge-blue">{getRoleName(a.role)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
