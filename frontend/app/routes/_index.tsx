import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { Form, Link, useActionData, useNavigation } from "@remix-run/react";
import { json } from "@remix-run/node";
import { useState } from "react";
import { loginApi } from "~/api";
import { createUserSession, getUserSession } from "~/session.server";

export const meta: MetaFunction = () => {
  return [
    { title: "冷链物流仓-月底集中处理温控巡检单系统" },
    { name: "description", content: "冷链物流仓温控巡检单集中处理系统" },
  ];
};

export async function loader({ request }: LoaderFunctionArgs) {
  const { user } = await getUserSession(request);
  if (user) {
    return Response.redirect("/dashboard");
  }
  return json({});
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const username = String(formData.get("username") || "");
  const password = String(formData.get("password") || "");

  try {
    const data = await loginApi(username, password);
    return createUserSession(data, "/dashboard");
  } catch (err: any) {
    return json({ error: err.message || "登录失败" }, { status: 400 });
  }
}

export default function Login() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [selectedDemo, setSelectedDemo] = useState<string>("");

  const demoAccounts = [
    { username: "registrar", name: "张登记", title: "温控巡检登记员（仓管员）", desc: "发起巡检单、补正提交" },
    { username: "auditor", name: "李主管", title: "温控巡检审核主管（温控主管）", desc: "办理审核、退回补正" },
    { username: "reviewer", name: "王经理", title: "冷链物流仓复核负责人（仓储经理）", desc: "复核归档、同步" },
  ];

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(135deg, #1e3a8a 0%, #1e40af 50%, #2563eb 100%)",
      padding: 24,
    }}>
      <div className="card" style={{ width: "100%", maxWidth: 960, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
          <div style={{
            background: "linear-gradient(135deg, #1e40af 0%, #2563eb 100%)",
            padding: 48,
            color: "#fff",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}>
            <div>
              <div style={{
                fontSize: 14, fontWeight: 500, opacity: 0.8, marginBottom: 12,
                letterSpacing: 2,
              }}>
                冷链物流管理系统
              </div>
              <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 12, lineHeight: 1.3 }}>
                冷链物流仓<br />月底集中处理<br />温控巡检单系统
              </h1>
              <p style={{ fontSize: 14, opacity: 0.85, lineHeight: 1.7 }}>
                统一管理温度巡检、偏差处置、温控巡检单登记三方数据核对，
                按岗位分工协作，确保温控合规与流程闭环。
              </p>
            </div>
            <div style={{ fontSize: 12, opacity: 0.6 }}>
              © 2026 冷链物流仓管理系统 · v1.0
            </div>
          </div>

          <div style={{ padding: 48 }}>
            <h2 style={{ fontSize: 22, fontWeight: 600, marginBottom: 8 }}>系统登录</h2>
            <p style={{ fontSize: 14, color: "#64748b", marginBottom: 28 }}>
              请选择或输入账号密码登录系统
            </p>

            {actionData?.error && (
              <div className="alert alert-error">{actionData.error}</div>
            )}

            <div style={{ marginBottom: 24 }}>
              <div className="label" style={{ marginBottom: 8 }}>快速选择演示账号</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => setSelectedDemo(acc.username)}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: selectedDemo === acc.username
                        ? "2px solid #2563eb"
                        : "1px solid #e2e8f0",
                      background: selectedDemo === acc.username ? "#eff6ff" : "#fff",
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 14, color: "#0f172a" }}>
                      {acc.name} · {acc.title}
                    </div>
                    <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                      账号: {acc.username} / {acc.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <Form method="post">
              <div className="form-row">
                <label className="label">用户名</label>
                <input
                  className="input"
                  name="username"
                  defaultValue={selectedDemo}
                  placeholder="请输入用户名"
                  required
                />
              </div>
              <div className="form-row">
                <label className="label">密码</label>
                <input
                  className="input"
                  type="password"
                  name="password"
                  defaultValue={selectedDemo ? "123456" : ""}
                  placeholder="请输入密码（演示账号密码均为 123456）"
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: "100%", padding: "12px", justifyContent: "center", fontSize: 15 }}
                disabled={navigation.state === "submitting"}
              >
                {navigation.state === "submitting" ? "登录中..." : "登 录"}
              </button>
            </Form>

            <p style={{ fontSize: 12, color: "#94a3b8", textAlign: "center", marginTop: 20 }}>
              登录即代表同意服务条款与隐私政策
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
