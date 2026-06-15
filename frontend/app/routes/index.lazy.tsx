import { createLazyFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { listTasks, getStats } from "~/lib/api";
import type { TaskListItem, QueueStats, TaskStatus, ExpiryGroup } from "~/lib/types";
import {
  STATUS_LABELS, STATUS_COLORS, EXPIRY_LABELS, EXPIRY_COLORS, ANOMALY_LABELS, ANOMALY_COLORS,
  ROLE_LABELS,
} from "~/lib/types";
import { useAuth } from "~/lib/auth-context";
import BatchDialog from "~/components/BatchDialog";

export const Route = createLazyFileRoute("/")({
  component: Index,
});

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("zh-CN");
}

function formatAmount(n: number) {
  return n.toLocaleString("zh-CN");
}

function Index() {
  const [tasks, setTasks] = useState<TaskListItem[]>([]);
  const [stats, setStats] = useState<QueueStats | null>(null);
  const [status, setStatus] = useState<string>("");
  const [expiry, setExpiry] = useState<string>("");
  const [keyword, setKeyword] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchAction, setBatchAction] = useState<string>("");

  const navigate = useNavigate();
  const { currentUser, allowedActions } = useAuth();

  const loadData = async () => {
    setLoading(true);
    try {
      const [t, s] = await Promise.all([
        listTasks({ status: status || undefined, expiry_group: expiry || undefined, keyword: keyword || undefined }),
        getStats(),
      ]);
      if (t.success && t.data) setTasks(t.data);
      if (s.success && s.data) setStats(s.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [status, expiry, keyword, currentUser?.username]);

  const grouped = useMemo(() => {
    const g: Record<ExpiryGroup, TaskListItem[]> = {
      normal: [], imminent: [], overdue: [],
    };
    tasks.forEach((t) => g[t.expiry_group].push(t));
    return g;
  }, [tasks]);

  const toggle = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const toggleAll = () => {
    if (selected.size === tasks.length) setSelected(new Set());
    else setSelected(new Set(tasks.map((t) => t.task.id)));
  };

  const selectedItems = tasks.filter((t) => selected.has(t.task.id));
  const commonActions = useMemo(() => {
    if (!selectedItems.length) return [] as string[];
    const first = allowedActions(selectedItems[0].task.status);
    return first.filter((a) =>
      selectedItems.every((it) => allowedActions(it.task.status).includes(a))
    );
  }, [selectedItems, allowedActions]);

  return (
    <>
      <div className="page-title">
        <div>
          <div className="breadcrumbs">首页 / 续费任务列表</div>
          <h2>月底集中续费处理工作台</h2>
        </div>
      </div>

      {stats && (
        <div className="stats-grid">
          <div className="stat-card"><div className="label">全部任务</div><div className="value">{stats.total}</div></div>
          <div className="stat-card"><div className="label">待核验</div><div className="value" style={{ color: STATUS_COLORS.pending_verification }}>{stats.pending_verification}</div></div>
          <div className="stat-card"><div className="label">核验失败</div><div className="value" style={{ color: STATUS_COLORS.verification_failed }}>{stats.verification_failed}</div></div>
          <div className="stat-card"><div className="label">核验完成</div><div className="value" style={{ color: STATUS_COLORS.verified }}>{stats.verified}</div></div>
          <div className="stat-card"><div className="label">待复核</div><div className="value" style={{ color: STATUS_COLORS.pending_review }}>{stats.pending_review}</div></div>
          <div className="stat-card done"><div className="label">已归档</div><div className="value">{stats.archived}</div></div>
          <div className="stat-card"><div className="label">正常到期</div><div className="value" style={{ color: EXPIRY_COLORS.normal }}>{stats.normal}</div></div>
          <div className="stat-card imminent"><div className="label">临期(≤15天)</div><div className="value">{stats.imminent}</div></div>
          <div className="stat-card overdue"><div className="label">已逾期</div><div className="value">{stats.overdue}</div></div>
        </div>
      )}

      <div className="filter-bar">
        <div className="group">
          <label>状态：</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">全部状态</option>
            {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
        <div className="group">
          <label>到期：</label>
          <select value={expiry} onChange={(e) => setExpiry(e.target.value)}>
            <option value="">全部</option>
            {(Object.keys(EXPIRY_LABELS) as ExpiryGroup[]).map((e) => (
              <option key={e} value={e}>{EXPIRY_LABELS[e]}</option>
            ))}
          </select>
        </div>
        <div className="group">
          <label>搜索：</label>
          <input
            type="text"
            placeholder="客户名/任务号/合同号"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        <div className="btn-group" style={{ marginLeft: "auto" }}>
          <button className="btn btn-secondary" onClick={loadData} disabled={loading}>
            🔄 刷新
          </button>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="batch-bar">
          <div>
            已选择 <b style={{ color: "#ea580c" }}>{selected.size}</b> 个任务。
            {commonActions.length === 0 && selectedItems.length > 0 && (
              <span style={{ marginLeft: 10, color: "#92400e" }}>
                所选任务状态不一致，无可执行的共同操作
              </span>
            )}
          </div>
          <div className="btn-group">
            {commonActions.map((a) => {
              const isDanger = a.includes("失败") || a.includes("退回");
              const isSuccess = a.includes("通过") || a.includes("归档");
              const cls = isDanger ? "btn-danger" : isSuccess ? "btn-success" : "btn-warning";
              return (
                <button key={a} className={`btn ${cls}`} onClick={() => { setBatchAction(a); setBatchOpen(true); }}>
                  批量{a}
                </button>
              );
            })}
            <button className="btn btn-secondary" onClick={() => setSelected(new Set())}>
              取消选择
            </button>
          </div>
        </div>
      )}

      <div className="table-wrap">
        <table className="tasks">
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={tasks.length > 0 && selected.size === tasks.length}
                  onChange={toggleAll}
                  onClick={(e) => e.stopPropagation()}
                />
              </th>
              <th>任务编号</th>
              <th>客户名称</th>
              <th>合同号</th>
              <th>续费金额</th>
              <th>到期日</th>
              <th>到期分组</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>材料</th>
              <th>异常</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={12} style={{ textAlign: "center", padding: 30, color: "#94a3b8" }}>加载中...</td></tr>
            )}
            {!loading && tasks.length === 0 && (
              <tr><td colSpan={12} style={{ textAlign: "center", padding: 30, color: "#94a3b8" }}>暂无数据（请切换角色查看对应队列）</td></tr>
            )}
            {(["overdue", "imminent", "normal"] as ExpiryGroup[]).flatMap((grp) =>
              grouped[grp].length === 0 ? [] : [
                <tr key={`group-${grp}`} style={{ background: "#f1f5f9" }}>
                  <td colSpan={12} style={{ padding: "8px 12px", fontWeight: 600, color: EXPIRY_COLORS[grp], cursor: "default" }}>
                    ▸ {EXPIRY_LABELS[grp]} · {grouped[grp].length} 条
                  </td>
                </tr>,
                ...grouped[grp].map((item) => {
                  const t = item.task;
                  const isSel = selected.has(t.id);
                  return (
                    <tr
                      key={t.id}
                      className={isSel ? "selected" : ""}
                      onClick={() => navigate({ to: "/tasks/$id", params: { id: t.id } })}
                    >
                      <td onClick={(e) => toggle(t.id, e)}>
                        <input
                          type="checkbox"
                          className="checkbox"
                          checked={isSel}
                          onChange={() => {}}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </td>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{t.task_no}</td>
                      <td style={{ fontWeight: 500 }}>{t.customer_name}</td>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{t.contract_no}</td>
                      <td className="amount money">{formatAmount(t.renewal_amount)}</td>
                      <td>{formatDate(t.expiry_date)}</td>
                      <td>
                        <span className="tag tag-expiry" style={{ background: EXPIRY_COLORS[item.expiry_group] }}>
                          {EXPIRY_LABELS[item.expiry_group]}
                        </span>
                      </td>
                      <td>
                        <span className="tag tag-status" style={{ background: STATUS_COLORS[t.status] }}>
                          {STATUS_LABELS[t.status]}
                        </span>
                      </td>
                      <td>
                        {t.current_handler ? (
                          <div>
                            <div>{t.current_handler}</div>
                            <div style={{ fontSize: 11, color: "#94a3b8" }}>
                              {t.current_handler_role && ROLE_LABELS[t.current_handler_role as keyof typeof ROLE_LABELS] || ""}
                            </div>
                          </div>
                        ) : <span style={{ color: "#94a3b8" }}>-</span>}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          <span className={`tag tag-mat ${item.has_risk ? "ok" : "miss"}`}>风险{item.has_risk ? "✓" : "✗"}</span>
                          <span className={`tag tag-mat ${item.has_follow_up ? "ok" : "miss"}`}>跟进{item.has_follow_up ? "✓" : "✗"}</span>
                          <span className={`tag tag-mat ${item.has_business_confirmation ? "ok" : "miss"}`}>商务{item.has_business_confirmation ? "✓" : "✗"}</span>
                        </div>
                      </td>
                      <td>
                        {item.anomaly_count > 0 ? (
                          <span className="tag-count">{item.anomaly_count}</span>
                        ) : <span style={{ color: "#cbd5e1" }}>0</span>}
                      </td>
                      <td>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate({ to: "/tasks/$id", params: { id: t.id } });
                          }}
                        >
                          查看详情
                        </button>
                      </td>
                    </tr>
                  );
                })
              ]
            )}
          </tbody>
        </table>
      </div>

      {batchOpen && (
        <BatchDialog
          items={selectedItems}
          actions={commonActions}
          initialAction={batchAction}
          onClose={() => { setBatchOpen(false); loadData(); setSelected(new Set()); }}
        />
      )}
    </>
  );
}
