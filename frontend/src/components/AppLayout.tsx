import { Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { clearToken } from "@/lib/api";

export default function AppLayout(props: { children: any; user: any }) {
  const navigate = useNavigate();

  const handleLogout = () => {
    clearToken();
    navigate("/login");
  };

  const handleSwitchRole = () => {
    clearToken();
    navigate("/login");
  };

  return (
    <div class="app-container">
      <Show when={props.user}>
        <header class="app-header">
          <h1>🏦 银行网点 - 批量导入后校验资料年检单系统</h1>
          <div class="user-info">
            <span>{props.user?.real_name}</span>
            <span class="role-badge">{props.user?.role}</span>
            <button class="logout-btn" onClick={handleSwitchRole}>
              切换角色
            </button>
            <button class="logout-btn" onClick={handleLogout}>
              退出
            </button>
          </div>
        </header>
      </Show>
      <main class="app-main">{props.children}</main>
    </div>
  );
}
