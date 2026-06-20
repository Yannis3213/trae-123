import { useState } from "react";
import { useNavigate } from "@remix-run/react";
import { api, roleMap, User } from "~/lib/api";

const demoUsers = [
  { username: "sales01", name: "张明", role: "salesman" },
  { username: "docs01", name: "李芳", role: "docs_supervisor" },
  { username: "manager01", name: "王强", role: "business_manager" },
];

export default function Login() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleLogin = async (username: string) => {
    setLoading(true);
    setError("");

    try {
      const user: User = await api.login(username);
      localStorage.setItem("userId", String(user.id));
      localStorage.setItem("userName", user.name);
      localStorage.setItem("userRole", user.role);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <h1 className="login-title">外贸公司收汇核销系统</h1>
        <p className="login-subtitle">批量导入后校验收汇记录</p>

        {error && <div className="alert alert-error">{error}</div>}

        <p style={{ fontSize: "13px", color: "#6b7280", marginTop: "16px" }}>
          选择演示账号登录：
        </p>

        <div className="login-users">
          {demoUsers.map((user) => (
            <button
              key={user.username}
              className="login-user-btn"
              onClick={() => handleLogin(user.username)}
              disabled={loading}
            >
              <span className="login-user-name">{user.name}</span>
              <span className="login-user-role">{roleMap[user.role]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
