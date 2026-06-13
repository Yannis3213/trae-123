import { createSignal, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { post, setToken, setUser } from "@/lib/api";
import type { LoginResponse } from "@/lib/types";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");

  const handleLogin = async (e: Event) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await post<LoginResponse>("/auth/login", {
        username: username(),
        password: password(),
      });
      if (res.code === 0 && res.data) {
        setToken(res.data.token);
        setUser(res.data);
        navigate("/");
      } else {
        setError(res.message || "登录失败");
      }
    } catch (err: any) {
      setError(err.message || "网络错误");
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = (uname: string) => {
    setUsername(uname);
    setPassword("123456");
  };

  return (
    <div class="login-page">
      <div class="login-card">
        <h2>🏦 银行资料年检单系统</h2>
        <p class="subtitle">批量导入后校验 · 资料年检工作台</p>

        <Show when={error()}>
          <div class="error-message">{error()}</div>
        </Show>

        <form onSubmit={handleLogin}>
          <div class="form-group">
            <label>用户名</label>
            <input
              type="text"
              value={username()}
              onInput={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              required
            />
          </div>
          <div class="form-group">
            <label>密码</label>
            <input
              type="password"
              value={password()}
              onInput={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              required
            />
          </div>
          <button type="submit" class="btn-primary" disabled={loading()}>
            {loading() ? "登录中..." : "登 录"}
          </button>
        </form>

        <div class="demo-accounts">
          <h3>演示账号（密码均为 123456）：</h3>
          <div class="demo-account" onClick={() => quickLogin("kehujingli")} style="cursor:pointer">
            <span>客户经理</span>
            <span>kehujingli</span>
          </div>
          <div class="demo-account" onClick={() => quickLogin("yunyingzhuguan")} style="cursor:pointer">
            <span>运营主管</span>
            <span>yunyingzhuguan</span>
          </div>
          <div class="demo-account" onClick={() => quickLogin("zhihanghangzhang")} style="cursor:pointer">
            <span>支行行长</span>
            <span>zhihanghangzhang</span>
          </div>
        </div>
      </div>
    </div>
  );
}
