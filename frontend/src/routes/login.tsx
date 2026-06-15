import { useNavigate } from "@solidjs/router";
import { Component, createSignal, Show } from "solid-js";
import { authStore } from "~/store/auth";

const LoginPage: Component = () => {
  const navigate = useNavigate();
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const { login } = authStore();

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(username(), password());
      navigate("/bills");
    } catch (err: any) {
      setError(err.message || "登录失败，请检查用户名和密码");
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { username: "kefu", name: "李客服", role: "企业客服" },
    { username: "gongcheng", name: "王工程", role: "工程主管" },
    { username: "yuanqu", name: "张经理", role: "园区经理" },
    { username: "kefu2", name: "赵客服", role: "企业客服" },
  ];

  return (
    <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div class="bg-white rounded-lg shadow-xl p-8 w-full max-w-md">
        <div class="text-center mb-8">
          <h1 class="text-2xl font-bold text-gray-800 mb-2">产业园物业</h1>
          <h2 class="text-lg text-gray-600">能耗账单校验系统</h2>
        </div>

        <form onSubmit={handleSubmit} class="space-y-6">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              用户名
            </label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="请输入用户名"
              required
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              密码
            </label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
              class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="请输入密码"
              required
            />
          </div>

          <Show when={error()}>
            <div class="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm">
              {error()}
            </div>
          </Show>

          <button
            type="submit"
            disabled={loading()}
            class="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors font-medium"
          >
            {loading() ? "登录中..." : "登录"}
          </button>
        </form>

        <div class="mt-8">
          <p class="text-sm text-gray-500 mb-3">演示账号（密码均为 123456）：</p>
          <div class="grid grid-cols-2 gap-2">
            {demoAccounts.map((acc) => (
              <button
                type="button"
                onClick={() => {
                  setUsername(acc.username);
                  setPassword("123456");
                }}
                class="text-left px-3 py-2 bg-gray-50 hover:bg-gray-100 rounded-lg text-sm transition-colors"
              >
                <div class="font-medium text-gray-700">{acc.name}</div>
                <div class="text-xs text-gray-500">{acc.role}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
