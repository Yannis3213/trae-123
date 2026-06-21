import { useState } from "preact/hooks";
import { api } from "../utils/api.ts";

export default function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!username || !password) {
      setError("请输入用户名和密码");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const data = await api.login(username, password);
      localStorage.setItem("token", data.access_token);

      const roleResp = await api.getRoleInfo();
      if (roleResp.success && roleResp.data) {
        localStorage.setItem("user", JSON.stringify(roleResp.data));
      }

      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div class="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md">
        <div class="text-center mb-8">
          <div class="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <h1 class="text-2xl font-bold text-gray-800 mb-2">中医馆处方流转单系统</h1>
          <p class="text-gray-500 text-sm">历史记录追溯平台</p>
        </div>

        <form onSubmit={handleSubmit} class="space-y-6">
          {error && (
            <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              用户名
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername((e.target as HTMLInputElement).value)}
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
              placeholder="请输入用户名"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              密码
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword((e.target as HTMLInputElement).value)}
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
              placeholder="请输入密码"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            class="w-full bg-blue-600 text-white py-3 px-4 rounded-lg font-medium hover:bg-blue-700 focus:ring-4 focus:ring-blue-200 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "登录中..." : "登 录"}
          </button>
        </form>

        <div class="mt-8 pt-6 border-t border-gray-200">
          <p class="text-xs text-gray-500 text-center mb-3">演示账号</p>
          <div class="grid grid-cols-1 gap-2 text-xs">
            <div class="bg-gray-50 p-2 rounded">
              <span class="font-medium text-gray-700">处方流转登记员：</span>
              <span class="text-gray-500">registrar1 / 123456</span>
            </div>
            <div class="bg-gray-50 p-2 rounded">
              <span class="font-medium text-gray-700">处方流转审核主管：</span>
              <span class="text-gray-500">auditor1 / 123456</span>
            </div>
            <div class="bg-gray-50 p-2 rounded">
              <span class="font-medium text-gray-700">中医馆复核负责人：</span>
              <span class="text-gray-500">reviewer1 / 123456</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
