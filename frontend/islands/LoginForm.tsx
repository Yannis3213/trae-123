import { useState } from "preact/hooks";
import { apiCall, setUser } from "../utils/api.ts";

export default function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!username || !password) {
      setError("请输入用户名和密码");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await apiCall("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });

      if (result.success) {
        setUser(result.data);
        window.location.href = "/requisitions";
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
    <div className="login-container">
      <div className="login-card">
        <h2>K12教材领用单系统</h2>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">用户名</label>
            <input
              type="text"
              className="form-input"
              value={username}
              onInput={(e) => setUsername((e.target as HTMLInputElement).value)}
              placeholder="请输入用户名"
            />
          </div>
          <div className="form-group">
            <label className="form-label">密码</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
              placeholder="请输入密码"
            />
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
            {loading ? "登录中..." : "登 录"}
          </button>
        </form>
        <div style={{ marginTop: "20px", fontSize: "12px", color: "#999" }}>
          <p>演示账号：</p>
          <p>教务老师: teacher1 / 123456</p>
          <p>班主任: headteacher1 / 123456</p>
          <p>校区校长: principal1 / 123456</p>
        </div>
      </div>
    </div>
  );
}
