import { useState } from "preact/hooks";
import { login, setToken, roleNames } from "../utils/api.ts";

export default function LoginIsland() {
  const [selectedRole, setSelectedRole] = useState("customer_service");
  const [username, setUsername] = useState("cs001");
  const [password, setPassword] = useState("123456");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const roleAccounts = [
    { role: "customer_service", name: "客服坐席", username: "cs001", desc: "处理知识库反馈" },
    { role: "quality_supervisor", name: "质检主管", username: "qs001", desc: "创建、派发、修订、退回" },
    { role: "service_manager", name: "客服经理", username: "sm001", desc: "发布确认、退回、归档" },
  ];

  const handleRoleSelect = (role: string, uname: string) => {
    setSelectedRole(role);
    setUsername(uname);
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await login(username, password);
      if (result.code === 0 && result.data) {
        setToken(result.data.token);
        localStorage.setItem("user", JSON.stringify(result.data.user));
        window.location.href = "/revisions";
      } else {
        setError(result.message || "登录失败");
      }
    } catch (err: any) {
      setError("登录失败：" + (err?.message || "网络错误"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="login-container">
      <div class="login-card">
        <h2 class="login-title">📞 客服呼叫中心</h2>
        <p class="login-subtitle">批量导入后校验知识修订单系统</p>

        <div class="role-selector">
          {roleAccounts.map((item) => (
            <div
              key={item.role}
              class={`role-option ${selectedRole === item.role ? "active" : ""}`}
              onClick={() => handleRoleSelect(item.role, item.username)}
            >
              <div class="role-option-name">{item.name}</div>
              <div class="role-option-desc">{item.desc}</div>
            </div>
          ))}
        </div>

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
              placeholder="请输入密码（默认 123456）"
            />
          </div>
          {error && (
            <div class="alert alert-error" style="margin-bottom:16px;">
              {error}
            </div>
          )}
          <button
            type="submit"
            class="btn btn-primary"
            style="width:100%;padding:10px;"
            disabled={loading}
          >
            {loading ? "登录中..." : "登 录"}
          </button>
        </form>

        <p style="text-align:center;margin-top:20px;color:#999;font-size:12px;">
          演示账号：cs001 / qs001 / sm001，密码均为 123456
        </p>
      </div>
    </div>
  );
}
