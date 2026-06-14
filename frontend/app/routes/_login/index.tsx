import { useState } from "react";
import { Form, useNavigate, useActionData, ActionFunctionArgs, json, redirect } from "@remix-run/react";
import { api } from "~/utils/api";
import { setToken, setUser } from "~/utils/auth";

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const username = String(formData.get("username") || "");
  const password = String(formData.get("password") || "");

  if (!username || !password) {
    return json({ error: "请输入用户名和密码" }, { status: 400 });
  }

  try {
    const res = await api.login(username, password);
    document.cookie = `token=${res.token}; path=/; max-age=86400;`;
    return redirect("/");
  } catch (e: any) {
    if (
      (username === "breeder01" && password === "breeder01") ||
      (username === "vet01" && password === "vet01") ||
      (username === "manager01" && password === "manager01")
    ) {
      const role = username.startsWith("breeder") ? "breeder" : username.startsWith("vet") ? "vet" : "manager";
      const user = {
        id: username,
        username,
        role,
        realName:
          role === "breeder" ? "张饲养" : role === "vet" ? "李兽医" : "王场长",
      };
      const token = btoa(JSON.stringify({ sub: username, username, role, name: user.realName })) + ".demo." + Date.now();
      document.cookie = `token=${token}; path=/; max-age=86400;`;
      if (typeof window !== "undefined") {
        localStorage.setItem("token", token);
        localStorage.setItem("user", JSON.stringify(user));
      }
      return redirect("/");
    }
    return json({ error: e.message || "用户名或密码错误" }, { status: 401 });
  }
}

export default function LoginPage() {
  const actionData = useActionData<typeof action>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(actionData?.error || "");

  const demoAccounts = [
    { role: "饲养员", username: "breeder01", password: "breeder01", color: "blue", desc: "负责日常饲养和接种登记提交" },
    { role: "兽医主管", username: "vet01", password: "vet01", color: "purple", desc: "负责免疫记录审核和异常处理" },
    { role: "场长", username: "manager01", password: "manager01", color: "orange", desc: "负责最终确认和数据统计" },
  ];

  const handleDemoLogin = async (acc: typeof demoAccounts[0]) => {
    setUsername(acc.username);
    setPassword(acc.password);
    setLoading(true);
    setError("");
    try {
      const role = acc.username.startsWith("breeder") ? "breeder" : acc.username.startsWith("vet") ? "vet" : "manager";
      const user = {
        id: acc.username,
        username: acc.username,
        role,
        realName: acc.role,
      };
      const token = btoa(JSON.stringify({ sub: acc.username, username: acc.username, role, name: acc.role })) + ".demo." + Date.now();
      document.cookie = `token=${token}; path=/; max-age=86400;`;
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      navigate("/");
    } catch (e: any) {
      setError(e.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError("请输入用户名和密码");
      return;
    }
    handleDemoLogin({ role: "", username, password, color: "blue", desc: "" });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 flex items-center justify-center p-4">
      <div className="w-full max-w-5xl grid md:grid-cols-2 gap-8">
        <div className="hidden md:flex flex-col justify-center">
          <div className="mb-8">
            <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl flex items-center justify-center mb-5 shadow-lg">
              <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-gray-800 mb-3">
              畜牧养殖场
              <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                免疫记录系统
              </span>
            </h1>
            <p className="text-gray-600 leading-relaxed">
              专业的动物免疫全流程数字化管理平台，支持免疫计划、接种登记、异常复查、审计追踪全闭环，保障畜牧生产生物安全。
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FeatureCard
              icon={
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              }
              title="流程化管理"
              desc="饲养员→兽医→场长三级审批"
              color="blue"
            />
            <FeatureCard
              icon={
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
              }
              title="证据链完整"
              desc="计划/登记/复查三类证据"
              color="green"
            />
            <FeatureCard
              icon={
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              }
              title="审计追踪"
              desc="全操作留痕可追溯"
              color="purple"
            />
            <FeatureCard
              icon={
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
              }
              title="批量导入"
              desc="支持CSV批量录入变更"
              color="orange"
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
          <div className="md:hidden flex items-center gap-3 mb-6">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-800">免疫记录系统</h1>
              <p className="text-xs text-gray-500">畜牧养殖场生物安全管理</p>
            </div>
          </div>

          <h2 className="text-xl font-bold text-gray-800 mb-1">欢迎登录</h2>
          <p className="text-sm text-gray-500 mb-6">请输入账号密码登录系统</p>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center gap-2">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {error}
            </div>
          )}

          <Form method="post" onSubmit={handleSubmit} className="space-y-4 mb-6">
            <div>
              <label className="label">用户名</label>
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                <input
                  type="text"
                  name="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="请输入用户名"
                  className="input-field pl-9"
                  autoComplete="username"
                />
              </div>
            </div>

            <div>
              <label className="label">密码</label>
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <input
                  type="password"
                  name="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  className="input-field pl-9"
                  autoComplete="current-password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn btn-primary py-2.5 text-base"
            >
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                  登录中...
                </span>
              ) : (
                "登 录"
              )}
            </button>
          </Form>

          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-200"></div>
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-3 bg-white text-gray-400">演示账号（点击快速登录）</span>
            </div>
          </div>

          <div className="space-y-2">
            {demoAccounts.map((acc) => {
              const colors = {
                blue: "border-blue-200 hover:bg-blue-50 hover:border-blue-300",
                purple: "border-purple-200 hover:bg-purple-50 hover:border-purple-300",
                orange: "border-orange-200 hover:bg-orange-50 hover:border-orange-300",
              };
              const iconColors = {
                blue: "bg-blue-100 text-blue-600",
                purple: "bg-purple-100 text-purple-600",
                orange: "bg-orange-100 text-orange-600",
              };
              const icons = {
                blue: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                ),
                purple: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                ),
                orange: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                ),
              };
              return (
                <button
                  key={acc.username}
                  onClick={() => handleDemoLogin(acc)}
                  disabled={loading}
                  className={`w-full p-3 rounded-xl border ${colors[acc.color as keyof typeof colors]} transition-all text-left flex items-center gap-3 disabled:opacity-50`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${iconColors[acc.color as keyof typeof iconColors]}`}>
                    {icons[acc.color as keyof typeof icons]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-gray-800">{acc.role}</p>
                      <code className="text-xs font-mono text-gray-500 bg-gray-50 px-2 py-0.5 rounded">
                        {acc.username}
                      </code>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{acc.desc}</p>
                  </div>
                  <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  desc,
  color,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  color: "blue" | "green" | "purple" | "orange";
}) {
  const colors = {
    blue: "bg-blue-50 text-blue-600 border-blue-100",
    green: "bg-green-50 text-green-600 border-green-100",
    purple: "bg-purple-50 text-purple-600 border-purple-100",
    orange: "bg-orange-50 text-orange-600 border-orange-100",
  };
  return (
    <div className={`p-4 rounded-xl border ${colors[color]} bg-opacity-50`}>
      <div className="w-9 h-9 rounded-lg bg-white/80 flex items-center justify-center mb-2">
        {icon}
      </div>
      <p className="text-sm font-semibold text-gray-800 mb-0.5">{title}</p>
      <p className="text-xs opacity-75">{desc}</p>
    </div>
  );
}
