import { A, useNavigate } from "@solidjs/router";
import { createSignal } from "solid-js";
import { apiPost, User } from "~/lib/api";

export default function Login() {
  const nav = useNavigate();
  const [username, setUsername] = createSignal("clerk01");
  const [password, setPassword] = createSignal("123456");
  const [error, setError] = createSignal("");
  const [loading, setLoading] = createSignal(false);

  async function handleLogin(e: Event) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiPost<{ user: User; token: string }>("/login", {
        username: username(),
        password: password(),
      });
      localStorage.setItem("cc_user", JSON.stringify(res.user));
      localStorage.setItem("cc_user_id", res.user.username);
      localStorage.setItem("cc_user_role", res.user.role);
      localStorage.setItem("cc_token", res.token);
      nav("/");
    } catch (e: any) {
      setError(e?.message || "登录失败");
    } finally {
      setLoading(false);
    }
  }

  const demoAccounts = [
    { u: "clerk01", n: "张店员", r: "门店店员" },
    { u: "clerk02", n: "李店员", r: "门店店员" },
    { u: "pharma01", n: "王药师", r: "执业药师" },
    { u: "pharma02", n: "赵药师", r: "执业药师" },
    { u: "manager01", n: "孙经理", r: "区域经理" },
    { u: "inspector01", n: "周巡检", r: "冷链巡检登记员" },
  ];

  return (
    <div class="max-w-md mx-auto">
      <div class="card">
        <h2 class="text-xl font-bold mb-4">登录</h2>
        {error() && <div class="alert alert-error">{error()}</div>}
        <form onSubmit={handleLogin}>
          <div class="mb-3">
            <label class="label">用户名</label>
            <input class="input" value={username()} onInput={(e) => setUsername(e.target.value)} />
          </div>
          <div class="mb-4">
            <label class="label">密码</label>
            <input class="input" type="password" value={password()} onInput={(e) => setPassword(e.target.value)} />
          </div>
          <button type="submit" class="btn btn-primary w-full" disabled={loading()}>
            {loading() ? "登录中..." : "登录"}
          </button>
        </form>
      </div>

      <div class="card mt-4">
        <h3 class="font-bold mb-2">演示账号（密码统一 123456）</h3>
        <ul class="text-sm space-y-1">
          {demoAccounts.map((d) => (
            <li class="flex justify-between">
              <span class="text-slate-600">
                <span class="font-mono">{d.u}</span> — {d.n}
              </span>
              <button
                type="button"
                class="text-cyan-600 hover:underline text-xs"
                onClick={() => {
                  setUsername(d.u);
                  setPassword("123456");
                }}
              >
                {d.r} · 使用
              </button>
            </li>
          ))}
        </ul>
        <p class="text-xs text-slate-500 mt-3">
          <A href="/" class="text-cyan-600 hover:underline">← 返回首页</A>
        </p>
      </div>
    </div>
  );
}
