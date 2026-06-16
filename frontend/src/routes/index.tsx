import { createSignal, createEffect, onMount, For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { authStore } from "../store/auth";
import { api } from "../lib/api";
import { statusLabels, subStatusLabels, warningLabels, formatDateShort, getDaysRemaining, statusColors, warningColors, roleLabels } from "../lib/utils";
import StatisticsCards from "../components/StatisticsCards";

interface Application {
  id: string;
  applicationNo: string;
  enterpriseName: string;
  currentNode: string;
  status: string;
  subStatus: string;
  warningStatus: string;
  nodeDeadline: string;
  assignedTo: string | null;
  assignedToName: string | null;
  contactPerson: string;
  contactPhone: string;
  industryCategory: string;
  intendedParkArea: string;
  submittedByName: string;
  submittedAt: string;
  isOverdue: boolean;
  overdueDays: number;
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
      const [applyRes, reviewRes, registerRes] = await Promise.all([
        api.getApplicationsByNode("apply"),
        api.getApplicationsByNode("review"),
        api.getApplicationsByNode("register"),
      ]);
      setApplyList((applyRes as any).data || applyRes);
      setReviewList((reviewRes as any).data || reviewRes);
      setRegisterList((registerRes as any).data || registerRes);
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
    if (item.warningStatus === "overdue") {
      cls += " overdue";
    } else if (item.warningStatus === "nearing") {
      cls += " nearing";
    }
    return cls;
  };

  const getWarningTagClass = (status: string) => {
    if (status === "overdue") return "tag tag-red";
    if (status === "nearing") return "tag tag-orange";
    return "tag tag-green";
  };

  const renderCard = (item: Application) => (
    <div
      class={getCardClass(item)}
      onClick={() => handleCardClick(item)}
    >
      <div class="title">{item.enterpriseName}</div>
      <div class="meta">
        <span>{item.applicationNo}</span>
        <span style={`color: ${statusColors[item.status] || '#333'}`}>
          {statusLabels[item.status]}{subStatusLabels[item.subStatus] ? ` · ${subStatusLabels[item.subStatus]}` : ""}
        </span>
      </div>
      <div class="meta" style="margin-top: 4px;">
        <span class={getWarningTagClass(item.warningStatus)}>
          {warningLabels[item.warningStatus]}
        </span>
        <span>{getDaysRemaining(item.nodeDeadline)}</span>
      </div>
      <div class="meta" style="margin-top: 4px;">
        <span style="color: #888;">责任人：{item.assignedToName || "-"}</span>
        <span style="color: #888;">{formatDateShort(item.nodeDeadline)}</span>
      </div>
    </div>
  );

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
                      {(item) => renderCard(item)}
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
                      {(item) => renderCard(item)}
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
                      {(item) => renderCard(item)}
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
