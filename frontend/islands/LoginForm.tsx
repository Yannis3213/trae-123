import { useState } from "preact/hooks";
import { apiRequest, setToken, setCurrentUser } from "../utils/api.ts";
import { LoginResponse, ApiResponse } from "../utils/types.ts";

export default function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });

      if (response.code === 0 && response.data) {
        setToken(response.data.token);
        setCurrentUser(response.data.user);
        window.location.href = "/dashboard";
      } else {
        setError(response.message || "登录失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div class="max-w-md w-full space-y-8 p-8 bg-white rounded-2xl shadow-xl">
        <div class="text-center">
          <div class="text-6xl mb-4">📦</div>
          <h2 class="text-3xl font-bold text-gray-900">
            跨境电商补货计划单系统
          </h2>
          <p class="mt-2 text-sm text-gray-500">
            批量导入后校验 · 全流程管理
          </p>
        </div>

        <form class="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                用户名
              </label>
              <input
                type="text"
                value={username}
                onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
                class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
                placeholder="请输入用户名"
                required
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">
                密码
              </label>
              <input
                type="password"
                value={password}
                onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
                class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent transition"
                placeholder="请输入密码"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            class="w-full py-3 px-4 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "登录中..." : "登录"}
          </button>
        </form>

        <div class="mt-6 p-4 bg-gray-50 rounded-lg">
          <p class="text-xs text-gray-500 font-medium mb-2">演示账号：</p>
          <div class="space-y-1 text-xs text-gray-600">
            <p>• clerk / clerk123 <span class="text-primary-600">（补货计划登记员）</span></p>
            <p>• supervisor / supervisor123 <span class="text-primary-600">（补货计划审核主管）</span></p>
            <p>• reviewer / reviewer123 <span class="text-primary-600">（跨境电商复核负责人）</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
