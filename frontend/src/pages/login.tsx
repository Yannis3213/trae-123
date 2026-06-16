import { Component, createSignal, onMount } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { useAuth } from "../lib/auth";

const LoginPage: Component = () => {
  const [username, setUsername] = createSignal("registrar");
  const [password, setPassword] = createSignal("123456");
  const [error, setError] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const { login, user } = useAuth();
  const navigate = useNavigate();

  onMount(() => {
    if (user()) {
      navigate("/");
    }
  });

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(username(), password());
      navigate("/");
    } catch (err: any) {
      setError(err.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { username: "registrar", label: "实习派遣登记员（招生顾问队列）", role: "补正岗" },
    { username: "audit", label: "实习派遣审核主管（教务主管队列）", role: "办理岗" },
    { username: "school", label: "职业技能学校复核负责人（校务负责人队列）", role: "归档岗" },
  ];

  const quickLogin = (u: string) => {
    setUsername(u);
    setPassword("123456");
  };

  return (
    <div class="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div class="bg-white rounded-xl shadow-2xl p-8 w-full max-w-md">
        <div class="text-center mb-8">
          <h1 class="text-2xl font-bold text-gray-800 mb-2">📋 实习派遣单管理系统</h1>
          <p class="text-gray-500 text-sm">职业技能学校 · 批量导入后校验</p>
        </div>

        <form onSubmit={handleSubmit} class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">用户名</label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">密码</label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
              class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required
            />
          </div>

          {error() && (
            <div class="text-red-500 text-sm bg-red-50 p-3 rounded">{error()}</div>
          )}

          <button
            type="submit"
            disabled={loading()}
            class="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {loading() ? "登录中..." : "登 录"}
          </button>
        </form>

        <div class="mt-6 pt-6 border-t">
          <p class="text-xs text-gray-500 mb-3">演示账号（密码均为 123456）：</p>
          <div class="space-y-2">
            {demoAccounts.map((acc) => (
              <button
                type="button"
                onClick={() => quickLogin(acc.username)}
                class="w-full text-left px-3 py-2 text-sm bg-gray-50 hover:bg-blue-50 rounded border border-gray-200 hover:border-blue-300 transition"
              >
                <div class="font-medium text-gray-700">{acc.label}</div>
                <div class="text-xs text-gray-400">账号：{acc.username} · {acc.role}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
