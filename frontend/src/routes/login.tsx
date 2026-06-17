import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import {
  api,
  saveToken,
  saveUser,
  getUser,
  ROLE_LABELS,
} from "../lib/api";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("registrar01");
  const [password, setPassword] = useState("registrar@123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getUser()) {
      navigate({ to: "/" });
    }
  }, []);

  const demoAccounts = [
    { role: "registrar", username: "registrar01", pwd: "registrar@123" },
    { role: "supervisor", username: "supervisor01", pwd: "supervisor@123" },
    { role: "reviewer", username: "reviewer01", pwd: "reviewer@123" },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.login({ username, password });
      if (res.code === 0 && res.data) {
        saveToken(res.data.access_token);
        saveUser(res.data.user);
        navigate({ to: "/" });
      } else {
        setError(res.message || "登录失败");
      }
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 via-blue-50 to-indigo-100 px-4 py-12">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <div className="bg-gradient-to-br from-primary-600 to-indigo-700 rounded-2xl p-10 text-white flex flex-col justify-between shadow-2xl">
          <div>
            <div className="text-5xl mb-6">📰</div>
            <h1 className="text-3xl font-bold mb-4 leading-tight">
              新闻采编中心
              <br />
              稿件审核单系统
            </h1>
            <p className="text-white/80 leading-relaxed mb-8">
              月底集中处理稿件审核单，追踪审核单从「待审核」到「审核通过」再到「已同步」的完整责任链，登记补正、办理审核、复核归档全程留痕可查。
            </p>
            <div className="space-y-3 text-sm">
              {[
                ["📝", "采编助理", "补正材料 · 登记审核单"],
                ["✍️", "责任编辑", "审核办理 · 推进状态"],
                ["📮", "总编室", "复核归档 · 收口同步"],
              ].map(([icon, name, desc]) => (
                <div key={name} className="flex items-start gap-3 bg-white/10 rounded-lg p-3">
                  <div className="text-xl">{icon}</div>
                  <div>
                    <div className="font-semibold">{name}</div>
                    <div className="text-white/70 text-xs">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-white/20 text-xs text-white/70">
            SQLite 本地存储 · Starlette 后端 · TanStack Start 前端
          </div>
        </div>

        <div className="bg-white rounded-2xl p-10 shadow-2xl flex flex-col justify-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">账号登录</h2>
          <p className="text-sm text-gray-500 mb-8">请使用演示账号登录体验</p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                用户名
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                placeholder="请输入用户名"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                密码
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                placeholder="请输入密码"
                required
              />
            </div>

            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-2.5 rounded-lg">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-md"
            >
              {loading ? "登录中..." : "登 录"}
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-gray-100">
            <div className="text-xs font-medium text-gray-500 mb-3">
              🎯 演示账号快速选择（点击一键填充）：
            </div>
            <div className="grid grid-cols-1 gap-2">
              {demoAccounts.map((a) => (
                <button
                  key={a.username}
                  type="button"
                  onClick={() => quickFill(a.username, a.pwd)}
                  className="text-left px-3 py-2 rounded-lg border border-gray-200 hover:border-primary-400 hover:bg-primary-50 transition-colors text-sm flex items-center justify-between"
                >
                  <span>
                    <span className="font-medium text-gray-800">{a.username}</span>
                    <span className="text-gray-400 mx-2">/</span>
                    <span className="text-gray-500">{a.pwd}</span>
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      a.role === "registrar"
                        ? "bg-purple-100 text-purple-700"
                        : a.role === "supervisor"
                        ? "bg-blue-100 text-blue-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {ROLE_LABELS[a.role]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
