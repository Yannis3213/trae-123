import { useState } from "preact/hooks";
import { api, type User } from "../utils/api.ts";
import { setUser } from "../utils/store.ts";

interface LoginFormProps {
  onSuccess?: (user: User) => void;
}

export default function LoginForm({ onSuccess }: LoginFormProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await api.login(username, password);
      api.setToken(result.token);
      setUser(result.user);

      if (onSuccess) {
        onSuccess(result.user);
      } else {
        window.location.href = "/confirmations";
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const demoAccounts = [
    { username: "registrar", name: "膳食确认登记员", desc: "发起补正、提交补正材料" },
    { username: "supervisor", name: "膳食确认审核主管", desc: "办理确认、标记异常、复查" },
    { username: "principal", name: "幼儿园复核负责人", desc: "复核、归档、查看统计" },
  ];

  const selectDemoAccount = (acc: typeof demoAccounts[0]) => {
    setUsername(acc.username);
    setPassword("123456");
  };

  return (
    <div class="bg-white rounded-xl shadow-lg p-8">
      <h2 class="text-2xl font-bold text-gray-800 mb-6 text-center">系统登录</h2>

      {error && (
        <div class="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">用户名</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername((e.target as HTMLInputElement).value)}
            class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
            placeholder="请输入用户名"
            required
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">密码</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword((e.target as HTMLInputElement).value)}
            class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
            placeholder="请输入密码"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          class="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 px-4 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? "登录中..." : "登 录"}
        </button>
      </form>

      <div class="mt-6 pt-6 border-t border-gray-200">
        <p class="text-sm text-gray-500 mb-3">演示账号（密码均为 123456）：</p>
        <div class="space-y-2">
          {demoAccounts.map((acc) => (
            <button
              key={acc.username}
              onClick={() => selectDemoAccount(acc)}
              class="w-full text-left p-3 bg-gray-50 hover:bg-blue-50 rounded-lg transition border border-gray-200 hover:border-blue-300"
            >
              <div class="font-medium text-gray-800">{acc.name}</div>
              <div class="text-xs text-gray-500 mt-0.5">用户名：{acc.username} | {acc.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
