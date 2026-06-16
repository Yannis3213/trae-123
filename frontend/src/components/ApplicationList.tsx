import { createSignal, createEffect, onMount, For } from "solid-js";
import { api } from "../lib/api";
import { authStore } from "../store/auth";
import {
  statusLabels,
  warningLabels,
  statusColors,
  warningColors,
  formatDate,
  getDaysRemaining,
} from "../lib/utils";

interface Application {
  id: string;
  application_no: string;
  enterprise_name: string;
  status: string;
  warning_status: string;
  deadline: string;
  created_at: string;
  commissioner_name: string;
  node: string;
}

interface Props {
  refreshTrigger?: number;
}

export default function ApplicationList(props: Props) {
  const [applications, setApplications] = createSignal<Application[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [selectedIds, setSelectedIds] = createSignal<string[]>([]);
  const [searchText, setSearchText] = createSignal("");
  const [statusFilter, setStatusFilter] = createSignal("");
  const [warningFilter, setWarningFilter] = createSignal("");
  const [page, setPage] = createSignal(1);
  const [total, setTotal] = createSignal(0);
  const [pageSize] = createSignal(10);
  const [batchLoading, setBatchLoading] = createSignal(false);
  const [message, setMessage] = createSignal<{ type: string; text: string } | null>(null);

  const totalPages = () => Math.ceil(total() / pageSize());

  const loadApplications = async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page: page(),
        page_size: pageSize(),
      };
      if (searchText()) {
        params.search = searchText();
      }
      if (statusFilter()) {
        params.status = statusFilter();
      }
      if (warningFilter()) {
        params.warning_status = warningFilter();
      }
      const data = await api.getApplications(params);
      setApplications(data.items || data);
      setTotal(data.total || data.length || 0);
    } catch (e) {
      console.error("Failed to load applications:", e);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    loadApplications();
  });

  createEffect(() => {
    if (props.refreshTrigger !== undefined) {
      loadApplications();
    }
  });

  createEffect(() => {
    loadApplications();
  }, [page, statusFilter, warningFilter]);

  const handleSearch = () => {
    setPage(1);
    loadApplications();
  };

  const handleReset = () => {
    setSearchText("");
    setStatusFilter("");
    setWarningFilter("");
    setPage(1);
    loadApplications();
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds().length === applications().length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(applications().map((a) => a.id));
    }
  };

  const handleBatchSubmit = async () => {
    if (selectedIds().length === 0) return;
    setBatchLoading(true);
    setMessage(null);
    try {
      await api.batchSubmitForReview({ ids: selectedIds() });
      setMessage({ type: "success", text: `成功提交 ${selectedIds().length} 条记录审核` });
      setSelectedIds([]);
      loadApplications();
    } catch (e: any) {
      setMessage({ type: "error", text: e.message || "批量提交失败" });
    } finally {
      setBatchLoading(false);
    }
  };

  const getStatusTagClass = (status: string) => {
    const colorMap: Record<string, string> = {
      pending: "tag-orange",
      assigned: "tag-blue",
      processing: "tag-cyan",
      reviewing: "tag-purple",
      rejected: "tag-red",
      registering: "tag-green",
      completed: "tag-green",
    };
    return colorMap[status] || "tag-blue";
  };

  const getWarningTagClass = (status: string) => {
    const colorMap: Record<string, string> = {
      normal: "tag-green",
      nearing: "tag-orange",
      overdue: "tag-red",
    };
    return colorMap[status] || "tag-blue";
  };

  const canBatchSubmit = () => {
    return authStore.isCommissioner() && selectedIds().length > 0;
  };

  return (
    <div>
      {message() && (
        <div class={`alert ${message()!.type === "error" ? "alert-danger" : "alert-info"}`}>
          {message()!.text}
        </div>
      )}

      <div class="toolbar">
        <div class="search-box">
          <input
            type="text"
            placeholder="搜索企业名称、编号..."
            value={searchText()}
            onInput={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          />
          <button class="btn btn-primary" onClick={handleSearch} disabled={loading()}>
            搜索
          </button>
          <button class="btn btn-default" onClick={handleReset} disabled={loading()}>
            重置
          </button>
        </div>

        <div class="filter-bar">
          <select
            value={statusFilter()}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">全部状态</option>
            <For each={Object.entries(statusLabels)}>
              {([value, label]) => (
                <option value={value}>{label}</option>
              )}
            </For>
          </select>

          <select
            value={warningFilter()}
            onChange={(e) => setWarningFilter(e.target.value)}
          >
            <option value="">全部预警</option>
            <For each={Object.entries(warningLabels)}>
              {([value, label]) => (
                <option value={value}>{label}</option>
              )}
            </For>
          </select>

          {canBatchSubmit() && (
            <button
              class="btn btn-primary"
              onClick={handleBatchSubmit}
              disabled={batchLoading()}
            >
              批量提交审核 ({selectedIds().length})
            </button>
          )}
        </div>
      </div>

      {selectedIds().length > 0 && (
        <div class="select-all-bar">
          <span>已选择 {selectedIds().length} 条记录</span>
        </div>
      )}

      {loading() ? (
        <div class="empty">加载中...</div>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th style="width: 50px;">
                  <input
                    type="checkbox"
                    class="checkbox"
                    checked={selectedIds().length === applications().length && applications().length > 0}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>编号</th>
                <th>企业名称</th>
                <th>状态</th>
                <th>预警状态</th>
                <th>招商专员</th>
                <th>创建时间</th>
                <th>截止日期</th>
                <th>剩余时间</th>
              </tr>
            </thead>
            <tbody>
              <For each={applications()}>
                {(app) => (
                  <tr class={selectedIds().includes(app.id) ? "selected" : ""}>
                    <td>
                      <input
                        type="checkbox"
                        class="checkbox"
                        checked={selectedIds().includes(app.id)}
                        onChange={() => toggleSelect(app.id)}
                      />
                    </td>
                    <td>{app.application_no}</td>
                    <td>{app.enterprise_name}</td>
                    <td>
                      <span class={`tag ${getStatusTagClass(app.status)}`}>
                        {statusLabels[app.status] || app.status}
                      </span>
                    </td>
                    <td>
                      <span class={`tag ${getWarningTagClass(app.warning_status)}`}>
                        {warningLabels[app.warning_status] || app.warning_status}
                      </span>
                    </td>
                    <td>{app.commissioner_name || "-"}</td>
                    <td>{formatDate(app.created_at)}</td>
                    <td>{formatDate(app.deadline)}</td>
                    <td>
                      <span
                        class="badge"
                        style={{ color: warningColors[app.warning_status] }}
                      >
                        <span
                          class={`badge-dot ${
                            app.warning_status === "overdue"
                              ? "danger"
                              : app.warning_status === "nearing"
                              ? "warning"
                              : ""
                          }`}
                        />
                        {getDaysRemaining(app.deadline)}
                      </span>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>

          {applications().length === 0 && <div class="empty">暂无数据</div>}

          {totalPages() > 1 && (
            <div class="pagination">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page() === 1 || loading()}
              >
                上一页
              </button>
              {Array.from({ length: totalPages() }, (_, i) => i + 1).map((p) => (
                <button
                  class={p === page() ? "active" : ""}
                  onClick={() => setPage(p)}
                  disabled={loading()}
                >
                  {p}
                </button>
              ))}
              <button
                onClick={() => setPage((p) => Math.min(totalPages(), p + 1))}
                disabled={page() === totalPages() || loading()}
              >
                下一页
              </button>
              <span style="margin-left: 16px; color: #888; font-size: 14px;">
                共 {total()} 条
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
