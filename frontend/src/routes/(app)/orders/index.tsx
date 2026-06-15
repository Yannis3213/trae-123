import { component$, useSignal, useTask$, $ } from "@builder.io/qwik";
import { type DocumentHead, useNavigate, useLocation } from "@builder.io/qwik-city";
import {
  getOrders,
  getStatistics,
  batchTransition,
  type InspectionOrder,
  type Statistics,
  type BatchOperationResponse,
} from "~/lib/api";
import {
  getStatusLabel,
  getStatusClass,
  getMaterialStatusLabel,
  getMaterialStatusClass,
  formatDateShort,
  getStoredUser,
  getAvailableTransitions,
  isAnomalyOrder,
} from "~/lib/auth";

export default component$(() => {
  const nav = useNavigate();
  const loc = useLocation();
  const user = useSignal(getStoredUser());

  const orders = useSignal<InspectionOrder[]>([]);
  const stats = useSignal<Statistics | null>(null);
  const loading = useSignal(true);
  const selectedIds = useSignal<number[]>([]);
  const filterStatus = useSignal<string>(loc.url.searchParams.get("status") || "");
  const searchKeyword = useSignal("");
  const showBatchModal = useSignal(false);
  const batchTargetStatus = useSignal("");
  const batchRemark = useSignal("");
  const batchAnomalyReason = useSignal("");
  const batchResult = useSignal<BatchOperationResponse | null>(null);
  const showResultModal = useSignal(false);

  const loadData = $(async () => {
    loading.value = true;
    try {
      const [ordersData, statsData] = await Promise.all([
        getOrders({
          status: filterStatus.value || undefined,
          equipment_name: searchKeyword.value || undefined,
          limit: 100,
        }),
        getStatistics(),
      ]);
      orders.value = ordersData.items;
      stats.value = statsData;
    } finally {
      loading.value = false;
    }
  });

  useTask$(() => {
    loadData();
  });

  const toggleSelect = $((id: number) => {
    const idx = selectedIds.value.indexOf(id);
    if (idx >= 0) {
      selectedIds.value = selectedIds.value.filter((i) => i !== id);
    } else {
      selectedIds.value = [...selectedIds.value, id];
    }
  });

  const toggleSelectAll = $(() => {
    if (selectedIds.value.length === orders.value.length) {
      selectedIds.value = [];
    } else {
      selectedIds.value = orders.value.map((o) => o.id);
    }
  });

  const openBatchModal = $((targetStatus: string) => {
    batchTargetStatus.value = targetStatus;
    batchRemark.value = "";
    batchAnomalyReason.value = "";
    showBatchModal.value = true;
  });

  const executeBatch = $(async () => {
    if (selectedIds.value.length === 0) return;

    const hasAnomaly = orders.value.some(
      (o) => selectedIds.value.includes(o.id) && isAnomalyOrder(o)
    );
    if (
      batchTargetStatus.value === "复核中" &&
      hasAnomaly &&
      !batchAnomalyReason.value.trim()
    ) {
      alert("选中的单据中包含异常单据，必须填写异常原因");
      return;
    }

    const versionMap: Record<string, number> = {};
    selectedIds.value.forEach((id) => {
      const order = orders.value.find((o) => o.id === id);
      if (order) {
        versionMap[String(id)] = order.version;
      }
    });

    try {
      const result = await batchTransition({
        order_ids: selectedIds.value,
        target_status: batchTargetStatus.value,
        remark: batchRemark.value || undefined,
        version_map: versionMap,
        anomaly_reason: batchAnomalyReason.value || undefined,
      });

      batchResult.value = result;
      showBatchModal.value = false;
      showResultModal.value = true;
      selectedIds.value = [];
      await loadData();
    } catch (e: any) {
      alert(e.message);
    }
  });

  const getBulkActions = $(() => {
    if (!user.value || selectedIds.value.length === 0) return [];
    const role = user.value.role;
    const selectedOrders = orders.value.filter((o) => selectedIds.value.includes(o.id));
    if (selectedOrders.length === 0) return [];

    let common: string[] | null = null;
    for (const order of selectedOrders) {
      const allowed = getAvailableTransitions(role, order.status, order);
      if (common === null) {
        common = [...allowed];
      } else {
        common = common.filter((t) => allowed.includes(t));
      }
    }
    return common || [];
  });

  const bulkActions = useSignal<string[]>([]);

  useTask$(({ track }) => {
    track(() => selectedIds.value);
    track(() => orders.value);
    track(() => user.value);
    getBulkActions().then((actions) => {
      bulkActions.value = actions;
    });
  });

  return (
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
        <div>
          <h2 style="font-size: 18px; font-weight: 600;">
            巡检单列表
          </h2>
          <p style="color: #64748b; font-size: 13px; margin-top: 4px;">
            共 {orders.value.length} 条记录
          </p>
        </div>
        <div style="display: flex; gap: 10px;">
          <button
            class="btn btn-primary"
            onClick$={() => nav("/batch")}
          >
            ⚡ 批量处理
          </button>
          <button class="btn btn-secondary" onClick$={loadData}>
            🔄 刷新
          </button>
        </div>
      </div>

      <div class="stats-grid" style="margin-bottom: 20px;">
        <div class="stat-card pending">
          <h3>待补正</h3>
          <div class="value">{stats.value?.pending_correction || 0}</div>
        </div>
        <div class="stat-card review">
          <h3>复核中</h3>
          <div class="value">{stats.value?.under_review || 0}</div>
        </div>
        <div class="stat-card completed">
          <h3>已办结</h3>
          <div class="value">{stats.value?.completed || 0}</div>
        </div>
        <div class="stat-card overdue">
          <h3>逾期</h3>
          <div class="value">{stats.value?.overdue || 0}</div>
        </div>
        <div class="stat-card">
          <h3>总计</h3>
          <div class="value" style="color: #1e293b;">{stats.value?.total || 0}</div>
        </div>
      </div>

      <div class="filter-bar">
        <div class="form-group">
          <select
            class="form-select"
            value={filterStatus.value}
            onChange$={(e) => {
              filterStatus.value = (e.target as HTMLSelectElement).value;
              loadData();
            }}
          >
            <option value="">全部状态</option>
            <option value="待补正">待补正</option>
            <option value="复核中">复核中</option>
            <option value="办结">办结</option>
          </select>
        </div>
        <div class="form-group" style="flex: 2;">
          <input
            type="text"
            class="form-input"
            placeholder="搜索器械名称..."
            value={searchKeyword.value}
            onInput$={(e) => (searchKeyword.value = (e.target as HTMLInputElement).value)}
            onKeyDown$={(e) => {
              if ((e as KeyboardEvent).key === "Enter") {
                loadData();
              }
            }}
          />
        </div>
        <button class="btn btn-secondary" onClick$={loadData}>
          🔍 搜索
        </button>
      </div>

      {selectedIds.value.length > 0 && (
        <div class="bulk-actions">
          <span>已选择 {selectedIds.value.length} 项</span>
          {bulkActions.map((status) => (
            <button
              key={status}
              class={`btn ${
                status === "待补正"
                  ? "btn-warning"
                  : status === "办结"
                    ? "btn-success"
                    : "btn-primary"
              }`}
              onClick$={() => openBatchModal(status)}
            >
                批量{status === "待补正" ? "退回补正" : `推进到${status}`}
            </button>
          ))}
          <button
            class="btn btn-secondary"
            onClick$={() => (selectedIds.value = [])}
          >
            取消选择
          </button>
        </div>
      )}

      {loading.value ? (
        <div class="card">
        <p style="text-align: center; padding: 40px;">加载中...</p>
      </div>
      ) : orders.value.length === 0 ? (
        <div class="empty-state">暂无数据</div>
      ) : (
        <>
          <div class="select-all-bar">
            <input
              type="checkbox"
              class="checkbox"
              checked={selectedIds.value.length === orders.value.length && orders.value.length > 0}
              onChange$={toggleSelectAll}
            />
            <span style="font-weight: 500;">
              {selectedIds.value.length === orders.value.length ? "取消全选" : "全选"}
            </span>
          </div>
          <table class="table">
            <thead>
              <tr>
                <th style="width: 40px;"></th>
                <th>巡检单号</th>
                <th>器械名称</th>
                <th>位置</th>
                <th>巡检日期</th>
                <th>材料状态</th>
                <th>状态</th>
                <th>当前处理人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {orders.value.map((order) => (
                <tr
                  key={order.id}
                  style={
                    selectedIds.value.includes(order.id)
                      ? { background: "#eff6ff" }
                      : {}
                  }
                >
                  <td>
                    <input
                      type="checkbox"
                      class="checkbox"
                      checked={selectedIds.value.includes(order.id)}
                      onChange$={() => toggleSelect(order.id)}
                    />
                  </td>
                  <td style="font-family: monospace; font-size: 13px;">
                    {order.order_no}
                  </td>
                  <td>
                    <div style="font-weight: 500;">{order.equipment_name}</div>
                    <div style="font-size: 12px; color: #64748b;">
                      {order.equipment_code}
                    </div>
                  </td>
                  <td>{order.location}</td>
                  <td>{formatDateShort(order.inspection_date)}</td>
                  <td>
                    <span class={getMaterialStatusClass(order.material_status)}>
                      {getMaterialStatusLabel(order.material_status)}
                    </span>
                  </td>
                  <td>
                    <span
                      class={getStatusClass(order.status, order.is_overdue)}
                    >
                      {order.is_overdue ? "逾期" : getStatusLabel(order.status)}
                    </span>
                    {order.anomaly_type && (
                      <div style="font-size: 11px; color: #ef4444; margin-top: 4px;">
                      ⚠️ {order.anomaly_type}
                      </div>
                    )}
                  </td>
                  <td>{order.current_handler}</td>
                  <td>
                    <div class="actions-row">
                      <button
                        class="btn btn-primary"
                        style="padding: 4px 12px; font-size: 12px;"
                        onClick$={() => nav(`/orders/${order.id}`)}
                      >
                        办理
                      </button>
                    </div>
                    {order.import_batch_no && (
                      <div style="font-size: 11px; color: #64748b; margin-top: 4px;">
                      批次: {order.import_batch_no}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {showBatchModal.value && (
        <div class="modal-overlay" onClick$={() => (showBatchModal.value = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">
                批量{batchTargetStatus.value === "待补正"
                  ? "退回补正"
                  : `推进到 ${batchTargetStatus.value}`
              </h3>
              <button
                class="btn btn-secondary"
                style="padding: 4px 12px;"
                onClick$={() => (showBatchModal.value = false)}
              >
                ✕
              </button>
            </div>
            <p>
              确定要将 {selectedIds.value.length} 条单据批量{
                batchTargetStatus.value === "待补正" ? "退回补正" : `推进到 ${batchTargetStatus.value}`
              }？
            </p>
            <div class="form-group">
              <label class="form-label">备注</label>
              <textarea
                class="form-textarea"
                rows={3}
                placeholder="请输入备注信息..."
                value={batchRemark.value}
                onInput$={(e) => (batchRemark.value = (e.target as HTMLTextAreaElement).value)}
              />
            </div>
            {batchTargetStatus.value === "复核中" && orders.value.filter((o) => selectedIds.value.includes(o.id) && isAnomalyOrder(o)).length > 0 && (
              <div class="form-group">
                <label class="form-label" style="color: #dc2626;">异常原因（选中单据含异常单，必填）</label>
                <input
                  type="text"
                  class="form-input"
                  placeholder="选中单据中包含逾期/缺料/异常单据，请说明原因"
                  value={batchAnomalyReason.value}
                  onInput$={(e) => (batchAnomalyReason.value = (e.target as HTMLInputElement).value)}
                />
                <div style="font-size: 12px; color: #64748b; margin-top: 4px;">
                  ⚠️ 选中的单据中包含异常单据，推进时必须填写异常原因
                </div>
              </div>
            )}
            <div class="modal-actions">
              <button
                class="btn btn-secondary"
                onClick$={() => (showBatchModal.value = false)}
              >
                取消
              </button>
              <button class="btn btn-primary" onClick$={executeBatch}>
                确认操作
              </button>
            </div>
          </div>
        </div>
      )}

      {showResultModal.value && batchResult.value && (
        <div class="modal-overlay" onClick$={() => (showResultModal.value = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">批量操作结果</h3>
              <button
                class="btn btn-secondary"
                style="padding: 4px 12px;"
                onClick$={() => (showResultModal.value = false)}
              >
                ✕
              </button>
            </div>
            <div style="margin-bottom: 16px;">
              <p>批次号: {batchResult.value.batch_no}</p>
              <p>操作: {batchResult.value.action}</p>
              <p>
                总计: {batchResult.value.total_count} |
                成功: <span style="color: #10b981;">{batchResult.value.success_count}</span> |
                失败: <span style="color: #ef4444;">{batchResult.value.fail_count}</span>
              </p>
            </div>
            <div style="max-height: 400px; overflow-y: auto;">
              {batchResult.value.results.map((r) => (
                <div
                  key={r.order_id}
                  class={`batch-result-item ${r.success ? "success" : "fail"}`}
                >
                  <div>
                    <span style="font-weight: 500;">{r.order_no}</span>
                  </div>
                  <div style="font-size: 13px;">{r.result_message}</div>
                </div>
              ))}
            </div>
            <div class="modal-actions">
              <button
                class="btn btn-primary"
                onClick$={() => (showResultModal.value = false)}
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: "巡检单列表 - 社区健身房器械巡检系统",
};
