import { useState, useEffect } from "react";
import { useNavigate } from "@remix-run/react";
import { useAuth } from "../utils/auth";

export default function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) navigate("/");
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await login(username, password);
      navigate("/");
    } catch (err) {
      setError(err.message || "登录失败");
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>社区健身房</h1>
        <p className="subtitle">批量导入后校验续费任务系统</p>
        {error && <div className="login-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>用户名</label>
            <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="请输入用户名" />
          </div>
          <div className="form-group">
            <label>密码</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="请输入密码" />
          </div>
          <button type="submit" className="btn btn-primary">登录</button>
        </form>
        <div className="demo-accounts">
          <h3>演示账号</h3>
          <table>
            <thead><tr><th>角色</th><th>用户名</th><th>密码</th></tr></thead>
            <tbody>
              <tr><td>会籍顾问</td><td>consultant1</td><td>123456</td></tr>
              <tr><td>私教主管</td><td>pt_supervisor1</td><td>123456</td></tr>
              <tr><td>门店经理</td><td>store_manager1</td><td>123456</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
