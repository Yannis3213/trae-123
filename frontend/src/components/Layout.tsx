import { A, useNavigate } from "@solidjs/router";
import { useLocation } from "@solidjs/router";
import { Component, JSX } from "solid-js";
import { getUser, setUser } from "../lib/api";

export const Layout: Component<{ children: JSX.Element }> = (props) => {
  const nav = useNavigate();
  const loc = useLocation();
  const user = getUser();

  const isActive = (p: string) => {
    return loc.pathname === p || loc.pathname.startsWith(p + "/");
  };

  const logout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    }
    setUser(null);
    nav("/");
  };

  if (!user) {
    nav("/");
    return null;
  }

  return (
    <div class="app-shell">
      <header class="app-header">
        <h1>🐾 宠物医院 · 寄养申请校验系统</h1>
        <div class="user-info">
          <span>
            👤 {user.real_name}
            <span style={{ opacity: 0.7, marginLeft: 8 }}>
              ({user.role === "veterinarian" ? "兽医师" : user.role === "reviewer" ? "复核员" : "办理员"})
            </span>
          </span>
          <button onClick={logout}>退出登录</button>
        </div>
      </header>
      <nav class="nav-tabs">
        <A href="/dashboard" class={isActive("/dashboard") ? "active" : ""}>寄养申请登记</A>
        <A href="/verification" class={isActive("/verification") ? "active" : ""}>过程核验</A>
        <A href="/review" class={isActive("/review") ? "active" : ""}>复核归档</A>
        <A href="/ledger" class={isActive("/ledger") ? "active" : ""}>寄养申请台账</A>
        <A href="/batch" class={isActive("/batch") ? "active" : ""}>批量导入</A>
        <A href="/batch-audit" class={isActive("/batch-audit") ? "active" : ""}>批量审计记录</A>
        <A href="/corrections" class={isActive("/corrections") ? "active" : ""}>补正入口</A>
        <A href="/settings" class={isActive("/settings") ? "active" : ""}>系统设置</A>
      </nav>
      <main class="main-content">{props.children}</main>
    </div>
  );
};
