import { createEffect, createSignal, For, onMount } from "solid-js";
import { A, useNavigate, useSearchParams } from "@solidjs/router";
import AppLayout, { activeLine, setActiveLine } from "../../components/AppLayout";
import { api } from "../../api";
import type { Complaint, ComplaintStatus, BusinessLine } from "../../types";

const BUSINESS_LINES: (BusinessLine | "all")[] = ["all", "群众投诉", "科室转办", "回复销项"];
const LINE_NAMES: Record<string, string> = {
  all: "全部业务线",
  群众投诉: "群众投诉",
  科室转办: "科室转办",
  回复销项: "回复销项",
};

const STATUS_FILTERS: ComplaintStatus[] = [
  "待确认", "异常", "已复查", "办理中", "已转办", "已回复", "已销项",
];

export default function ComplaintList() {
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(20);
  const [total, setTotal] = createSignal(0);
  const [list, setList] = createSignal<Complaint[]>([]);
  const [loading, setLoading] = createSignal(false);

  const [keyword, setKeyword] = createSignal("");
  const [statusFilter, setStatusFilter] = createSignal<string>("");
  const [deptFilter, setDeptFilter] = createSignal<string>("");
  const [deptOptions, setDeptOptions] = createSignal<string[]>([]);
  const [isExceptionOnly, setIsExceptionOnly] = createSignal(false);

  onMount(async () => {
    const line = searchParams.line as BusinessLine;
    const exc = searchParams.exception;
    if (line) setActiveLine(line);
    if (exc) setIsExceptionOnly(true);
    try {
      setDeptOptions(await api.getDepartments());
    } catch {}
    loadList();
  });

  createEffect(() => {
    const line = searchParams.line as BusinessLine;
    if (line) setActiveLine(line);
  });

  function switchLine(line: BusinessLine | "all") {
    setActiveLine(line);
    setPage(1);
    if (line === "all") {
      const p = { ...searchParams };
      delete p.line;
      setSearchParams(p);
    } else {
      setSearchParams({ ...searchParams, line });
    }
    setTimeout(loadList, 0);
  }

  function toggleException() {
    setIsExceptionOnly(!isExceptionOnly());
    setPage(1);
    if (!isExceptionOnly()) {
      setSearchParams({ ...searchParams, exception: "1" });
    } else {
      const p = { ...searchParams };
      delete p.exception;
      setSearchParams(p);
    }
    setTimeout(loadList, 0);
  }

  async function loadList() {
    setLoading(true);
    try {
      const bl = activeLine() === "all" ? undefined : activeLine();
      const res = await api.getComplaintList({
        page: page(),
        page_size: pageSize(),
        business_line: bl as string,
        status: statusFilter() || undefined,
        keyword: keyword() || undefined,
        department: deptFilter() || undefined,
        is_exception: isExceptionOnly() ? true : undefined,
      });
      setTotal(res.total);
      setList(res.list);
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  function formatDate(s: string) {
    if (!s) return "-";
    const d = new Date(s);
    if (isNaN(d.getTime())) return s;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function totalPages() {
    return Math.max(1, Math.ceil(total() / pageSize()));
  }

  function goPage(p: number) {
    if (p < 1 || p > totalPages()) return;
    setPage(p);
    loadList();
  }

  function statusClass(s: ComplaintStatus) {
    return `status-badge status-${s}`;
  }

  function lineClass(line: BusinessLine) {
    return `line-tag ${line}`;
  }

  const lineCounts: Record<string, number> = { all: Number(total() || 0) };
  const counts = { 待确认: 0, 异常: 0, 已复查: 0 };

  return (
    <AppLayout>
      <div class="page">
        <div class="page-header">
          <div class="page-title-row">
            <h2 class="page-title">政务投诉单列表</h2>
            <div style="display: flex; gap: 8px;">
              <button
                class={isExceptionOnly() ? "btn-danger" : "btn-secondary"}
                onClick={toggleException}
                style={isExceptionOnly() ? { background: "#dc2626" } : {}}
              >
                ⚠️ {isExceptionOnly() ? "仅显示异常" : "异常入口"}
              </button>
              <A href="/import" class="btn-primary" style="text-decoration: none;">📥 批量导入</A>
            </div>
          </div>
          <div class="page-breadcrumb">
            {LINE_NAMES[String(activeLine() ?? "all")]} · 共 {total()} 条
            {isExceptionOnly() && <span class="overdue-tag" style="margin-left: 8px;">仅异常</span>}
          </div>
        </div>

        <div class="page-body">
          <div class="line-tabs">
            <For each={BUSINESS_LINES}>
              {(line) => (
                <button
                  class={`line-tab ${activeLine() === line ? "active" : ""}`}
                  onClick={() => switchLine(line)}
                >
                  {LINE_NAMES[line]}
                </button>
              )}
            </For>
          </div>

          <div class="filter-bar">
            <div class="filter-item wide">
              <label>关键词搜索</label>
              <input
                placeholder="投诉编号 / 标题 / 投诉人 / 诉求内容"
                value={keyword()}
                onInput={(e) => setKeyword(e.currentTarget.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { setPage(1); loadList(); } }}
              />
            </div>
            <div class="filter-item">
              <label>办理状态</label>
              <select
                value={statusFilter()}
                onChange={(e) => setStatusFilter(e.currentTarget.value)}
              >
                <option value="">全部状态</option>
                <For each={STATUS_FILTERS}>
                  {(s) => <option value={s}>{s}</option>}
                </For>
              </select>
            </div>
            <div class="filter-item">
              <label>承办部门</label>
              <select
                value={deptFilter()}
                onChange={(e) => setDeptFilter(e.currentTarget.value)}
              >
                <option value="">全部部门</option>
                <For each={deptOptions()}>
                  {(d) => <option value={d}>{d}</option>}
                </For>
              </select>
            </div>
            <div class="filter-actions">
              <button class="btn-secondary" onClick={() => {
                setKeyword(""); setStatusFilter(""); setDeptFilter(""); setPage(1); loadList();
              }}>重置</button>
              <button class="btn-primary" onClick={() => { setPage(1); loadList(); }}>🔍 查询</button>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">
                投诉单列表
                {loading() && <span class="text-muted" style="margin-left: 10px; font-weight: normal; font-size: 12px;">加载中...</span>}
              </h3>
              <span class="text-muted" style="font-size: 12px;">共 {total()} 条 · 第 {page()}/{totalPages()} 页</span>
            </div>
            <div class="card-body">
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th style="width: 130px;">投诉编号</th>
                      <th>标题 / 诉求内容</th>
                      <th style="width: 100px;">业务线</th>
                      <th style="width: 100px;">状态</th>
                      <th style="width: 110px;">投诉人 / 电话</th>
                      <th style="width: 130px;">承办部门</th>
                      <th style="width: 160px;">来源 / 批次</th>
                      <th style="width: 140px;">办理时限</th>
                      <th style="width: 90px;">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={list()} fallback={<tr><td colspan="9"><div class="empty-state">暂无投诉单数据</div></td></tr>}>
                      {(c) => (
                        <tr>
                          <td style="font-weight: 600; font-size: 12px; color: #1e40af; white-space: nowrap;">
                            {c.complaint_no}
                          </td>
                          <td>
                            <div style="font-weight: 500; margin-bottom: 3px;">
                              {c.title}
                              {c.is_overdue && <span class="overdue-tag">逾期</span>}
                              {c.is_duplicate && <span class="dup-tag">重复</span>}
                            </div>
                            <div style="font-size: 12px; color: #64748b; line-height: 1.5; max-height: 3em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;">
                              {c.content || c.complainant_address || ""}
                            </div>
                          </td>
                          <td><span class={lineClass(c.business_line)}>{c.business_line}</span></td>
                          <td>
                            <span class={statusClass(c.status)}>{c.status}</span>
                            <div style="font-size: 11px; color: #94a3b8; margin-top: 4px;">
                              当前：{c.current_handler || "未分配"}
                            </div>
                          </td>
                          <td>
                            <div style="font-size: 13px;">{c.complainant_name}</div>
                            <div style="font-size: 11px; color: #94a3b8;">{c.complainant_phone || "-"}</div>
                          </td>
                          <td style="font-size: 12px;">{c.department}</td>
                          <td>
                            <div style="font-size: 12px;">{c.source}</div>
                            {c.batch_no && <div style="font-size: 11px; color: #64748b; margin-top: 3px;">批次：{c.batch_no}</div>}
                          </td>
                          <td>
                            <div style="font-size: 12px; color: #334155;">{formatDate(c.deadline).slice(0, 10)}</div>
                            {c.is_overdue && <div style="font-size: 11px; color: #dc2626; font-weight: 600; margin-top: 2px;">⚠️ 已逾期</div>}
                            <div style="font-size: 10px; color: #94a3b8; margin-top: 3px;">创建：{formatDate(c.created_at).slice(0, 10)}</div>
                          </td>
                          <td>
                            <button class="link-btn" onClick={() => nav(`/complaints/${c.id}`)}>查看详情</button>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>

              {total() > 0 && (
                <div class="pagination">
                  <div class="page-info">
                    第 {page()} 页 · 每页 {pageSize()} 条 · 共 {total()} 条
                  </div>
                  <div class="page-actions">
                    <button class="page-btn" onClick={() => goPage(1)} disabled={page() <= 1}>首页</button>
                    <button class="page-btn" onClick={() => goPage(page() - 1)} disabled={page() <= 1}>上一页</button>
                    {(() => {
                      const start = Math.max(1, page() - 2);
                      const end = Math.min(totalPages(), start + 4);
                      const items: number[] = [];
                      for (let i = start; i <= end; i++) items.push(i);
                      return items.map((p) => (
                        <button class={`page-btn ${p === page() ? "active" : ""}`} onClick={() => goPage(p)}>{p}</button>
                      ));
                    })()}
                    <button class="page-btn" onClick={() => goPage(page() + 1)} disabled={page() >= totalPages()}>下一页</button>
                    <button class="page-btn" onClick={() => goPage(totalPages())} disabled={page() >= totalPages()}>末页</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
