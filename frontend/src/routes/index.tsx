import { createSignal, createEffect, onMount, For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { authStore } from "../store/auth";
import { api } from "../lib/api";
import { statusLabels, warningLabels, formatDateShort, getDaysRemaining, statusColors, warningColors, roleLabels } from "../lib/utils";
import StatisticsCards from "../components/StatisticsCards";

interface Application {
  id: string;
  application_no: string;
  enterprise_name: string;
  current_node: string;
  status: string;
  sub_status: string;
  warning_status: string;
  deadline: string;
  commissioner_id: string | null;
  commissioner_name: string | null;
}

export default function Home() {
  const navigate = useNavigate();
  const [applyList, setApplyList] = createSignal<Application[]>([]);
  const [reviewList, setReviewList] = createSignal<Application[]>([]);
  const [registerList, setRegisterList] = createSignal<Application[]>([]);
  const [loading, setLoading] = createSignal(false);

  createEffect(() => {
    if (!authStore.user()) {
      navigate("/login");
    }
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [apply, review, register] = await Promise.all([
        api.getApplicationsByNode("apply"),
        api.getApplicationsByNode("review"),
        api.getApplicationsByNode("register"),
      ]);
      setApplyList(apply);
      setReviewList(review);
      setRegisterList(register);
    } catch (e) {
      console.error("Failed to load applications:", e);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    if (authStore.user()) {
      loadData();
    }
  });

  const handleCardClick = (item: Application) => {
    navigate(`/applications/${item.id}`);
  };

  const handleLogout = () => {
    authStore.logout();
    navigate("/login");
  };

  const getCardClass = (item: Application) => {
    let cls = "workspace-card";
    if (item.warning_status === "overdue") {
      cls += " overdue";
    } else if (item.warning_status === "nearing") {
      cls += " nearing";
    }
    return cls;
  };

  const getWarningTagClass = (status: string) => {
    if (status === "overdue") return "tag tag-red";
    if (status === "nearing") return "tag tag-orange";
    return "tag tag-green";
  };

  return (
    <Show when={authStore.user()}>
      <div class="page">
        <header class="header">
          <div class="container">
            <div class="header-content">
              <div class="logo">园区招商管理系统</div>
              <div class="user-info">
                <span class="tag tag-blue">{roleLabels[authStore.user()!.role]}</span>
                <span class="user-name">{authStore.user()!.name}</span>
                <button class="logout-btn" onClick={handleLogout}>退出</button>
              </div>
            </div>
          </div>
        </header>
        <main class="main">
          <div class="container">
            <StatisticsCards />

            <h3 class="section-title">工作台</h3>

            <div class="workspace">
              <div class="workspace-column">
                <h3>
                  <span>入驻申请</span>
                  <span class="count">{applyList().length}</span>
                </h3>
                <Show when={loading()}>
                  <div class="empty">加载中...</div>
                </Show>
                <Show when={!loading() && applyList().length === 0}>
                  <div class="empty">暂无数据</div>
                </Show>
                <Show when={!loading() && applyList().length > 0}>
                  <div class="workspace-list">
                    <For each={applyList()}>
                      {(item) => (
                        <div
                          class={getCardClass(item)}
                          onClick={() => handleCardClick(item)}
                        >
                          <div class="title">{item.enterprise_name}</div>
                          <div class="meta">
                            <span>{item.application_no}</span>
                            <span style={`color: ${statusColors[item.status] || '#333'}`}>
                              {statusLabels[item.status]}
                            </span>
                          </div>
                          <div class="meta" style="margin-top: 4px;">
                            <span class={getWarningTagClass(item.warning_status)}>
                              {warningLabels[item.warning_status]}
                            </span>
                            <span>{getDaysRemaining(item.deadline)}</span>
                          </div>
                          <div class="meta" style="margin-top: 4px;">
                            <span style="color: #888;">责任人：{item.commissioner_name || "-"}</span>
                            <span style="color: #888;">{formatDateShort(item.deadline)}</span>
                          </div>
                        </div>
                      )}
                    </For>
                  </div>
                </Show>
              </div>

              <div class="workspace-column">
                <h3>
                  <span>资质审核</span>
                  <span class="count">{reviewList().length}</span>
                </h3>
                <Show when={loading()}>
                  <div class="empty">加载中...</div>
                </Show>
                <Show when={!loading() && reviewList().length === 0}>
                  <div class="empty">暂无数据</div>
                </Show>
                <Show when={!loading() && reviewList().length > 0}>
                  <div class="workspace-list">
                    <For each={reviewList()}>
                      {(item) => (
                        <div
                          class={getCardClass(item)}
                          onClick={() => handleCardClick(item)}
                        >
                          <div class="title">{item.enterprise_name}</div>
                          <div class="meta">
                            <span>{item.application_no}</span>
                            <span style={`color: ${statusColors[item.status] || '#333'}`}>
                              {statusLabels[item.status]}
                            </span>
                          </div>
                          <div class="meta" style="margin-top: 4px;">
                            <span class={getWarningTagClass(item.warning_status)}>
                              {warningLabels[item.warning_status]}
                            </span>
                            <span>{getDaysRemaining(item.deadline)}</span>
                          </div>
                          <div class="meta" style="margin-top: 4px;">
                            <span style="color: #888;">责任人：{item.commissioner_name || "-"}</span>
                            <span style="color: #888;">{formatDateShort(item.deadline)}</span>
                          </div>
                        </div>
                      )}
                    </For>
                  </div>
                </Show>
              </div>

              <div class="workspace-column">
                <h3>
                  <span>企业入驻单登记</span>
                  <span class="count">{registerList().length}</span>
                </h3>
                <Show when={loading()}>
                  <div class="empty">加载中...</div>
                </Show>
                <Show when={!loading() && registerList().length === 0}>
                  <div class="empty">暂无数据</div>
                </Show>
                <Show when={!loading() && registerList().length > 0}>
                  <div class="workspace-list">
                    <For each={registerList()}>
                      {(item) => (
                        <div
                          class={getCardClass(item)}
                          onClick={() => handleCardClick(item)}
                        >
                          <div class="title">{item.enterprise_name}</div>
                          <div class="meta">
                            <span>{item.application_no}</span>
                            <span style={`color: ${statusColors[item.status] || '#333'}`}>
                              {statusLabels[item.status]}
                            </span>
                          </div>
                          <div class="meta" style="margin-top: 4px;">
                            <span class={getWarningTagClass(item.warning_status)}>
                              {warningLabels[item.warning_status]}
                            </span>
                            <span>{getDaysRemaining(item.deadline)}</span>
                          </div>
                          <div class="meta" style="margin-top: 4px;">
                            <span style="color: #888;">责任人：{item.commissioner_name || "-"}</span>
                            <span style="color: #888;">{formatDateShort(item.deadline)}</span>
                          </div>
                        </div>
                      )}
                    </For>
                  </div>
                </Show>
              </div>
            </div>
          </div>
        </main>
      </div>
    </Show>
  );
}
