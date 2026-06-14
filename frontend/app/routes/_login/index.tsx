import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { Form, Link, useActionData, useNavigation, useSubmit } from "@remix-run/react";
import { useEffect, useState } from "react";
import { getSessionData, setSessionAndRedirect, API_BASE_URL, clearSessionAndRedirect } from "~/services/auth.server";
import { setLocalAuth } from "~/utils/auth";
import type { User } from "~/utils/types";
import { useApp } from "~/root";

export const meta: MetaFunction = () => {
  return [
    { title: "登录 - 畜牧免疫管理系统" },
    { name: "description", content: "畜牧养殖场免疫记录闭环管理系统" },
  ];
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const session = await getSessionData(request);
  if (session) return redirect("/");
  return json({ ok: true });
};

type ActionResult = {
  ok: boolean;
  error?: string;
  token?: string;
  user?: User;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const formData = await request.formData();
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "").trim();

  if (!username || !password) {
    return json<ActionResult>({ ok: false, error: "请输入用户名和密码" }, { status: 400 });
  }

  try {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const text = await res.text();
    let result: any;
    try {
      result = JSON.parse(text);
    } catch (_) {
      return json<ActionResult>(
        { ok: false, error: "后端服务未启动，请先启动后端（端口 8007）" },
        { status: 500 }
      );
    }

    if (!res.ok || !result.success) {
      return json<ActionResult>(
        { ok: false, error: result.error || result.message || "登录失败" },
        { status: 401 }
      );
    }

    const token = result.data.token;
    const user = result.data.user;

    if (!token || !user) {
      return json<ActionResult>({ ok: false, error: "后端返回格式异常" }, { status: 500 });
    }

    const clientOnly = formData.get("client_only") === "1";
    if (clientOnly) {
      return json<ActionResult>({ ok: true, token, user });
    }

    return setSessionAndRedirect(request, { token, user }, "/");
  } catch (e: any) {
    return json<ActionResult>(
      { ok: false, error: e.message || "网络连接失败，请检查后端服务" },
      { status: 500 }
    );
  }
};

export default function LoginPage() {
  const actionData = useActionData<ActionResult>();
  const navigation = useNavigation();
  const submit = useSubmit();
  const { login } = useApp();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errMsg, setErrMsg] = useState("");

  const loading = navigation.state === "submitting";

  useEffect(() => {
    if (actionData) {
      if (!actionData.ok) {
        setErrMsg(actionData.error || "登录失败");
      } else if (actionData.token && actionData.user) {
        login(actionData.token, actionData.user);
      }
    }
  }, [actionData, login]);

  const quickFill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setErrMsg("");
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!username || !password) {
      setErrMsg("请输入用户名和密码");
      return;
    }
    setErrMsg("");
    const formData = new FormData();
    formData.append("username", username);
    formData.append("password", password);
    submit(formData, { method: "post" });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 via-white to-blue-50">
      <div className="w-full max-w-md p-8 bg-white rounded-2xl shadow-xl border border-gray-100">
        <div className="text-center mb-8">
          <div className="text-6xl mb-4">🐷</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">畜牧免疫管理系统</h1>
          <p className="text-sm text-gray-500">养殖场免疫记录闭环管理 · 试用版</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition"
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition"
              autoComplete="current-password"
            />
          </div>

          {errMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              ⚠️ {errMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? "登录中..." : "登 录"}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-gray-100">
          <p className="text-xs text-gray-500 mb-3 font-medium">🎯 演示账号（密码同用户名）：</p>
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => quickFill("breeder01", "breeder01")}
              className="text-xs py-2 px-2 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg border border-amber-200 transition"
            >
              🧑‍🌾<br />饲养员
            </button>
            <button
              onClick={() => quickFill("vet01", "vet01")}
              className="text-xs py-2 px-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg border border-blue-200 transition"
            >
              👨‍⚕️<br />兽医主管
            </button>
            <button
              onClick={() => quickFill("manager01", "manager01")}
              className="text-xs py-2 px-2 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-lg border border-purple-200 transition"
            >
              👨‍💼<br />场长
            </button>
          </div>
          <p className="text-xs text-gray-400 mt-3">
            点击上方角色可一键填入账号密码
          </p>
        </div>

        <div className="mt-6 text-center text-xs text-gray-400">
          <p>后端端口 8007 · 前端端口 3007</p>
        </div>
      </div>
    </div>
  );
}
