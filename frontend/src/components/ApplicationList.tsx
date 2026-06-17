import { createSignal, createEffect, onMount, For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { api } from "../lib/api";
import { authStore } from "../store/auth";
import StatisticsCards from "../components/StatisticsCards";
import {
  statusLabels,
  subStatusLabels,
  warningLabels,
  statusColors,
  warningColors,
  formatDate,
  getDaysRemaining,
} from "../lib/utils";

interface Application {
  id: string;
  applicationNo: string;
  enterpriseName: string;
  status: string;
  subStatus: string;
  warningStatus: string;
  nodeDeadline: string;
  createdAt: string;
  assignedToName: string;
  currentNode: string;
  contactPerson: string;
  contactPhone: string;
  industryCategory: string;
  intendedParkArea: string;
}

interface BatchResult {
  id: string;
  applicationId: string;
  applicationNo: string;
  enterpriseName: string;
  success: boolean;
  message: string;
}

interface Statistics {
  totalCount: number;
  pendingCount: number;
  reviewingCount: number;
  registeringCount: number;
  completedCount: number;
  rejectedCount: number;
  normalCount: number;
  nearingDeadlineCount: number;
  overdueCount: number;
}

interface Props {
  refreshTrigger?: number;
}

export default function ApplicationList(props: Props) {
  const navigate = useNavigate();
  const [applications, setApplications] = createSignal<Application[]>([]);
  const [statistics, setStatistics] = createSignal<Statistics | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [statsLoading, setStatsLoading] = createSignal(false);
  const [selectedIds, setSelectedIds] = createSignal<string[]>([]);
  const [searchText, setSearchText] = createSignal("");
  const [statusFilter, setStatusFilter] = createSignal("");
  const [warningFilter, setWarningFilter] = createSignal("");
  const [nodeFilter, setNodeFilter] = createSignal("");
  const [page, setPage] = createSignal(1);
  const [total, setTotal] = createSignal(0);
  const [pageSize] = createSignal(10);
  const [batchLoading, setBatchLoading] = createSignal(false);
  const [message, setMessage] = createSignal<{ type: string; text: string } | null>(null);
  const [batchResults, setBatchResults] = createSignal<BatchResult[]>([]);
  const [showBatchModal, setShowBatchModal] = createSignal(false);

  const nodeLabels: Record<string, string> = {
    apply: "入驻申请",
    review: "资质审核",
    register: "登记区",
    completed: "已完成",
  };

  const totalPages = () => Math.max(1, Math.ceil(total() / pageSize()));

  const loadStatistics = async () => {
    setStatsLoading(true);
    try {
      const data = await api.getStatistics();
      setStatistics(data);
    } catch (e) {
      console.error("Failed to load statistics:", e);
    } finally {
      setStatsLoading(false);
    }
  };

  const loadApplications = async () => {
    setLoading(true);
    setSelectedIds([]);
    try {
      const params: Record<string, any> = {
        page: page(),
        pageSize: pageSize(),
      };
      if (searchText()) {
        params.keyword = searchText();
      }
      if (statusFilter()) {
        params.status = statusFilter();
      }
      if (warningFilter()) {
        params.warningStatus = warningFilter();
      }
      if (nodeFilter()) {
        params.currentNode = nodeFilter();
      }
      const data = await api.getApplications(params);
      setApplications(data.data || data);
      setTotal(data.total || 0);
    } catch (e) {
      console.error("Failed to load applications:", e);
    } finally {
      setLoading(false);
    }
  };

  const refreshAll = () => {
    loadApplications();
    loadStatistics();
  };

  onMount(() => {
    refreshAll();
  });

  createEffect(() => {
    if (props.refreshTrigger !== undefined && props.refreshTrigger > 0) {
      refreshAll();
    }
  });

  createEffect(() => {
    page();
    statusFilter();
    warningFilter();
    nodeFilter();
    refreshAll();
  });

  const handleSearch = () => {
    setPage(1);
    refreshAll();
  };

  const handleReset = () => {
    setSearchText("");
    setStatusFilter("");
    setWarningFilter("");
    setNodeFilter("");
    setPage(1);
    refreshAll();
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
      const results: BatchResult[] = await api.batchSubmitForReview({ applicationIds: selectedIds() });
      const successCount = results.filter((r: BatchResult) => r.success).length;
      const failCount = results.filter((r: BatchResult) => !r.success).length;
      setBatchResults(results);
      setShowBatchModal(true);
      if (failCount === 0) {
        setMessage({ type: "success", text: `全部 ${successCount} 条记录提交审核成功` });
      } else {
        setMessage({ type: "error", text: `${successCount} 条成功，${failCount} 条失败，请查看详情` });
      }
      setSelectedIds([]);
      refreshAll();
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

      <StatisticsCards statistics={statistics()} loading={statsLoading()} />

      <div class="toolbar">
        <div class="search-box">
          <input
            type="text"
            placeholder="搜索企业名称、编号、联系人..."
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
            value={nodeFilter()}
            onChange={(e) => { setNodeFilter(e.target.value); setPage(1); }}
          >
            <option value="">全部节点</option>
            <For each={Object.entries(nodeLabels)}>
              {([value, label]) => (
                <option value={value}>{label}</option>
              )}
            </For>
          </select>

          <select
            value={statusFilter()}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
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
            onChange={(e) => { setWarningFilter(e.target.value); setPage(1); }}
          >
            <option value="">全部预警</option>
            <For each={Object.entries(warningLabels)}>
              {([value, label]) => (
                <option value={value}>{label}</option>
              )}
            </For>
          </select>

          {authStore.isCommissioner() && (
            <button
              class="btn btn-success"
              onClick={() => navigate("/new")}
            >
              + 新增入驻单
            </button>
          )}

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
      ) : applications().length === 0 ? (
        <div class="empty">暂无数据</div>
      ) : (
        <>
          <table class="table">
            <thead>
              <tr>
                <th style="width: 40px;">
                  <input
                    type="checkbox"
                    checked={selectedIds().length === applications().length && applications().length > 0}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>入驻单号</th>
                <th>企业名称</th>
                <th>所属行业</th>
                <th>意向区域</th>
                <th>责任人</th>
                <th>节点截止时间</th>
                <th>预警</th>
                <th>状态</th>
                <th>子状态</th>
                <th>提交时间</th>
              </tr>
            </thead>
            <tbody>
              <For each={applications()}>
                {(app) => (
                  <tr
                    onClick={() => navigate(`/applications/${app.id}`)}
                    style="cursor: pointer;"
                  >
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds().includes(app.id)}
                        onChange={() => toggleSelect(app.id)}
                      />
                    </td>
                    <td>
                      <span style="font-family: monospace; font-size: 13px;">
                        {app.applicationNo}
                      </span>
                    </td>
                    <td>
                      <span style="font-weight: 500;">{app.enterpriseName}</span>
                    </td>
                    <td>{app.industryCategory || "-"}</td>
                    <td>{app.intendedParkArea || "-"}</td>
                    <td>{app.assignedToName || "未分派"}</td>
                    <td>
                      {app.nodeDeadline ? (
                        <span title={`剩余 ${getDaysRemaining(app.nodeDeadline)} 天`}>
                          {formatDate(app.nodeDeadline)}
                        </span>
                      ) : "-"}
                    </td>
                    <td>
                      <span class={`tag ${getWarningTagClass(app.warningStatus)}`}>
                        {warningLabels[app.warningStatus]}
                      </span>
                    </td>
                    <td>
                      <span class={`tag ${getStatusTagClass(app.status)}`}>
                        {statusLabels[app.status]}
                      </span>
                    </td>
                    <td>
                      <span class="tag tag-default">{subStatusLabels[app.subStatus]}</span>
                    </td>
                    <td>{formatDate(app.createdAt)}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>

          <div class="pagination">
            <div style="display: flex; gap: 8px; align-items: center;">
              <button
                class="btn btn-default"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page() <= 1 || loading()}
              >
                上一页
              </button>
              <span style="font-size: 13px; color: #666;">
                第 {page()} / {totalPages()} 页，共 {total()} 条
              </span>
              <button
                class="btn btn-default"
                onClick={() => setPage((p) => Math.min(totalPages(), p + 1))}
                disabled={page() >= totalPages() || loading()}
              >
                下一页
              </button>
              <button
                class="btn btn-default"
                onClick={refreshAll}
                disabled={loading()}
              >
                刷新
              </button>
            </div>
          </div>
        </>
      )}

      <Show when={showBatchModal()}>
        <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowBatchModal(false)}>
          <div class="modal" style="max-width: 720px;">
            <div class="modal-header">
              <div class="modal-title">批量提交审核结果</div>
              <button class="modal-close" onClick={() => setShowBatchModal(false)}>×</button>
            </div>
            <div class="modal-body">
              <div style="margin-bottom: 16px;">
                <span class="tag tag-green" style="margin-right: 8px;">
                  成功: {batchResults().filter(r => r.success).length}
                </span>
                <span class="tag tag-red">
                  失败: {batchResults().filter(r => !r.success).length}
                </span>
              </div>
              <table style="width: 100%; font-size: 13px;">
                <thead>
                  <tr>
                    <th style="width: 130px;">入驻单号</th>
                    <th>企业名称</th>
                    <th style="width: 70px;">结果</th>
                    <th>原因</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={batchResults()}>
                    {(r) => (
                      <tr
                        style={r.success ? "" : "background: #fff1f0;"}
                        onClick={() => {
                          setShowBatchModal(false);
                          navigate(`/applications/${r.applicationId}`);
                        }}
                      >
                        <td style="font-family: monospace; cursor: pointer; color: #1890ff;">
                          {r.applicationNo}
                        </td>
                        <td>{r.enterpriseName}</td>
                        <td>
                          <span class={`tag ${r.success ? "tag-green" : "tag-red"}`}>
                            {r.success ? "成功" : "失败"}
                          </span>
                        </td>
                        <td style="color: #888;">{r.success ? "-" : r.message}</td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </div>
            <div class="modal-footer">
              <button class="btn btn-primary" onClick={() => setShowBatchModal(false)}>确定</button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
