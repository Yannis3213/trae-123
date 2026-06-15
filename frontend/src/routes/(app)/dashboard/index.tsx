import { component$, useSignal, useTask$, $ } from "@builder.io/qwik";
import { type DocumentHead, useNavigate } from "@builder.io/qwik-city";
import { getStatistics, getOrders, type Statistics, type InspectionOrder } from "~/lib/api";
import { getStatusLabel, getStatusClass, formatDateShort, getStoredUser } from "~/lib/auth";

export default component$(() => {
  const nav = useNavigate();
  const stats = useSignal<Statistics | null>(null);
  const recentOrders = useSignal<InspectionOrder[]>([]);
  const user = useSignal(getStoredUser());
  const loading = useSignal(true);
  const activeTab = useSignal("all");

  useTask$(async () => {
    try {
      const [statsData, ordersData] = await Promise.all([
        getStatistics(),
        getOrders({ limit: 5 }),
      ]);
      stats.value = statsData;
      recentOrders.value = ordersData.items;
    } finally {
      loading.value = false;
    }
  });

  const refreshData = $(async () => {
    loading.value = true;
    try {
      const [statsData, ordersData] = await Promise.all([
        getStatistics(),
        getOrders({ limit: 5 }),
      ]);
      stats.value = statsData;
      recentOrders.value = ordersData.items;
    } finally {
      loading.value = false;
    }
  });

  if (loading.value) {
    return <div class="container"><p>加载中...</p></div>;
  }

  const statCards = [
    {
      label: "待补正",
      value: stats.value?.pending_correction || 0,
      class: "pending",
      status: "待补正",
    },
    {
      label: "复核中",
      value: stats.value?.under_review || 0,
      class: "review",
      status: "复核中",
    },
    {
      label: "已办结",
      value: stats.value?.completed || 0,
      class: "completed",
      status: "comp",
    },
    {
      label: "逾期",
      value: stats.value?.overdue || 0,
      class: "overdue",
      status: "逾期",
    },
  ];

  return (
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
      <h2 style="font-size: 18px; font-weight: 600;">
        欢迎回来，{user.value?.name}！
      </h2>
      <button class="btn btn-secondary" onClick$={refreshData}>
        🔄 刷新数据
      </button>
      </div>

      <div class="stats-grid">
        {statCards.map((card) => (
          <div
            key={card.label}
            class={`stat-card ${card.class}`}
            onClick$={() => {
              nav(`/orders?status=${encodeURIComponent(card.status === "逾期" ? "" : card.status)}`);
            }}
            style={{ cursor: "pointer" }}
          >
            <h3>{card.label}</h3>
            <div class="value">{card.value}</div>
            <div style="font-size: 12px; color: #64748b; margin-top: 4px;">
              点击查看详情
            </div>
          </div>
        ))}
      </div>

      <div class="card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
          <h3 style="font-size: 16px; font-weight: 600;">最近巡检单</h3>
          <button
            class="btn btn-primary"
            style="padding: 6px 12px; font-size: 13px;"
            onClick$={() => nav("/orders")}
          >
            查看全部 →
          </button>
        </div>

        <div class="tabs">
          {[
            { key: "all", label: "全部" },
            { key: "待补正", label: "待补正" },
            { key: "复核中", label: "复核中" },
          ].map((tab) => (
            <button
              key={tab.key}
              class={`tab ${activeTab.value === tab.key ? "active" : ""}`}
              onClick$={async () => {
                activeTab.value = tab.key;
                const status = tab.key === "all" ? undefined : tab.key;
                const data = await getOrders({ status, limit: 5 });
                recentOrders.value = data.items;
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {recentOrders.value.length === 0 ? (
          <div class="empty-state">暂无数据</div>
        ) : (
          <table class="table">
            <thead>
              <tr>
                <th>巡检单号</th>
                <th>器械名称</th>
                <th>位置</th>
                <th>巡检日期</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.value.map((order) => (
                <tr key={order.id}>
                  <td style="font-family: monospace; font-size: 13px;">
                    {order.order_no}
                  </td>
                  <td>{order.equipment_name}</td>
                  <td>{order.location}</td>
                  <td>{formatDateShort(order.inspection_date)}</td>
                  <td>
                    <span
                      class={getStatusClass(order.status, order.is_overdue)}
                    >
                      {order.is_overdue ? "逾期" : getStatusLabel(order.status)}
                    </span>
                  </td>
                  <td>
                    <button
                      class="btn btn-primary"
                      style="padding: 4px 12px; font-size: 12px;"
                      onClick$={() => nav(`/orders/${order.id}`)}
                    >
                      办理
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div class="card">
        <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 16px;">
          流程说明
        </h3>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr); gap: 16px;">
          <div style="padding: 16px; background: #fef3c7; border-radius: 8px;">
            <div style="font-weight: 600; margin-bottom: 8px;">
              📝 待补正
            </div>
            <div style="font-size: 13px; color: #92400e;">
              会籍顾问创建或私教主管补充证据后提交复核
            </div>
          </div>
          <div style="padding: 16px; background: #dbeafe; border-radius: 8px;">
            <div style="font-weight: 600; margin-bottom: 8px;">
              🔍 复核中
            </div>
            <div style="font-size: 13px; color: #1e40af;">
              私教主管或门店经理审核，可退回补正或办结
            </div>
          </div>
          <div style="padding: 16px; background: #d1fae5; border-radius: 8px;">
            <div style="font-weight: 600; margin-bottom: 8px;">
              ✅ 办结
            </div>
            <div style="font-size: 13px; color: #065f46;">
              门店经理确认无误，流程结束
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: "工作台 - 社区健身房器械巡检系统",
};
