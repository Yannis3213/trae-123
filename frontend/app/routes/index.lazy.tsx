import { createLazyFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { POST } from "~/lib/api";

export const Route = createLazyFileRoute("/")({
  component: LoginPage,
});

function LoginPage() {
  const [username, setUsername] = useState("rental01");
  const [password, setPassword] = useState("123456");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate({ from: "/" });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const r = await POST<any>("/api/auth/login", { username, password });
      if (r.token && r.user) {
        localStorage.setItem("token", r.token);
        localStorage.setItem("user", JSON.stringify(r.user));
        navigate({ to: "/dashboard", replace: true });
      } else {
        setError("登录失败");
      }
    } catch (err: any) {
      setError(err.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const accounts = [
    { role: "租务专员", username: "rental01", password: "123456" },
    { role: "维修协调员", username: "coord01", password: "123456" },
    { role: "门店经理", username: "manager01", password: "123456" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <div className="text-center mb-8">
            <div className="text-2xl font-bold text-gray-900">长租公寓</div>
            <div className="text-lg text-gray-600 mt-1">批量导入后校验维修工单系统</div>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition"
              />
            </div>
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded text-sm">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition disabled:opacity-50"
            >
              {loading ? "登录中..." : "登录"}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-gray-100">
            <div className="text-xs text-gray-500 mb-3">演示账号（密码均为 123456）：</div>
            <div className="space-y-2">
              {accounts.map((a) => (
                <button
                  key={a.username}
                  type="button"
                  onClick={() => { setUsername(a.username); setPassword(a.password); }}
                  className="w-full text-left px-3 py-2 text-sm bg-gray-50 hover:bg-gray-100 rounded flex justify-between items-center transition"
                >
                  <span className="font-medium text-gray-700">{a.role}</span>
                  <span className="text-gray-500">{a.username}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
