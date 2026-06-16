import { useEffect, useState, useMemo } from "preact/hooks";
import { signal, useSignal } from "@preact/signals";
import type {
  User,
  GridEvent,
  AuditLog,
  EventStatus,
  Role,
  BatchResult,
} from "../utils/types.ts";
import {
  ROLE_LABEL,
  STATUS_LABEL,
  STATUS_COLOR,
  PRIORITY_LABEL,
  PRIORITY_COLOR,
} from "../utils/types.ts";
import { api, parseJsonField } from "../utils/api.ts";
import dayjs from "dayjs";

// ---------- Toast ----------
interface Toast {
  id: number;
  type: "success" | "error" | "warning" | "info";
  msg: string;
}
const toastCounter = signal(0);

export default function Workbench() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userList, setUserList] = useState<User[]>([]);
  const [eventList, setEventList] = useState<GridEvent[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [statusStats, setStatusStats] = useState<Record<string, number>>({
    total: 0,
    pending_receipt: 0,
    abnormal_return: 0,
    receipt_completed: 0,
  });

  const [activeTab, setActiveTab] = useState<EventStatus>("pending_receipt");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<GridEvent | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [keyword, setKeyword] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [loading, setLoading] = useState(false);

  const [toasts, setToasts] = useState<Toast[]>([]);

  // 批量操作弹窗
  const [batchModal, setBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState<"sign" | "return" | "complete">("sign");
  const [batchResult, setBatchResult] = useState<
    { results: BatchResult[]; summary: string; allSuccess: boolean } | null
  >(null);
  const [batchForm, setBatchForm] = useState({
    result: "",
    returnReason: "",
    auditRemark: "",
  });

  // 单条操作弹窗
  const [processModal, setProcessModal] = useState(false);
  const [processAction, setProcessAction] = useState<
    "sign" | "return" | "complete" | "dispatch"
  >("complete");
  const [processForm, setProcessForm] = useState({
    result: "",
    returnReason: "",
    auditRemark: "",
    targetUserId: "",
    dispatchType: "to_leader",
  });

  const tabs: { key: EventStatus; label: string }[] = [
    { key: "pending_receipt", label: "待签收" },
    { key: "abnormal_return", label: "异常回传" },
    { key: "receipt_completed", label: "签收完成" },
  ];

  // ---------- helpers ----------
  function showToast(
    type: "success" | "error" | "warning" | "info",
    msg: string,
  ) {
    const id = ++toastCounter.value;
    setToasts((prev) => [...prev, { id, type, msg }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }

  function isOverdue(ev: GridEvent): boolean {
    return ev.is_overdue || dayjs(ev.deadline).isBefore(dayjs());
  }
  function formatDate(d: string): string {
    return dayjs(d).format("MM-DD HH:mm");
  }
  function roleUsersByRole(role: Role): User[] {
    return userList.filter((u) => u.role === role);
  }

  // ---------- data loaders ----------
  async function loadUsers() {
    try {
      const r = await api.getUsers();
      setUserList(r.data);
    } catch (e: any) {
      showToast("error", e.message || "加载用户列表失败");
    }
  }

  async function loadEvents() {
    if (!currentUser) return;
    setLoading(true);
    try {
      const r = await api.getEvents({
        role: currentUser.role,
        userId: currentUser.id,
        status: activeTab,
        keyword: keyword || undefined,
        priority: priorityFilter || undefined,
        overdue: overdueOnly ? "1" : undefined,
      });
      setEventList(r.data.list);
      setTotalCount(r.data.total);
      setStatusStats(r.data.stats);
      setSelectedIds((prev) =>
        prev.filter((id) => r.data.list.some((e) => e.id === id)),
      );
      if (selectedEvent) {
        const still = r.data.list.find((e) => e.id === selectedEvent.id);
        if (!still) {
          setSelectedEvent(null);
          setAuditLogs([]);
        }
      }
    } catch (e: any) {
      showToast("error", e.message || "加载事件列表失败");
    } finally {
      setLoading(false);
    }
  }

  async function loadDetail(id: string) {
    try {
      const r = await api.getEventDetail(id);
      setSelectedEvent(r.data.event);
      setAuditLogs(r.data.audits);
    } catch (e: any) {
      showToast("error", e.message || "加载详情失败");
    }
  }

  // ---------- lifecycle ----------
  useEffect(() => {
    (async () => {
      await loadUsers();
    })();
  }, []);

  useEffect(() => {
    if (userList.length > 0 && !currentUser) {
      // 默认登录：街道科员 王强
      const u = userList.find((x) => x.id === "u_jd_001") || userList[0];
      setCurrentUser(u);
      showToast(
        "info",
        `当前身份：${ROLE_LABEL[u.role]} ${u.name}，可在右上角切换`,
      );
    }
  }, [userList]);

  useEffect(() => {
    if (currentUser) loadEvents();
  }, [keyword, priorityFilter, overdueOnly, activeTab, currentUser]);

  // ---------- actions ----------
  function switchRole(userId: string) {
    const u = userList.find((x) => x.id === userId);
    if (u) {
      setCurrentUser(u);
      setSelectedEvent(null);
      setAuditLogs([]);
      setSelectedIds([]);
      setActiveTab("pending_receipt");
      showToast("info", `已切换为【${ROLE_LABEL[u.role]}】${u.name}`);
    }
  }

  async function login(username: string) {
    try {
      const r = await api.login(username);
      setCurrentUser(r.data);
      showToast(
        "success",
        `登录成功，欢迎 ${ROLE_LABEL[r.data.role]} ${r.data.name}`,
      );
    } catch (e: any) {
      showToast("error", e.message || "登录失败");
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }
  function isMyHandler(ev: GridEvent): boolean {
    return currentUser?.id === ev.current_handler_id &&
      currentUser?.role === ev.current_handler_role;
  }

  function toggleSelectAll() {
    if (
      selectedIds.length === eventList.length && eventList.length > 0
    ) {
      setSelectedIds([]);
    } else {
      setSelectedIds(eventList.map((e) => e.id));
    }
  }

  const allSelected = useMemo(
    () => eventList.length > 0 && selectedIds.length === eventList.length,
    [eventList, selectedIds],
  );
  const overdueCountInBatch = useMemo(
    () =>
      selectedIds.filter((id) => {
        const ev = eventList.find((e) => e.id === id);
        return ev && isOverdue(ev);
      }).length,
    [selectedIds, eventList],
  );

  function openBatch(action: "sign" | "return" | "complete") {
    if (selectedIds.length === 0) {
      showToast("warning", "请先在列表中勾选事件单");
      return;
    }
    setBatchAction(action);
    setBatchResult(null);
    setBatchForm({ result: "", returnReason: "", auditRemark: "" });
    setBatchModal(true);
  }

  async function executeBatch() {
    if (batchAction === "return" && !batchForm.returnReason.trim()) {
      showToast("warning", "批量异常回传需填写退回原因");
      return;
    }
    if (batchAction === "complete" && !batchForm.result.trim()) {
      showToast("warning", "批量补正提交需填写处置结果");
      return;
    }
    if (!currentUser) return;
    try {
      const r = await api.batchProcess({
        eventIds: [...selectedIds],
        operatorId: currentUser.id,
        action: batchAction,
        result: batchForm.result || undefined,
        returnReason: batchForm.returnReason || undefined,
        auditRemark: batchForm.auditRemark || undefined,
      });
      setBatchResult(r.data);
      if (r.data.allSuccess) showToast("success", r.data.summary);
      else showToast("warning", r.data.summary + "，请查看下方明细");
      loadEvents();
    } catch (e: any) {
      showToast("error", e.message || "批量操作失败");
    }
  }

  function openProcess(action: "sign" | "return" | "complete" | "dispatch") {
    if (!selectedEvent) return;
    setProcessAction(action);
    const hasResult = !!selectedEvent.result && selectedEvent.result.trim().length > 0;
    setProcessForm({
      result: selectedEvent.result || "",
      returnReason: "",
      auditRemark: "",
      targetUserId: "",
      dispatchType: hasResult ? "to_leader" : "to_community",
    });
    setProcessModal(true);
  }

  async function executeProcess() {
    if (!selectedEvent || !currentUser) return;
    if (processAction === "return" && !processForm.returnReason.trim()) {
      showToast("warning", "请填写退回原因");
      return;
    }
    if (processAction === "complete" && !processForm.result.trim()) {
      showToast("warning", "请填写处置结果");
      return;
    }
    if (processAction === "dispatch" && !processForm.targetUserId) {
      showToast("warning", "请选择目标处理人");
      return;
    }
    try {
      const r = await api.processEvent({
        eventId: selectedEvent.id,
        operatorId: currentUser.id,
        action: processAction,
        result: processForm.result || undefined,
        returnReason: processForm.returnReason || undefined,
        auditRemark: processForm.auditRemark || undefined,
        targetUserId: processForm.targetUserId || undefined,
      });
      showToast("success", r.message);
      setProcessModal(false);
      loadEvents();
      loadDetail(selectedEvent.id);
    } catch (e: any) {
      showToast("error", e.message || "操作失败");
    }
  }

  // ---------- render ----------
  if (!currentUser) {
    return (
      <div class="login-screen">
        <div class="login-card">
          <h2>街道办事处</h2>
          <div class="sub">月底集中处理网格事件单系统 · 登录（Fresh）</div>
          <div class="form-group">
            <label>演示账号登录</label>
            <select
              class="form-input"
              onChange={(e) => login((e.target as HTMLSelectElement).value)}
            >
              <option value="">选择身份登录...</option>
              {userList.map((u) => (
                <option key={u.id} value={u.username}>
                  {ROLE_LABEL[u.role]} · {u.name}（{u.department}）
                </option>
              ))}
            </select>
          </div>
          <div class="demo-tip">
            <h4>📋 演示账号说明（直接点击即可登录）</h4>
            <ul>
              {userList.map((u) => (
                <li key={u.id}>
                  <span class="demo-role">
                    {ROLE_LABEL[u.role]} · {u.name}
                  </span>
                  <span class="demo-user" onClick={() => login(u.username)}>
                    {u.username}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div style="margin-top:16px; text-align:center; font-size:12px; color:#94a3b8;">
            Fresh 前端 · 端口 3009 · 后端 8009
          </div>
        </div>
      </div>
    );
  }

  return (
    <div class="app-container">
      <header class="app-header">
        <h1>
          <span class="header-icon">🏢</span>
          街道办事处 · 月底集中处理网格事件单
          <span
            style="font-size:12px; font-weight:400; opacity:.85; margin-left:10px; padding:2px 8px; background:rgba(255,255,255,.15); border-radius:4px;"
          >
            Fresh
          </span>
        </h1>
        <div class="user-bar">
          <div class="role-switcher">
            <label>切换身份：</label>
            <select
              value={currentUser.id}
              onChange={(e) => switchRole((e.target as HTMLSelectElement).value)}
            >
              {userList.map((u) => (
                <option key={u.id} value={u.id}>
                  {ROLE_LABEL[u.role]} · {u.name}
                </option>
              ))}
            </select>
          </div>
          <div class="user-info">
            <span class="user-avatar">
              {currentUser.name.slice(-1)}
            </span>
            <span>
              <b>{currentUser.name}</b>
              <span style="opacity:.8; margin-left:6px;">
                {ROLE_LABEL[currentUser.role]}
              </span>
            </span>
          </div>
        </div>
      </header>

      <main class="app-main">
        <div class="stats-bar">
          <div class="stat-card">
            <div class="stat-label">队列总数</div>
            <div class="stat-value">{statusStats.total}</div>
            <div class="stat-sub">{currentUser.department} 当前视图</div>
          </div>
          <div
            class="stat-card warning"
            onClick={() => setActiveTab("pending_receipt")}
            style="cursor:pointer;"
          >
            <div class="stat-label">待签收</div>
            <div class="stat-value">{statusStats.pending_receipt || 0}</div>
            <div class="stat-sub">需在月底前完成</div>
          </div>
          <div
            class="stat-card danger"
            onClick={() => setActiveTab("abnormal_return")}
            style="cursor:pointer;"
          >
            <div class="stat-label">异常回传</div>
            <div class="stat-value">{statusStats.abnormal_return || 0}</div>
            <div class="stat-sub">需补正后重新提交</div>
          </div>
          <div
            class="stat-card success"
            onClick={() => setActiveTab("receipt_completed")}
            style="cursor:pointer;"
          >
            <div class="stat-label">签收完成</div>
            <div class="stat-value">{statusStats.receipt_completed || 0}</div>
            <div class="stat-sub">本月已闭环事件</div>
          </div>
        </div>

        <div class="tabs-bar">
          {tabs.map((tab) => (
            <div
              key={tab.key}
              class={`tab-item ${activeTab === tab.key ? "active" : ""}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
              <span class="tab-count">{statusStats[tab.key] || 0}</span>
            </div>
          ))}
        </div>

        <div class="workbench">
          <div class="list-panel">
            <div class="toolbar">
              <div class="search-input">
                <span class="search-icon">🔍</span>
                <input
                  value={keyword}
                  onInput={(e) =>
                    setKeyword((e.target as HTMLInputElement).value)}
                  placeholder="搜索标题/编号/位置/责任人..."
                />
              </div>
              <select
                class="filter-select"
                value={priorityFilter}
                onInput={(e) =>
                  setPriorityFilter((e.target as HTMLSelectElement).value)}
              >
                <option value="">全部优先级</option>
                <option value="high">高优先级</option>
                <option value="medium">中优先级</option>
                <option value="low">低优先级</option>
              </select>
              <label
                class="filter-checkbox"
                style="border-color:#fecaca; color:#991b1b;"
              >
                <input
                  type="checkbox"
                  checked={overdueOnly}
                  onChange={(e) =>
                    setOverdueOnly((e.target as HTMLInputElement).checked)}
                />
                仅显示逾期
              </label>
              <div style="flex:1;"></div>
            </div>

            {selectedIds.length > 0 && (
              <div class="batch-area">
                <span>
                  已勾选 <strong>{selectedIds.length}</strong> 条
                </span>
                {overdueCountInBatch > 0 && (
                  <span style="color:#991b1b;">
                    （含 {overdueCountInBatch} 条逾期单，批量签收将被拦截）
                  </span>
                )}
                <div style="flex:1;"></div>
                {currentUser.role === "leader" && (
                  <button
                    class="btn btn-sm btn-success"
                    onClick={() => openBatch("sign")}
                  >
                    批量复核签收
                  </button>
                )}
                {(currentUser.role === "leader" || currentUser.role === "street_clerk") && (
                  <button class="btn btn-sm btn-danger" onClick={() => openBatch("return")}>
                    批量异常回传
                  </button>
                )}
                {currentUser.role === "community_worker" && (
                  <>
                    <button
                      class="btn btn-sm btn-primary"
                      onClick={() => openBatch("complete")}
                    >
                      批量补正提交
                    </button>
                    <button class="btn btn-sm btn-danger" onClick={() => openBatch("return")}>
                      批量发起退回
                    </button>
                  </>
                )}
                <button class="btn btn-sm btn-default" onClick={() => setSelectedIds([])}>
                  清空
                </button>
              </div>
            )}

            <div class="event-list">
              <div class="list-header">
                <div class="checkbox-col">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                  />
                </div>
                <div>单据编号</div>
                <div>网格事件</div>
                <div>优先级</div>
                <div>责任人</div>
                <div>当前处理人</div>
                <div>截止时间</div>
                <div>状态</div>
              </div>
              {eventList.length > 0
                ? (
                  eventList.map((ev) => (
                    <div
                      key={ev.id}
                      class={`list-row ${selectedIds.includes(ev.id) ? "selected" : ""} ${
                        isOverdue(ev) ? "overdue" : ""
                      }`}
                      onClick={() => loadDetail(ev.id)}
                    >
                      <div class="checkbox-col" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(ev.id)}
                          onChange={() => toggleSelect(ev.id)}
                        />
                      </div>
                      <div class="event-no-cell">{ev.event_no.slice(-8)}</div>
                      <div class="title-cell">
                        <div class="title-main">{ev.title}</div>
                        <div class="title-sub">
                          📍 {ev.location}
                          <span style="margin: 0 6px;">·</span>
                          <span class="tag-wrap" style="display:inline-flex;">
                            {isOverdue(ev) && (
                              <span class="abnormal-tag is-overdue">已逾期</span>
                            )}
                            {parseJsonField<string[]>(ev.abnormal_tags, []).map((t) => (
                              <span key={t} class="abnormal-tag">{t}</span>
                            ))}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span
                          class="priority-badge"
                          style={{ background: PRIORITY_COLOR[ev.priority] }}
                        >
                          {PRIORITY_LABEL[ev.priority]}
                        </span>
                      </div>
                      <div>{ev.responsible_person}</div>
                      <div>{ev.current_handler_name}</div>
                      <div style={{ color: isOverdue(ev) ? "#991b1b" : "" }}>
                        {formatDate(ev.deadline)}
                      </div>
                      <div>
                        <span
                          class="status-badge"
                          style={{ background: STATUS_COLOR[ev.status] }}
                        >
                          {STATUS_LABEL[ev.status]}
                        </span>
                      </div>
                    </div>
                  ))
                )
                : (
                  <div class="empty-state">
                    {loading ? "加载中..." : "暂无数据，试试切换筛选条件或角色"}
                  </div>
                )}
            </div>
          </div>

          <div class="detail-panel">
            {!selectedEvent
              ? (
                <div class="detail-empty">
                  <div style="font-size:48px;">📄</div>
                  <div>请在左侧列表中选择网格事件单</div>
                  <div style="font-size:12px;">主工作区：网格事件 · 处置派单 · 复核关闭</div>
                </div>
              )
              : (
                <>
                  <div class="detail-header">
                    <div class="detail-title">
                      <span
                        style="color:#94a3b8; font-family:Menlo; font-size:12px; margin-right:8px;"
                      >
                        {selectedEvent.event_no}
                      </span>
                      {selectedEvent.title}
                    </div>
                    <span
                      class="status-badge"
                      style={{ background: STATUS_COLOR[selectedEvent.status] }}
                    >
                      {STATUS_LABEL[selectedEvent.status]}
                    </span>
                  </div>
                  <div class="detail-body">
                    <div class="section-block">
                      <div class="section-title">📍 网格事件</div>
                      <div class="info-grid">
                        <div class="info-label">网格编号</div>
                        <div class="info-value">{selectedEvent.grid_code}</div>
                        <div class="info-label">具体位置</div>
                        <div class="info-value">{selectedEvent.location}</div>
                        <div class="info-label">问题描述</div>
                        <div class="info-value">{selectedEvent.description}</div>
                        <div class="info-label">责任人</div>
                        <div class="info-value">{selectedEvent.responsible_person}</div>
                        <div class="info-label">优先级</div>
                        <div class="info-value">
                          <span
                            class="priority-badge"
                            style={{ background: PRIORITY_COLOR[selectedEvent.priority] }}
                          >
                            {PRIORITY_LABEL[selectedEvent.priority]}
                          </span>
                        </div>
                        <div class="info-label">截止时间</div>
                        <div
                          class="info-value"
                          style={{ color: isOverdue(selectedEvent) ? "#991b1b" : "" }}
                        >
                          {dayjs(selectedEvent.deadline).format("YYYY-MM-DD HH:mm")}
                          {isOverdue(selectedEvent) && (
                            <span style="margin-left:6px; font-weight:600;">
                              ⚠ 已逾期
                            </span>
                          )}
                        </div>
                        <div class="info-label">发起人</div>
                        <div class="info-value">{selectedEvent.submitter_name}</div>
                        <div class="info-label">发起时间</div>
                        <div class="info-value">
                          {dayjs(selectedEvent.created_at).format("YYYY-MM-DD HH:mm")}
                        </div>
                        <div class="info-label">当前处理人</div>
                        <div class="info-value">
                          {selectedEvent.current_handler_name}
                          <span style="color:#94a3b8; margin-left:4px;">
                            （{ROLE_LABEL[selectedEvent.current_handler_role]}）
                          </span>
                        </div>
                        <div class="info-label">异常标签</div>
                        <div class="info-value">
                          {parseJsonField<string[]>(selectedEvent.abnormal_tags, []).length ===
                              0
                            ? <span style="color:#94a3b8;">无</span>
                            : parseJsonField<string[]>(selectedEvent.abnormal_tags, []).map(
                              (t) => (
                                <span
                                  key={t}
                                  class="abnormal-tag"
                                  style="margin-right:4px;"
                                >
                                  {t}
                                </span>
                              ),
                            )}
                        </div>
                      </div>
                    </div>

                    <div class="section-block">
                      <div class="section-title">📎 附件材料</div>
                      <div class="attach-list">
                        {parseJsonField<any[]>(selectedEvent.attachments, []).map((a, i) => (
                          <div key={i} class="attach-item">
                            <span class="attach-icon">📄</span>
                            <span style="flex:1;">{a.name}</span>
                            <span style="color:#94a3b8; font-size:11px;">
                              {a.size} · {a.uploadTime}
                            </span>
                          </div>
                        ))}
                        {parseJsonField<any[]>(selectedEvent.attachments, []).length === 0 && (
                          <div style="color:#94a3b8; font-size:12px;">暂无附件</div>
                        )}
                      </div>
                    </div>

                    <div class="section-block">
                      <div class="section-title">✅ 处置结果</div>
                      <textarea
                        class="text-box"
                        readonly
                        value={selectedEvent.result}
                        placeholder="暂无处置结果"
                      />
                    </div>

                    {selectedEvent.return_reason && (
                      <div class="section-block">
                        <div class="section-title" style="color:#dc2626;">
                          ⚠ 退回原因
                        </div>
                        <textarea
                          class="text-box"
                          readonly
                          value={selectedEvent.return_reason}
                          style="border-color:#fecaca; background:#fef2f2;"
                        />
                      </div>
                    )}

                    {selectedEvent.audit_remark && (
                      <div class="section-block">
                        <div class="section-title" style="color:#2563eb;">
                          📝 审计备注
                        </div>
                        <textarea
                          class="text-box"
                          readonly
                          value={selectedEvent.audit_remark}
                          style="border-color:#bfdbfe; background:#eff6ff;"
                        />
                      </div>
                    )}

                    <div class="section-block">
                      <div class="section-title">
                        📜 审计轨迹（{auditLogs.length}）
                      </div>
                      <div class="audit-list">
                        {auditLogs.map((log) => (
                          <div key={log.id} class="audit-item">
                            <div>
                              <span class="audit-action">{log.action}</span>
                              <span class="audit-op">
                                {log.operator_name}（{ROLE_LABEL[log.operator_role]}）
                              </span>
                            </div>
                            {log.remark && (
                              <div class="audit-remark">{log.remark}</div>
                            )}
                            <div class="audit-time">
                              {dayjs(log.created_at).format("YYYY-MM-DD HH:mm:ss")}
                              {(log.old_status || log.new_status) && (
                                <span style="margin-left:10px;">
                                  状态变更：
                                  {STATUS_LABEL[log.old_status as EventStatus] || "—"}
                                  <span style="margin: 0 4px;">→</span>
                                  {STATUS_LABEL[log.new_status as EventStatus] || "—"}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                        {auditLogs.length === 0 && (
                          <div style="color:#94a3b8; font-size:12px;">暂无审计记录</div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div class="detail-actions">
                    <div style="font-size:12px; color:#64748b; display:flex; align-items:center; gap:12px;">
                      <span>操作区：处置派单 / 复核关闭 / 异常回传</span>
                      {!isMyHandler(selectedEvent) && (
                        <span style="color:#dc2626; font-weight:600;">
                          ⚠ 此单据当前处理人是【{selectedEvent.current_handler_name}（{ROLE_LABEL[selectedEvent.current_handler_role]}）】，您无操作权限
                        </span>
                      )}
                      {isMyHandler(selectedEvent) && (
                        <span style="color:#166534; font-weight:600;">
                          ✓ 此单据在您的待办队列中
                        </span>
                      )}
                    </div>
                    <div class="action-row">
                      {currentUser.role === "leader"
                        ? (
                          <>
                            <button
                              class="btn btn-success"
                              disabled={selectedEvent.status !== "pending_receipt" || !isMyHandler(selectedEvent)}
                              onClick={() => openProcess("sign")}
                            >
                              ✓ 复核签收
                            </button>
                            <button
                              class="btn btn-danger"
                              disabled={selectedEvent.status === "receipt_completed" || !isMyHandler(selectedEvent)}
                              onClick={() => openProcess("return")}
                            >
                              ✕ 异常退回
                            </button>
                          </>
                        )
                        : currentUser.role === "street_clerk"
                        ? (
                          <>
                            <button
                              class="btn btn-primary"
                              disabled={!isMyHandler(selectedEvent)}
                              onClick={() => openProcess("dispatch")}
                              title="分派给社区专干或报送分管领导复核"
                            >
                              📤 处置派单
                            </button>
                            <button
                              class="btn btn-danger"
                              disabled={selectedEvent.status === "receipt_completed" || !isMyHandler(selectedEvent)}
                              onClick={() => openProcess("return")}
                            >
                              ✕ 异常回传
                            </button>
                          </>
                        )
                        : (
                          <>
                            <button
                              class="btn btn-primary"
                              disabled={!isMyHandler(selectedEvent) || currentUser.id !== selectedEvent.submitter_id}
                              onClick={() => openProcess("complete")}
                              title={currentUser.id !== selectedEvent.submitter_id ? "仅发起人可补正提交" : ""}
                            >
                              ✎ 补正提交
                            </button>
                            <button
                              class="btn btn-danger"
                              disabled={selectedEvent.status === "receipt_completed" || !isMyHandler(selectedEvent) || currentUser.id !== selectedEvent.submitter_id}
                              onClick={() => openProcess("return")}
                              title={currentUser.id !== selectedEvent.submitter_id ? "仅发起人可发起退回" : ""}
                            >
                              ✕ 发起退回
                            </button>
                          </>
                        )}
                      <div style="flex:1;"></div>
                      <button
                        class="btn btn-default btn-sm"
                        onClick={() => loadDetail(selectedEvent.id)}
                      >
                        🔄 刷新
                      </button>
                    </div>
                  </div>
                </>
              )}
          </div>
        </div>
      </main>

      {batchModal && (
        <div class="modal-mask" onClick={() => setBatchModal(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>
                批量操作 ·
                {batchAction === "sign"
                  ? "批量签收"
                  : batchAction === "return"
                  ? "批量异常回传"
                  : "批量补正提交"}
                · 共 {selectedIds.length} 条
              </h3>
              <button class="modal-close" onClick={() => setBatchModal(false)}>
                ✕
              </button>
            </div>
            <div class="modal-body">
              {overdueCountInBatch > 0 && batchAction === "sign" && (
                <div class="result-summary fail">
                  ⚠ 所选单据包含 <b>{overdueCountInBatch}</b> 条逾期事件单，
                  将被 <b>拒绝整批放行</b>，需单独处理并填写延期说明
                </div>
              )}
              {!batchResult
                ? (
                  <>
                    {batchAction === "return" && (
                      <div class="form-group">
                        <label>
                          退回原因 <span class="required">*</span>
                        </label>
                        <textarea
                          class="form-input"
                          style="min-height:90px;"
                          value={batchForm.returnReason}
                          onInput={(e) =>
                            setBatchForm({
                              ...batchForm,
                              returnReason: (e.target as HTMLTextAreaElement).value,
                            })}
                          placeholder="请说明批量退回的异常原因（如：附件缺失、结果不详实等），此内容将留痕于审计轨迹"
                          rows={3}
                        />
                      </div>
                    )}
                    {batchAction === "complete" && (
                      <div class="form-group">
                        <label>
                          处置结果 <span class="required">*</span>
                        </label>
                        <textarea
                          class="form-input"
                          style="min-height:100px;"
                          value={batchForm.result}
                          onInput={(e) =>
                            setBatchForm({
                              ...batchForm,
                              result: (e.target as HTMLTextAreaElement).value,
                            })}
                          placeholder="请填写处置结果简述，将同步到所选单据的结果字段"
                          rows={4}
                        />
                      </div>
                    )}
                    <div class="form-group">
                      <label>审计备注（选填）</label>
                      <textarea
                        class="form-input"
                        style="min-height:60px;"
                        value={batchForm.auditRemark}
                        onInput={(e) =>
                          setBatchForm({
                            ...batchForm,
                            auditRemark: (e.target as HTMLTextAreaElement).value,
                          })}
                        placeholder="审计备注将记入每条单据的审计轨迹，用于月底集中处理说明"
                        rows={2}
                      />
                    </div>
                  </>
                )
                : (
                  <>
                    <div
                      class={`result-summary ${
                        batchResult.allSuccess ? "ok" : "fail"
                      }`}
                    >
                      {batchResult.summary}
                    </div>
                    <div class="batch-result-list">
                      {batchResult.results.map((r, i) => (
                        <div
                          key={i}
                          class={`batch-result-row ${
                            r.success ? "success-row" : "error-row"
                          }`}
                        >
                          <span style="font-family:Menlo;">{r.event_no}</span>
                          <span>{r.message}</span>
                          <span
                            style="text-align:center; font-weight:600; color: r.success ? '#166534' : '#991b1b';"
                          >
                            {r.success ? "✓" : "✕"}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div style="margin-top:10px; font-size:12px; color:#64748b;">
                      💡 批量失败可在上方明细中定位每一条单据的具体原因
                    </div>
                  </>
                )}
            </div>
            <div class="modal-footer">
              {!batchResult
                ? (
                  <>
                    <button class="btn btn-default" onClick={() => setBatchModal(false)}>
                      取消
                    </button>
                    <button class="btn btn-primary" onClick={executeBatch}>
                      确认
                      {batchAction === "sign"
                        ? "签收"
                        : batchAction === "return"
                        ? "退回"
                        : "提交"}
                    </button>
                  </>
                )
                : (
                  <>
                    <button
                      class="btn btn-default"
                      onClick={() => setBatchResult(null)}
                    >
                      再操作一批
                    </button>
                    <button class="btn btn-primary" onClick={() => setBatchModal(false)}>
                      完成
                    </button>
                  </>
                )}
            </div>
          </div>
        </div>
      )}

      {processModal && selectedEvent && (
        <div class="modal-mask" onClick={() => setProcessModal(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3>
                {processAction === "sign"
                  ? "复核签收"
                  : processAction === "return"
                  ? "异常回传"
                  : processAction === "complete"
                  ? "补正提交"
                  : "处置派单"}
                · {selectedEvent.event_no}
              </h3>
              <button class="modal-close" onClick={() => setProcessModal(false)}>
                ✕
              </button>
            </div>
            <div class="modal-body">
              {processAction === "dispatch" && (
                <>
                  <div class="form-group">
                    <label>派单类型 <span class="required">*</span></label>
                    <div
                      class="radio-group"
                      style="display:flex; gap:16px; padding:8px 0;"
                    >
                      <label
                        class={processForm.dispatchType === "to_community"
                          ? "radio-checked"
                          : ""}
                        style="cursor:pointer; padding:10px 14px; border:1px solid #cbd5e1; border-radius:6px; flex:1;"
                      >
                        <input
                          type="radio"
                          name="dispatchType"
                          value="to_community"
                          checked={processForm.dispatchType === "to_community"}
                          onChange={() =>
                            setProcessForm({
                              ...processForm,
                              dispatchType: "to_community",
                              targetUserId: "",
                            })}
                          style="margin-right:6px;"
                        />
                        <b>🔄 退回社区补正</b>
                        <div style="font-size:11px; color:#64748b; margin-top:4px;">
                          附件缺失/结果不详实，退回社区专干补正材料
                        </div>
                      </label>
                      <label
                        class={processForm.dispatchType === "to_leader"
                          ? "radio-checked"
                          : ""}
                        style="cursor:pointer; padding:10px 14px; border:1px solid #cbd5e1; border-radius:6px; flex:1; background: processForm.dispatchType==='to_leader' ? '#eff6ff' : 'transparent';"
                      >
                        <input
                          type="radio"
                          name="dispatchType"
                          value="to_leader"
                          checked={processForm.dispatchType === "to_leader"}
                          onChange={() =>
                            setProcessForm({
                              ...processForm,
                              dispatchType: "to_leader",
                              targetUserId: "",
                            })}
                          style="margin-right:6px;"
                        />
                        <b>✅ 报送领导复核</b>
                        <div style="font-size:11px; color:#64748b; margin-top:4px;">
                          处置已完成，报送分管领导复核后关闭单据
                        </div>
                      </label>
                    </div>
                  </div>
                  <div class="form-group">
                    <label>
                      派单至 <span class="required">*</span>
                      {processForm.dispatchType === "to_leader" && (
                        <span style="color:#166534; margin-left:8px; font-size:12px;">
                          （已处置完成，仅可选分管领导）
                        </span>
                      )}
                      {processForm.dispatchType === "to_community" && (
                        <span style="color:#92400e; margin-left:8px; font-size:12px;">
                          （异常退回，仅可选社区专干）
                        </span>
                      )}
                    </label>
                    <select
                      class="form-input"
                      value={processForm.targetUserId}
                      onInput={(e) =>
                        setProcessForm({
                          ...processForm,
                          targetUserId: (e.target as HTMLSelectElement).value,
                        })}
                    >
                      <option value="">请选择目标处理人...</option>
                      {processForm.dispatchType === "to_community" && (
                        <optgroup label="社区专干">
                          {roleUsersByRole("community_worker").map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}（{u.department}）
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {processForm.dispatchType === "to_leader" && (
                        <optgroup label="分管领导">
                          {roleUsersByRole("leader").map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}（{u.department}）
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                </>
              )}
              {processAction === "return" && (
                <div class="form-group">
                  <label>
                    退回原因 <span class="required">*</span>
                  </label>
                  <textarea
                    class="form-input"
                    style="min-height:100px;"
                    value={processForm.returnReason}
                    onInput={(e) =>
                      setProcessForm({
                        ...processForm,
                        returnReason: (e.target as HTMLTextAreaElement).value,
                      })}
                    placeholder="请详细说明异常原因与补正要求，将留痕于审计轨迹"
                    rows={4}
                  />
                </div>
              )}
              {processAction === "complete" && (
                <div class="form-group">
                  <label>
                    处置结果 <span class="required">*</span>
                  </label>
                  <textarea
                    class="form-input"
                    style="min-height:120px;"
                    value={processForm.result}
                    onInput={(e) =>
                      setProcessForm({
                        ...processForm,
                        result: (e.target as HTMLTextAreaElement).value,
                      })}
                    placeholder="请描述处置经过、完成情况、佐证材料清单"
                    rows={5}
                  />
                </div>
              )}
              {processAction === "sign" && (
                <div class="form-group">
                  <label>复核结果（留痕）</label>
                  <textarea
                    class="form-input"
                    style="min-height:80px;"
                    value={processForm.result}
                    onInput={(e) =>
                      setProcessForm({
                        ...processForm,
                        result: (e.target as HTMLTextAreaElement).value,
                      })}
                    placeholder="请填写复核意见，将作为签收凭证记入审计"
                    rows={3}
                  />
                </div>
              )}
              <div class="form-group">
                <label>审计备注</label>
                <textarea
                  class="form-input"
                  style="min-height:60px;"
                  value={processForm.auditRemark}
                  onInput={(e) =>
                    setProcessForm({
                      ...processForm,
                      auditRemark: (e.target as HTMLTextAreaElement).value,
                    })}
                  placeholder="月底集中处理说明、特殊情况等（选填）"
                  rows={2}
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setProcessModal(false)}>
                取消
              </button>
              <button class="btn btn-primary" onClick={executeProcess}>确认</button>
            </div>
          </div>
        </div>
      )}

      <div class="toast-wrap">
        {toasts.map((t) => (
          <div key={t.id} class={`toast-item ${t.type}`}>
            <span>
              {t.type === "success"
                ? "✓"
                : t.type === "error"
                ? "✕"
                : t.type === "warning"
                ? "⚠"
                : "ℹ"}
            </span>
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
