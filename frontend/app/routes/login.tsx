import { useState } from "react";
import { useNavigate } from "@remix-run/react";
import { login, setToken, setCurrentUser } from "~/utils/api";
import type { LoginRequest } from "~/types";

export default function Login() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState<LoginRequest>({
    username: "window_staff",
    password: "123456",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const demoAccounts = [
    { username: "window_staff", name: "窗口人员-张三", password: "123456" },
    { username: "meter_supervisor", name: "抄表主管-李四", password: "123456" },
    { username: "business_manager", name: "营业经理-王五", password: "123456" },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await login(formData);
      setToken(result.token);
      setCurrentUser(result.user);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (username: string, password: string) => {
    setError("");
    setLoading(true);

    try {
      const result = await login({ username, password });
      setToken(result.token);
      setCurrentUser(result.user);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-water-500 to-water-900 p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-water-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">🚰</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">水务营业厅</h1>
          <p className="text-gray-500 mt-1">批量导入后校验抢修工单系统</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">用户名</label>
            <input
              type="text"
              className="input"
              value={formData.username}
              onChange={(e) =>
                setFormData({ ...formData, username: e.target.value })
              }
              placeholder="请输入用户名"
            />
          </div>

          <div>
            <label className="label">密码</label>
            <input
              type="password"
              className="input"
              value={formData.password}
              onChange={(e) =>
                setFormData({ ...formData, password: e.target.value })
              }
              placeholder="请输入密码"
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary w-full py-3"
            disabled={loading}
          >
            {loading ? "登录中..." : "登录"}
          </button>
        </form>

        <div className="mt-8">
          <p className="text-sm text-gray-500 mb-3 text-center">演示账号快速登录</p>
          <div className="space-y-2">
            {demoAccounts.map((account) => (
              <button
                key={account.username}
                onClick={() => handleDemoLogin(account.username, account.password)}
                className="w-full px-4 py-2 text-left border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-sm"
                disabled={loading}
              >
                <span className="font-medium text-gray-900">{account.name}</span>
                <span className="text-gray-400 ml-2">/ {account.username}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
