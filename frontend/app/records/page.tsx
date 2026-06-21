"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { HarvestRecord, RoleType } from "@/lib/types";
import {
  formatDate,
  todayString,
  addDays,
  deadlineClass,
  STATUS_CLASSES,
  groupDeadlines,
  GROUP_LABELS,
  DeadlineGroup,
  canBulkProcess,
} from "@/lib/utils";
import StatisticsPanel from "@/components/StatisticsPanel";

const FILTER_KEY = "harvest_list_filter";

export default function RecordsListPage() {
  const { user, users, effectiveRole } = useAuth();
  const [records, setRecords] = useState<HarvestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [statKey, setStatKey] = useState(0);
  const [bulkResult, setBulkResult] = useState<any[] | null>(null);
  const [bulkResultAction, setBulkResultAction] = useState<string>("");
  const [bulkResolution, setBulkResolution] = useState<string>("");
  const [bulkEvidence, setBulkEvidence] = useState<string>("");

  const initialFilter = useMemo(() => {
    if (typeof window === "undefined") return {};
    const raw = localStorage.getItem(FILTER_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as Record<string, any>;
      } catch {}
    }
    return { role: "" };
  }, []);

  const [filter, setFilter] = useState<{
    responsible?: string;
    priority?: string;
    deadline_from?: string;
    deadline_to?: string;
    status?: string;
    keyword?: string;
    role?: string;
  }>(initialFilter);

  useEffect(() => {
    localStorage.setItem(FILTER_KEY, JSON.stringify(filter));
  }, [filter]);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const data = await api.listRecords({
        ...filter,
        responsible: filter.responsible
          ? parseInt(filter.responsible, 10) || undefined
          : undefined,
      });
      setRecords(data);
    } catch (e: any) {
      setErr(e.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
    const t = setInterval(loadRecords, 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast(msg);
    setToastType(type);
    setTimeout(() => setToast(null), 2400);
  };

  const handleSearch = () => loadRecords();

  const handleReset = () => {
    setFilter({});
    localStorage.removeItem(FILTER_KEY);
    setTimeout(loadRecords, 0);
  };

  const toggleSelect = (id: number) => {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const toggleSelectAll = () => {
    if (!primaryAction) return;
    const selectable = records.filter((r) => canBulkProcess(r, effectiveRole, primaryAction.action).can);
    const allSelected = selectable.every((r) => selected.has(r.id));
    if (allSelected) {
      setSelected((s) => {
        const n = new Set(s);
        selectable.forEach((r) => n.delete(r.id));
        return n;
      });
    } else {
      setSelected((s) => {
        const n = new Set(s);
        selectable.forEach((r) => n.add(r.id));
        return n;
      });
    }
  };

  const bulkAction = async (action: string, label: string) => {
    if (selected.size === 0) {
      showToast("请先选择采收记录", "error");
      return;
    }
    if (!user) return;

    if (selectedMixType) {
      showToast("普通单据和异常回传单请分开批量办理", "error");
      return;
    }

    let evidence_urls: string[] | undefined;
    if (bulkEvidence.trim()) {
      evidence_urls = bulkEvidence
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }

    if (selectedAllException) {
      if (!bulkResolution.trim() && !evidence_urls?.length) {
        showToast("异常回传单批量补正重提必须填写补正说明或提供证据链接", "error");
        return;
      }
    }

    try {
      const result = await api.bulkProcess({
        ids: Array.from(selected),
        action,
        role: effectiveRole,
        operator_id: user.id,
        evidence_urls,
        resolution: bulkResolution.trim() || undefined,
      });
      const success = result.filter((r: any) => r.success).length;
      const failed = result.length - success;
      setBulkResult(result);
      setBulkResultAction(label);
      setSelected(new Set());
      setBulkResolution("");
      setBulkEvidence("");
      loadRecords();
      setStatKey((k) => k + 1);
      if (failed === 0) {
        showToast(`批量处理完成，全部 ${success} 单成功`, "success");
      } else {
        showToast(`批量处理完成：成功 ${success} 单，跳过 ${failed} 单`, "error");
      }
    } catch (e: any) {
      showToast(e.message || "批量操作失败", "error");
    }
  };

  const groups = useMemo(() => groupDeadlines(records), [records]);

  const responsibleUsers = users.filter(
    (u) => u.role !== "合作社主任" || true
  );

  const bulkButtons: { role: RoleType; action: string; label: string; cls: string }[] = [
    { role: "田间管理员", action: "submit", label: "批量提交至农技员", cls: "primary" },
    { role: "农技员", action: "handle", label: "批量处理并提交主任", cls: "primary" },
    { role: "合作社主任", action: "confirm", label: "批量确认签收完成", cls: "primary" },
  ];

  const allowedBulk = bulkButtons.filter((b) => b.role === effectiveRole);
  const primaryAction = allowedBulk[0];

  const selectedStats = useMemo(() => {
    let ok = 0;
    let fail = 0;
    let okNormal = 0;
    let okException = 0;
    const reasons: Record<string, number> = {};
    for (const r of records) {
      if (!selected.has(r.id)) continue;
      if (!primaryAction) {
        fail++;
        continue;
      }
      const { can, reason, type } = canBulkProcess(r, effectiveRole, primaryAction.action);
      if (can) {
        ok++;
        if (type === "exception") okException++;
        else okNormal++;
      } else {
        fail++;
        reasons[reason] = (reasons[reason] || 0) + 1;
      }
    }
    return { ok, fail, okNormal, okException, reasons };
  }, [records, selected, effectiveRole, primaryAction]);

  const selectedMixType = selectedStats.okNormal > 0 && selectedStats.okException > 0;
  const selectedAllException = selectedStats.okException > 0 && selectedStats.okNormal === 0;

  const getRowClass = (r: HarvestRecord): string => {
    if (!primaryAction) return "";
    const { can, type } = canBulkProcess(r, effectiveRole, primaryAction.action);
    if (!can) return "row-disabled";
    if (type === "exception") return "row-exception";
    return "";
  };

  return (
    <div>
      <StatisticsPanel key={statKey} />

      <div className="card">
        <h3>🔍 采收记录筛选</h3>
        <div className="filter-bar">
          <label>
            责任人
            <select
              value={filter.responsible || ""}
              onChange={(e) => setFilter({ ...filter, responsible: e.target.value })}
            >
              <option value="">全部</option>
              {responsibleUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}（{u.role}）
                </option>
              ))}
            </select>
          </label>
          <label>
            优先级
            <select
              value={filter.priority || ""}
              onChange={(e) => setFilter({ ...filter, priority: e.target.value })}
            >
              <option value="">全部</option>
              <option value="高">高</option>
              <option value="中">中</option>
              <option value="低">低</option>
            </select>
          </label>
          <label>
            截止起
            <input
              type="date"
              value={filter.deadline_from || ""}
              onChange={(e) => setFilter({ ...filter, deadline_from: e.target.value })}
            />
          </label>
          <label>
            截止止
            <input
              type="date"
              value={filter.deadline_to || ""}
              onChange={(e) => setFilter({ ...filter, deadline_to: e.target.value })}
            />
          </label>
          <label>
            状态
            <select
              value={filter.status || ""}
              onChange={(e) => setFilter({ ...filter, status: e.target.value })}
            >
              <option value="">全部</option>
              <option value="待签收">待签收</option>
              <option value="异常回传">异常回传</option>
              <option value="签收完成">签收完成</option>
            </select>
          </label>
          <label>
            办理角色
            <select
              value={filter.role || ""}
              onChange={(e) => setFilter({ ...filter, role: e.target.value })}
            >
              <option value="">全部</option>
              <option value="田间管理员">田间管理员</option>
              <option value="农技员">农技员</option>
              <option value="合作社主任">合作社主任</option>
            </select>
          </label>
          <label style={{ flex: "1 1 200px" }}>
            关键字（标题/编号/作物/田块）
            <input
              type="text"
              placeholder="例如：小麦 / HS202506..."
              value={filter.keyword || ""}
              onChange={(e) => setFilter({ ...filter, keyword: e.target.value })}
            />
          </label>
          <button className="ghost" onClick={handleReset}>
            重置
          </button>
          <button onClick={handleSearch}>🔎 搜索</button>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="bulk-bar">
          <div className="bulk-bar-info">
            <span>已选 <strong>{selected.size}</strong> 条单据</span>
            {primaryAction && (
              <div className="bulk-stats">
                <span className="bulk-ok">✅ 可办 {selectedStats.ok} 单</span>
                {selectedStats.okNormal > 0 && (
                  <span className="bulk-ok-sub">（普通 {selectedStats.okNormal}）</span>
                )}
                {selectedStats.okException > 0 && (
                  <span className="bulk-exception">（异常回传 {selectedStats.okException}）</span>
                )}
                <span className="bulk-fail">⛔ 不可办 {selectedStats.fail} 单</span>
              </div>
            )}
            {selectedMixType && (
              <div className="bulk-warning">
                ⚠ 普通单据和异常回传单请分开批量办理（异常单需填写补正说明/证据）
              </div>
            )}
            {selectedAllException && (
              <div className="bulk-exception-inputs">
                <label>
                  <span style={{ color: "var(--danger)" }}>*</span> 补正说明：
                  <textarea
                    value={bulkResolution}
                    onChange={(e) => setBulkResolution(e.target.value)}
                    placeholder="请描述针对异常的补正处理结果"
                    rows={2}
                  />
                </label>
                <label>
                  证据链接（多链接用逗号分隔）：
                  <input
                    type="text"
                    value={bulkEvidence}
                    onChange={(e) => setBulkEvidence(e.target.value)}
                    placeholder="https://example.com/photo1.jpg, https://..."
                  />
                </label>
              </div>
            )}
          </div>
          <div className="bulk-bar-actions">
            {allowedBulk.length === 0 ? (
              <span style={{ color: "var(--gray-500)", fontWeight: 400, fontSize: 12 }}>
                当前身份不支持批量操作
              </span>
            ) : (
              allowedBulk.map((b) => (
                <button
                  key={b.action}
                  className={`btn ${b.cls}`}
                  disabled={selectedStats.ok === 0 || selectedMixType}
                  onClick={() => bulkAction(b.action, b.label)}
                >
                  {selectedAllException ? "批量补正并重新提交" : b.label}
                </button>
              ))
            )}
            <button className="btn default" onClick={() => {
              setSelected(new Set());
              setBulkResolution("");
              setBulkEvidence("");
            }}>
              取消选择
            </button>
          </div>
        </div>
      )}

      {err && <div style={{ color: "var(--danger)", padding: 10 }}>❌ {err}</div>}
      {loading && <div style={{ padding: 20, color: "var(--gray-500)" }}>加载中…</div>}

      {!loading && !err && (
        <>
          {(Object.keys(groups) as DeadlineGroup[]).map((gk) => {
            const list = groups[gk];
            if (list.length === 0 && gk !== "normal") {
              if (gk === "overdue" && groups.upcoming.length === 0 && groups.done.length === 0) {
              } else {
                return (
                  <div key={gk} style={{ display: "none" }} />
                );
              }
            }
            return (
              <div key={gk}>
                <div className="group-title">
                  <span>
                    <span className={`dot ${gk}`} />
                    {GROUP_LABELS[gk]}
                    <span style={{ marginLeft: 6, color: "var(--gray-400)" }}>
                      共 {list.length} 单
                    </span>
                  </span>
                </div>
                {list.length === 0 ? (
                  <div className="record-table">
                    <div className="empty">暂无该分组的采收记录</div>
                  </div>
                ) : (
                  <div className="record-table">
                    <table>
                      <thead>
                        <tr>
                          <th style={{ width: 36 }}>
                            <input
                              type="checkbox"
                              className="checkbox"
                              checked={primaryAction ? list.filter((r) => canBulkProcess(r, effectiveRole, primaryAction.action).can).every((r) => selected.has(r.id)) : false}
                              onChange={() => {
                                if (!primaryAction) return;
                                const selectable = list.filter((r) => canBulkProcess(r, effectiveRole, primaryAction.action).can);
                                const allSelected = selectable.every((r) => selected.has(r.id));
                                setSelected((s) => {
                                  const n = new Set(s);
                                  if (allSelected) {
                                    selectable.forEach((r) => n.delete(r.id));
                                  } else {
                                    selectable.forEach((r) => n.add(r.id));
                                  }
                                  return n;
                                });
                              }}
                            />
                          </th>
                          <th>单据编号</th>
                          <th>标题</th>
                          <th>作物</th>
                          <th>田块</th>
                          <th>责任人</th>
                          <th>当前办理</th>
                          <th>优先级</th>
                          <th>截止时间</th>
                          <th>状态</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((r) => {
                          const rowCls = getRowClass(r);
                          const canSelect = !primaryAction || canBulkProcess(r, effectiveRole, primaryAction.action).can;
                          return (
                            <tr key={r.id} className={rowCls}>
                              <td>
                                <input
                                  type="checkbox"
                                  className="checkbox"
                                  checked={selected.has(r.id)}
                                  disabled={!canSelect}
                                  onChange={() => toggleSelect(r.id)}
                                />
                              </td>
                            <td>
                              <Link
                                href={`/records/${r.id}`}
                                style={{ color: "var(--primary)", fontWeight: 600 }}
                              >
                                {r.record_no}
                              </Link>
                            </td>
                            <td>{r.title}</td>
                            <td>{r.crop_type}</td>
                            <td>{r.field_name}</td>
                            <td>
                              {r.field_manager_user
                                ? r.field_manager_user.full_name
                                : "-"}
                            </td>
                            <td style={{ color: "var(--primary-dark)", fontWeight: 500 }}>
                              {r.current_role}
                            </td>
                            <td>
                              <span className={`priority-tag ${r.priority}`}>{r.priority}</span>
                            </td>
                            <td className={deadlineClass(r.deadline, r.status)}>
                              {formatDate(r.deadline)}
                            </td>
                            <td>
                              <span className={`badge ${STATUS_CLASSES[r.status] || ""}`}>
                                {r.status}
                              </span>
                              {r.status === "异常回传" && (
                                <span
                                  className="badge mini"
                                  style={{
                                    marginLeft: 6,
                                    background: "#fff5f5",
                                    color: "#c53030",
                                    border: "1px solid #fed7d7",
                                  }}
                                >
                                  需补正
                                </span>
                              )}
                            </td>
                            <td>
                              <Link href={`/records/${r.id}`} className="btn link">
                                查看 / 办理
                              </Link>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {bulkResult && (
        <div className="modal-mask" onClick={() => setBulkResult(null)}>
          <div className="modal bulk-result-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>📋 批量「{bulkResultAction}」结果</h3>
              <button className="btn default" onClick={() => setBulkResult(null)}>
                关闭
              </button>
            </div>
            <div className="modal-summary">
              <span className="stat-ok">
                ✅ 成功 {bulkResult.filter((r: any) => r.success).length} 单
              </span>
              <span className="stat-fail">
                ⛔ 跳过 {bulkResult.filter((r: any) => !r.success).length} 单
              </span>
            </div>
            <div className="modal-body bulk-result-list">
              {bulkResult.map((r: any) => (
                <div key={r.id} className={`bulk-result-item ${r.success ? "ok" : "fail"}`}>
                  <div className="result-title">
                    <span className="result-status">
                      {r.success ? "✅" : "⛔"}
                    </span>
                    <strong>{r.record_no || `#${r.id}`}</strong>
                    <span className="result-record-title">{r.title || "-"}</span>
                  </div>
                  <div className="result-detail">
                    {r.success ? (
                      <>
                        <div>{r.before_status}（{r.before_role}） → {r.after_status}（{r.after_role}）</div>
                        {r.type === "exception" && (
                          <div className="result-meta">
                            <div className="result-meta-row">
                              <strong>异常解决：</strong>
                              <span className="result-exc-count">{r.exception_resolved_count} 条</span>
                            </div>
                            {r.resolution && (
                              <div className="result-meta-row">
                                <strong>处理说明：</strong>
                                {r.resolution}
                              </div>
                            )}
                            {r.exception_reasons?.length > 0 && (
                              <div className="result-meta-row">
                                <strong>异常原因：</strong>
                                {r.exception_reasons.join("；")}
                              </div>
                            )}
                            {r.evidence_urls?.length > 0 && (
                              <div className="result-meta-row">
                                <strong>补正证据：</strong>
                                <div className="result-evidence">
                                  {r.evidence_urls.map((url: string, i: number) => (
                                    <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                                      证据{i + 1}
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      r.reason
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`toast ${toastType}`}>{toast}</div>}
    </div>
  );
}
