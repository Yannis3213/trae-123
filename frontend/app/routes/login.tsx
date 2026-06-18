import { useState } from "react";
import { useNavigate } from "@remix-run/react";
import { login } from "~/utils/api";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("123456");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const result = await login(username, password);
      if (result.success) {
        localStorage.setItem("token", result.data.token);
        localStorage.setItem("user", JSON.stringify(result.data.user));
        localStorage.setItem("currentRole", result.data.user.role);
        navigate("/");
      } else {
        setError(result.message);
      }
    } catch (err: any) {
      setError("登录失败，请检查网络连接");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">燃气服务公司</h1>
        <p className="login-subtitle">月底集中处理换表申请系统</p>

        {error && <div className="error-banner">{error}</div>}

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label required">用户名</label>
            <input
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
            />
          </div>

          <div className="form-group">
            <label className="form-label required">密码</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary login-btn"
            disabled={loading}
          >
            {loading ? "登录中..." : "登录"}
          </button>
        </form>

        <div className="login-tips">
          <strong>演示账号：</strong>
          <br />
          管理员：admin / 123456
          <br />
          客服专员：cs_zhang / 123456
          <br />
          施工主管：construct_wang / 123456
          <br />
          验收员：inspect_liu / 123456
          <br />
          运营管理员：ops_sun / 123456
        </div>
      </div>
    </div>
  );
}
