import { useState } from "preact/hooks";
import { login, setToken, roleNames } from "../utils/api.ts";

export default function LoginPage() {
  const [username, setUsername] = useState("qs001");
  const [password, setPassword] = useState("123456");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedRole, setSelectedRole] = useState("quality_supervisor");

  const roleAccounts = [
    { role: "customer_service", username: "cs001", name: "张客服" },
    { role: "quality_supervisor", username: "qs001", name: "王质检" },
    { role: "service_manager", username: "sm001", name: "赵经理" },
  ];

  const handleRoleSelect = (role: string, uname: string) => {
    setSelectedRole(role);
    setUsername(uname);
    setPassword("123456");
    setError("");
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const result = await login(username, password);
      if (result.code === 0 && result.data) {
        setToken(result.data.token);
        localStorage.setItem("user", JSON.stringify(result.data.user));
        window.location.href = "/revisions";
      } else {
        setError(result.message || "登录失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="login-container">
      <div class="login-card">
        <h2 class="login-title">客服呼叫中心</h2>
        <p class="login-subtitle">批量导入后校验知识修订单系统</p>

        <div class="role-selector">
          {roleAccounts.map((acc) => (
            <div
              class={`role-option ${selectedRole === acc.role ? "active" : ""}`}
              onClick={() => handleRoleSelect(acc.role, acc.username)}
            >
              <div class="role-option-name">{roleNames[acc.role]}</div>
              <div class="role-option-desc">{acc.name}</div>
            </div>
          ))}
        </div>

        {error && <div class="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div class="form-item">
            <label class="form-label">用户名</label>
            <input
              type="text"
              class="form-input"
              value={username}
              onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
              placeholder="请输入用户名"
            />
          </div>
          <div class="form-item">
            <label class="form-label">密码</label>
            <input
              type="password"
              class="form-input"
              value={password}
              onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
              placeholder="请输入密码"
            />
          </div>
          <button
            type="submit"
            class="btn btn-primary"
            style="width: 100%; padding: 10px; margin-top: 8px;"
            disabled={loading}
          >
            {loading ? "登录中..." : "登 录"}
          </button>
        </form>

        <div style="margin-top: 20px; padding-top: 16px; border-top: 1px solid #f0f0f0;">
          <p class="text-xs text-gray">
            演示账号密码均为 <code>123456</code>
          </p>
        </div>
      </div>
    </div>
  );
}
