import { component$, useSignal, useVisibleTask$, $ } from "@builder.io/qwik";
import type { DocumentHead } from "@builder.io/qwik-city";
import { Link } from "@builder.io/qwik-city";
import { getRecords, getCurrentUser, seedDatabase, setRole, initRole } from "../services/api";
import type { FeedingRecord, UserInfo } from "../types";

const ROLES = [
  { role: "pond_manager", label: "塘口管理员", username: "zhangwei", icon: "🎣" },
  { role: "water_engineer", label: "水质工程师", username: "lishui", icon: "🔬" },
  { role: "base_director", label: "基地负责人", username: "wangchang", icon: "🏛️" },
];

export default component$(() => {
  const records = useSignal<FeedingRecord[]>([]);
  const currentUser = useSignal<UserInfo>({ id: 0, username: "", role: "", role_display: "" });
  const loading = useSignal(true);
  const error = useSignal("");
  const filterStatus = useSignal("");
  const filterCategory = useSignal("");
  const total = useSignal(0);
  const urgentCount = useSignal(0);
  const overdueCount = useSignal(0);
  const seedMsg = useSignal("");
  const seedStatus = useSignal<"success" | "skipped" | "error" | "">("");
  const selectedRole = useSignal("pond_manager");

  const loadRecords = $(async () => {
    try {
      loading.value = true;
      error.value = "";
      const data = await getRecords(filterStatus.value || undefined, filterCategory.value || undefined);
      records.value = data.items;
      total.value = data.total;
      urgentCount.value = data.urgent_count;
      overdueCount.value = data.overdue_count;
    } catch (e: any) {
      error.value = e.message || "加载失败";
    } finally {
      loading.value = false;
    }
  });

  const loadUser = $(async () => {
    try {
      const u = await getCurrentUser();
      currentUser.value = u;
      selectedRole.value = u.role;
    } catch {}
  });

  useVisibleTask$(() => {
    initRole();
    loadUser();
    loadRecords();
  });

  const handleRoleSwitch = $(async (role: string) => {
    setRole(role);
    selectedRole.value = role;
    await loadUser();
  });

  const handleFilter = $(() => {
    loadRecords();
  });

  const handleSeed = $(async () => {
    try {
      seedMsg.value = "";
      seedStatus.value = "";
      const data: any = await seedDatabase();
      seedMsg.value = data?.message || "种子数据已初始化";
      seedStatus.value = data?.status === "skipped" ? "skipped" : "success";
      loadRecords();
    } catch (e: any) {
      seedMsg.value = e.message || "初始化失败";
      seedStatus.value = "error";
    }
  });

  const canSubmit = (record: FeedingRecord) => {
    if (record.status === "draft" && currentUser.value.role === "pond_manager") return true;
    if (record.status === "pending_review" && currentUser.value.role === "water_engineer") return true;
    return false;
  };

  const canReturn = (record: FeedingRecord) => {
    return record.status === "pending_review" && currentUser.value.role === "water_engineer";
  };

  const canArchiveConfirm = (record: FeedingRecord) => {
    return record.status === "archived" && currentUser.value.role === "base_director";
  };

  const urgentRecords = records.value.filter((r) => r.is_urgent && !r.is_overdue);
  const overdueRecords = records.value.filter((r) => r.is_overdue);
  const normalRecords = records.value.filter((r) => !r.is_urgent && !r.is_overdue);

  return (
    <div class="page-container">
      <div class="page-header">
        <h1>
          水产养殖基地-月底集中处理投喂记录
          <small>职责协作系统</small>
        </h1>
        <div style="display:flex;gap:10px;align-items:center;">
          <Link href="/new" class="btn btn-primary">+ 新建记录</Link>
          <button class="btn btn-outline btn-sm" onClick$={handleSeed}>初始化数据</button>
          {seedMsg.value && seedStatus.value && (
            <span style={{
              fontSize: "12px",
              color: seedStatus.value === "success" ? "var(--color-success)" :
                     seedStatus.value === "skipped" ? "var(--color-warning)" :
                     "var(--color-danger)",
            }}>
              {seedStatus.value === "success" ? "✅ " : seedStatus.value === "skipped" ? "⏭️ " : "❌ "}
              {seedMsg.value}
            </span>
          )}
        </div>
      </div>

      <div class="card" style="padding:14px 20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
          <div class="user-switcher">
            <span style="font-size:12px;color:var(--color-gray-500);">切换角色:</span>
            {ROLES.map((r) => (
              <button
                key={r.role}
                class={`user-btn ${selectedRole.value === r.role ? "active" : ""}`}
                onClick$={() => handleRoleSwitch(r.role)}
              >
                {r.icon} {r.label}
                <span style="font-size:10px;opacity:0.7;margin-left:4px;">({r.username})</span>
              </button>
            ))}
          </div>
          <div class="filter-bar" style="margin:0;">
            <select
              value={filterStatus.value}
              onChange$={(e: any) => { filterStatus.value = e.target.value; handleFilter(); }}
            >
              <option value="">全部状态</option>
              <option value="draft">草稿</option>
              <option value="pending_review">待复核</option>
              <option value="archived">已归档</option>
            </select>
            <select
              value={filterCategory.value}
              onChange$={(e: any) => { filterCategory.value = e.target.value; handleFilter(); }}
            >
              <option value="">全部类别</option>
              <option value="smooth">顺利</option>
              <option value="shortage">缺料</option>
              <option value="overtime">超时</option>
              <option value="returned">退回补正</option>
              <option value="conflict">状态冲突</option>
            </select>
          </div>
        </div>
        <div style="margin-top:10px;display:flex;align-items:center;gap:8px;">
          <span style="font-size:12px;color:var(--color-gray-500);">当前角色:</span>
          <span class="badge badge-draft" style="font-size:13px;padding:4px 12px;">
            {currentUser.value.role_display || "未登录"}
          </span>
          <span style="font-size:11px;color:var(--color-gray-500);">
            ({currentUser.value.username || "-"})
          </span>
        </div>
      </div>

      <div class="stats-bar">
        <div class="stat-item">
          <div class="stat-value">{total.value}</div>
          <div class="stat-label">总记录</div>
        </div>
        <div class="stat-item">
          <div class="stat-value" style="color:var(--color-warning)">{urgentCount.value}</div>
          <div class="stat-label">临期</div>
        </div>
        <div class="stat-item">
          <div class="stat-value" style="color:var(--color-danger)">{overdueCount.value}</div>
          <div class="stat-label">逾期</div>
        </div>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}

      {loading.value && <div class="empty-state"><div class="empty-icon">⏳</div>加载中...</div>}

      {!loading.value && records.value.length === 0 && (
        <div class="empty-state">
          <div class="empty-icon">📋</div>
          <p>暂无投喂记录</p>
          <p style="font-size:12px;margin-top:8px;">点击「初始化数据」加载演示数据，或「新建记录」创建第一条</p>
        </div>
      )}

      {!loading.value && records.value.length > 0 && (
        <>
          {overdueRecords.length > 0 && (
            <div style="margin-bottom:16px;">
              <div style="font-size:13px;font-weight:600;color:var(--color-danger);margin-bottom:8px;">🚨 逾期记录</div>
              <div class="record-list">
                {overdueRecords.map((r) => (
                  <div key={r.id} class="record-item" style="border-left:3px solid var(--color-danger);">
                    <div class="record-badges">
                      <span class="badge badge-overdue">逾期</span>
                      <span class={`badge badge-${r.status}`}>{r.status_display}</span>
                    </div>
                    <div class="record-info">
                      <h3>{r.pond_name} - {r.feeding_date}</h3>
                      <p>{r.feed_type} · {r.feed_quantity}kg · {r.category_display} · 处理人: {r.current_handler_role_display}</p>
                    </div>
                    <div class="record-actions">
                      <Link href={`/feeding/${r.id}`} class="btn btn-outline btn-sm">详情</Link>
                      {canSubmit(r) && <Link href={`/feeding/${r.id}`} class="btn btn-primary btn-sm">处理</Link>}
                      {canReturn(r) && <Link href={`/feeding/${r.id}`} class="btn btn-danger btn-sm">退回</Link>}
                      {canArchiveConfirm(r) && <Link href={`/feeding/${r.id}`} class="btn btn-primary btn-sm">终审</Link>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {urgentRecords.length > 0 && (
            <div style="margin-bottom:16px;">
              <div style="font-size:13px;font-weight:600;color:var(--color-warning);margin-bottom:8px;">⏰ 临期记录</div>
              <div class="record-list">
                {urgentRecords.map((r) => (
                  <div key={r.id} class="record-item" style="border-left:3px solid var(--color-warning);">
                    <div class="record-badges">
                      <span class="badge badge-urgent">临期</span>
                      <span class={`badge badge-${r.status}`}>{r.status_display}</span>
                    </div>
                    <div class="record-info">
                      <h3>{r.pond_name} - {r.feeding_date}</h3>
                      <p>{r.feed_type} · {r.feed_quantity}kg · {r.category_display} · 处理人: {r.current_handler_role_display}</p>
                    </div>
                    <div class="record-actions">
                      <Link href={`/feeding/${r.id}`} class="btn btn-outline btn-sm">详情</Link>
                      {canSubmit(r) && <Link href={`/feeding/${r.id}`} class="btn btn-primary btn-sm">处理</Link>}
                      {canReturn(r) && <Link href={`/feeding/${r.id}`} class="btn btn-danger btn-sm">退回</Link>}
                      {canArchiveConfirm(r) && <Link href={`/feeding/${r.id}`} class="btn btn-primary btn-sm">终审</Link>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {normalRecords.length > 0 && (
            <div>
              <div style="font-size:13px;font-weight:600;color:var(--color-gray-500);margin-bottom:8px;">📋 常规记录</div>
              <div class="record-list">
                {normalRecords.map((r) => (
                  <div key={r.id} class="record-item">
                    <div class="record-badges">
                      <span class={`badge badge-${r.category}`}>{r.category_display}</span>
                      <span class={`badge badge-${r.status}`}>{r.status_display}</span>
                    </div>
                    <div class="record-info">
                      <h3>{r.pond_name} - {r.feeding_date}</h3>
                      <p>{r.feed_type} · {r.feed_quantity}kg · 处理人: {r.current_handler_role_display}{r.current_handler_name ? ` (${r.current_handler_name})` : ""}</p>
                    </div>
                    <div class="record-actions">
                      <Link href={`/feeding/${r.id}`} class="btn btn-outline btn-sm">详情</Link>
                      {canSubmit(r) && <Link href={`/feeding/${r.id}`} class="btn btn-primary btn-sm">处理</Link>}
                      {canReturn(r) && <Link href={`/feeding/${r.id}`} class="btn btn-danger btn-sm">退回</Link>}
                      {canArchiveConfirm(r) && <Link href={`/feeding/${r.id}`} class="btn btn-primary btn-sm">终审</Link>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: "水产养殖基地-月底集中处理投喂记录",
};
