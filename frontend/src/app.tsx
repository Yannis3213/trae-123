import type { Component } from "solid-js";
import { Suspense } from "solid-js";
import { getCurrentUser, roleLabel } from "~/lib/api";
import "./app.css";

function Header() {
  const user = getCurrentUser();

  function handleLogout() {
    if (typeof window === "undefined") return;
    localStorage.removeItem("cc_user");
    localStorage.removeItem("cc_user_id");
    localStorage.removeItem("cc_user_role");
    localStorage.removeItem("cc_token");
    window.location.href = "/login";
  }

  return (
    <header class="bg-slate-800 text-white px-6 py-4 shadow-lg">
      <div class="max-w-7xl mx-auto flex items-center justify-between">
        <a href="/" class="text-xl font-bold" style={{ "text-decoration": "none", color: "white" }}>
          连锁药房 · 冷链巡检单系统
        </a>
        <nav class="flex gap-4 text-sm items-center">
          <a href="/" style={{ color: "#67e8f9" }}>首页</a>
          <a href="/forms" style={{ color: "#67e8f9" }}>巡检单列表</a>
          <a href="/import" style={{ color: "#67e8f9" }}>批量导入</a>
          <a href="/stats" style={{ color: "#67e8f9" }}>统计</a>
          {user ? (
            <span class="ml-4 text-xs bg-slate-700 px-2 py-1 rounded">
              {user.name} · {roleLabel(user.role)}
              <button onClick={handleLogout} style={{ "margin-left": "8px", color: "#67e8f9", background: "none", border: "none", cursor: "pointer", "text-decoration": "underline" }}>退出</button>
            </span>
          ) : (
            <a href="/login" style={{ color: "#67e8f9" }}>登录</a>
          )}
        </nav>
      </div>
    </header>
  );
}

const App: Component = (props) => {
  return (
    <Suspense>
      <div class="min-h-screen bg-slate-50">
        <Header />
        <main class="max-w-7xl mx-auto px-6 py-6">
          {props.children}
        </main>
      </div>
    </Suspense>
  );
};

export default App;
