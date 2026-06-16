import { useState } from "react";
import { useNavigate } from "@remix-run/react";
import { login, setToken, roleLabels } from "~/api";
import type { Role } from "~/types";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const demoAccounts: { username: string; role: Role; name: string }[] = [
    { username: "registrar", role: "registrar", name: "张登记" },
    { username: "auditor", role: "audit_supervisor", name: "李审核" },
    { username: "reviewer", role: "review_leader", name: "王复核" },
    { username: "dispatch", role: "dispatch_customer_service", name: "赵派单" },
    { username: "supervisor", role: "service_supervisor", name: "孙督导" },
    { username: "citymanager", role: "city_manager", name: "周经理" },
  ];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await login(username, password);
      if (res.success && res.data) {
        setToken(res.data.token);
        localStorage.setItem("user", JSON.stringify(res.data.user));
        navigate("/");
      } else {
        setError(res.message || "登录失败");
      }
    } catch (e) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = (uname: string) => {
    setUsername(uname);
    setPassword("123456");
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #1890ff 0%, #096dd9 100%)",
      }}
    >
      <div
        style={{
          width: 420,
          background: "#fff",
          borderRadius: 12,
          padding: 40,
          boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
        }}
      >
        <h1
          style={{
            fontSize: 24,
            textAlign: "center",
            marginBottom: 8,
            color: "#333",
          }}
        >
          🏠 家政服务平台
        </h1>
        <p
          style={{
            textAlign: "center",
            color: "#999",
            marginBottom: 32,
            fontSize: 14,
          }}
        >
          月底集中处理订单系统
        </p>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 20 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div className="form-item">
            <label className="form-label">用户名</label>
            <input
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              required
            />
          </div>
          <div className="form-item">
            <label className="form-label">密码</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              required
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", height: 42, fontSize: 16 }}
            disabled={loading}
          >
            {loading ? "登录中..." : "登录"}
          </button>
        </form>

        <div style={{ marginTop: 28, borderTop: "1px solid #f0f0f0", paddingTop: 20 }}>
          <p style={{ fontSize: 13, color: "#999", marginBottom: 12 }}>演示账号（密码均为 123456）：</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {demoAccounts.map((acc) => (
              <button
                key={acc.username}
                type="button"
                className="btn btn-default btn-sm"
                onClick={() => quickLogin(acc.username)}
                title={roleLabels[acc.role]}
                style={{ fontSize: 12 }}
              >
                {roleLabels[acc.role]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
