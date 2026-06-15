import type { MetaFunction } from "@remix-run/node";
import { Form, useNavigate, useActionData } from "@remix-run/react";
import { useState } from "react";
import { json, redirect } from "@remix-run/node";
import type { ActionFunction } from "@remix-run/node";

export const meta: MetaFunction = () => {
  return [
    { title: "登录 - 养老护理院-批量导入后校验餐食服务单系统" },
  ];
};

export const action: ActionFunction = async ({ request }) => {
  const formData = await request.formData();
  const username = formData.get("username") as string;
  const password = formData.get("password") as string;

  try {
    const response = await fetch("http://localhost:8006/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return json({ error: errorData.detail || "登录失败，请检查用户名和密码" });
    }

    const data = await response.json();
    return json({ 
      success: true, 
      token: data.token, 
      user: data.user 
    });
  } catch (error) {
    return json({ error: "网络错误，请稍后重试" });
  }
};

export default function LoginPage() {
  const actionData = useActionData<typeof action>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    
    const formData = new FormData(e.currentTarget);
    const username = formData.get("username") as string;
    const password = formData.get("password") as string;

    try {
      const response = await fetch("http://localhost:8006/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.detail || "登录失败，请检查用户名和密码");
        setLoading(false);
        return;
      }

      const data = await response.json();
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      navigate("/orders");
    } catch (error) {
      alert("网络错误，请稍后重试");
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">餐食服务单管理系统</h1>
        <p className="login-subtitle">养老护理院-批量导入后校验餐食服务单系统</p>
        
        {actionData?.error && (
          <div className="login-error">{actionData.error}</div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">用户名</label>
            <input
              type="text"
              name="username"
              className="form-input"
              placeholder="请输入用户名"
              defaultValue=""
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">密码</label>
            <input
              type="password"
              name="password"
              className="form-input"
              placeholder="请输入密码"
              defaultValue=""
              required
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", padding: "10px", marginTop: "8px" }}
            disabled={loading}
          >
            {loading ? "登录中..." : "登 录"}
          </button>
        </form>

        <div style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid #e5e7eb" }}>
          <p style={{ fontSize: "12px", color: "#9ca3af", marginBottom: "8px" }}>演示账号：</p>
          <div style={{ fontSize: "12px", color: "#6b7280", lineHeight: "1.8" }}>
            <div>餐食服务登记员：registrar / 123456</div>
            <div>餐食服务审核主管：auditor / 123456</div>
            <div>养老护理院复核负责人：verifier / 123456</div>
          </div>
        </div>
      </div>
    </div>
  );
}
