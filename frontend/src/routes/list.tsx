import { createSignal, onMount } from "solid-js";
import { A } from "@solidjs/router";
import StatisticsCards from "../components/StatisticsCards";
import ApplicationList from "../components/ApplicationList";
import { authStore } from "../store/auth";

export default function ListPage() {
  const [refreshTrigger, setRefreshTrigger] = createSignal(0);
  const [activeTab, setActiveTab] = createSignal("list");

  onMount(() => {
    if (!authStore.token()) {
      if (typeof window !== "undefined") {
        window.location.href = "/login";
      }
    }
  });

  const handleRefresh = () => {
    setRefreshTrigger((t) => t + 1);
  };

  return (
    <div class="page">
      <header class="header">
        <div class="container header-content">
          <div class="logo">企业入驻管理系统</div>
          <div class="user-info">
            <span class="user-name">
              {authStore.user()?.name} ({authStore.user()?.role})
            </span>
            <button
              class="logout-btn"
              onClick={() => {
                authStore.logout();
                if (typeof window !== "undefined") {
                  window.location.href = "/login";
                }
              }}
            >
              退出
            </button>
          </div>
        </div>
      </header>

      <main class="main">
        <div class="container">
          <div class="tabs">
            <A href="/">
              <button class={`tab ${activeTab() === "workspace" ? "active" : ""}`} onClick={() => setActiveTab("workspace")}>
                工作台
              </button>
            </A>
            <button class={`tab ${activeTab() === "list" ? "active" : ""}`} onClick={() => setActiveTab("list")}>
              企业入驻单列表
            </button>
            {authStore.isCommissioner() && (
              <A href="/new">
                <button class="tab" onClick={() => setActiveTab("new")}>
                  新建入驻单
                </button>
              </A>
            )}
          </div>

          <StatisticsCards />

          <div class="section-title">企业入驻单列表</div>

          <ApplicationList refreshTrigger={refreshTrigger()} />
        </div>
      </main>
    </div>
  );
}
