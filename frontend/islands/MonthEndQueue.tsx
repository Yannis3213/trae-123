import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import type { QueueItem, User } from "../types.ts";
import { STATUS_COLORS, WARNING_COLORS, WARNING_LABELS, ROLE_LABELS } from "../types.ts";
import { getMonthEndQueue } from "../api.ts";

function getCurrentUser(): User | null {
  try {
    const s = localStorage.getItem("current_user");
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

export default function MonthEndQueue() {
  const queue = useSignal<QueueItem[]>([]);
  const loading = useSignal(true);
  const currentUser = useSignal<User | null>(getCurrentUser());

  async function load() {
    loading.value = true;
    try {
      const resp = await getMonthEndQueue();
      if (resp.success && resp.data) queue.value = resp.data;
    } finally {
      loading.value = false;
    }
  }

  useEffect(() => {
    load();
    const handler = () => { currentUser.value = getCurrentUser(); };
    window.addEventListener("user-changed", handler);
    return () => window.removeEventListener("user-changed", handler);
  }, []);

  const items = queue.value;
  const stats = {
    total: items.length,
    pending: items.filter(i => i.status === "待签收").length,
    abnormal: items.filter(i => i.status === "异常回传").length,
    done: items.filter(i => i.status === "签收完成").length,
    critical: items.filter(i => i.warning_level === "critical" || i.warning_level === "high").length,
  };

  const user = currentUser.value;
  const myItems = user
    ? items.filter(i => i.current_handler === user.display_name || i.owner === user.display_name)
    : items;

  return (
    <div>
      <div class="stats-grid">
        <div class="stat-card">
          <div class="label">申请单总数</div>
          <div class="value">{stats.total}</div>
        </div>
        <div class="stat-card warning">
          <div class="label">待签收</div>
          <div class="value">{stats.pending}</div>
        </div>
        <div class="stat-card danger">
          <div class="label">异常回传（需复核）</div>
          <div class="value">{stats.abnormal}</div>
        </div>
        <div class="stat-card success">
          <div class="label">签收完成</div>
          <div class="value">{stats.done}</div>
        </div>
        <div class="stat-card danger">
          <div class="label">高/紧急预警</div>
          <div class="value">{stats.critical}</div>
        </div>
      </div>

      {user && (
        <div class="card" style={{ marginBottom: 22 }}>
          <div class="card-header">
            <h3>我的待办（作为{ROLE_LABELS[user.role]}：{user.display_name}）</h3>
            <span style={{ fontSize: 12, color: "#64748b" }}>共 {myItems.length} 条与我相关</span>
          </div>
          <div class="card-body" style={{ padding: 0 }}>
            {myItems.length === 0 ? (
              <div class="empty-state">暂无与您相关的备件申请单</div>
            ) : (
              <table class="data-table">
                <thead>
                  <tr>
                    <th>预警</th>
                    <th>单号</th>
                    <th>标题</th>
                    <th>客户 / 备件</th>
                    <th>状态</th>
                    <th>责任人</th>
                    <th>截止时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {myItems.slice(0, 6).map(item => (
                    <tr key={item.id}>
                      <td>
                        <span class={`warning-tag ${WARNING_COLORS[item.warning_level] || ""}`}>
                          {WARNING_LABELS[item.warning_level] || item.warning_level}
                        </span>
                      </td>
                      <td style={{ fontFamily: "monospace" }}>{item.order_no}</td>
                      <td>{item.title}</td>
                      <td>
                        <div>{item.customer_name}</div>
                        <div style={{ fontSize: 12, color: "#64748b" }}>{item.parts_name}</div>
                      </td>
                      <td>
                        <span class={`status-tag ${STATUS_COLORS[item.status] || ""}`}>
                          {item.status}
                        </span>
                      </td>
                      <td>{item.current_handler}</td>
                      <td>
                        {item.deadline
                          ? new Date(item.deadline).toLocaleDateString("zh-CN")
                          : "-"}
                        {item.overdue_days > 0 && (
                          <div class="overdue-badge">逾期 {item.overdue_days} 天</div>
                        )}
                      </td>
                      <td>
                        <a class="order-link" href={`/orders/${item.id}`}>查看</a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      <div class="card">
        <div class="card-header">
          <h3>月底集中处理 · 备件申请单全量队列</h3>
          <div style={{ display: "flex", gap: 10 }}>
            <span style={{ fontSize: 12, color: "#64748b" }}>
              按预警等级 + 截止时间 自动排序
            </span>
            <button class="btn btn-sm" onClick={load}>刷新</button>
          </div>
        </div>
        <div class="card-body" style={{ padding: 0 }}>
          {loading.value ? (
            <div class="empty-state">加载中...</div>
          ) : (
            <table class="data-table">
              <thead>
                <tr>
                  <th>预警</th>
                  <th>优先级</th>
                  <th>单号</th>
                  <th>标题</th>
                  <th>客户</th>
                  <th>备件</th>
                  <th>状态</th>
                  <th>责任人</th>
                  <th>创建人</th>
                  <th>截止时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => (
                  <tr key={item.id}>
                    <td>
                      <span class={`warning-tag ${WARNING_COLORS[item.warning_level] || ""}`}>
                        {WARNING_LABELS[item.warning_level] || item.warning_level}
                      </span>
                    </td>
                    <td>
                      <span class={`priority-tag ${item.priority === "urgent" ? "urgent" : ""}`}>
                        {item.priority === "urgent" ? "紧急" : item.priority === "low" ? "低" : "普通"}
                      </span>
                    </td>
                    <td style={{ fontFamily: "monospace" }}>{item.order_no}</td>
                    <td>{item.title}</td>
                    <td>{item.customer_name || "-"}</td>
                    <td>{item.parts_name || "-"}</td>
                    <td>
                      <span class={`status-tag ${STATUS_COLORS[item.status] || ""}`}>
                        {item.status}
                      </span>
                    </td>
                    <td>{item.current_handler}</td>
                    <td>{item.owner}</td>
                    <td>
                      {item.deadline
                        ? new Date(item.deadline).toLocaleDateString("zh-CN")
                        : "-"}
                      {item.overdue_days > 0 && (
                        <div class="overdue-badge">逾期{item.overdue_days}天</div>
                      )}
                    </td>
                    <td>
                      <a class="order-link" href={`/orders/${item.id}`}>详情</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
