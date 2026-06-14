import { useEffect } from "preact/hooks";
import { signal, computed } from "@preact/signals";
import { currentUser } from "../lib/store.ts";
import {
  getOrders,
  batchProcess,
} from "../lib/api.ts";
import type {
  TraceabilityOrder,
  BatchResultItem,
  OrderListResponse,
} from "../lib/types.ts";
import {
  STATUS_LIST,
  STATUS_ALL,
  STATUS_COLORS,
  STATUS_BG_COLORS,
  STATUS_DRAFT,
  STATUS_RETURNED,
  STATUS_SUBMITTED,
  STATUS_RESUBMITTED,
  STATUS_AUDITED_PASS,
  STATUS_REJECTED,
  ROLE_REGISTRANT,
  ROLE_AUDITOR,
  ROLE_REVIEWER,
} from "../lib/types.ts";

const filterStatus = signal<string>(STATUS_ALL);
const filterKeyword = signal<string>("");
const page = signal<number>(1);
const pageSize = signal<number>(10);
const orders = signal<TraceabilityOrder[]>([]);
const total = signal<number>(0);
const loading = signal<boolean>(false);
const error = signal<string>("");
const selectedIds = signal<Set<number>>(new Set());
const batchResult = signal<BatchResultItem[] | null>(null);
const showBatchResult = signal<boolean>(false);
const showBatchDialog = signal<boolean>(false);
const batchDialogType = signal<string>("");
const batchEvidence = signal<string>("");
const batchReturnReason = signal<string>("");
const batchRemark = signal<string>("");
const batchError = signal<string>("");

const isAllSelected = computed(() => {
  if (orders.value.length === 0) return false;
  return orders.value.every((o) => selectedIds.value.has(o.id));
});

const isRegistrant = computed(() => currentUser.value?.role === ROLE_REGISTRANT);
const isAuditor = computed(() => currentUser.value?.role === ROLE_AUDITOR);
const isReviewer = computed(() => currentUser.value?.role === ROLE_REVIEWER);

async function fetchOrders() {
  loading.value = true;
  error.value = "";
  try {
    const params: Record<string, string | number> = {
      page: page.value,
      pageSize: pageSize.value,
    };
    if (filterStatus.value !== STATUS_ALL) {
      params.status = filterStatus.value;
    }
    if (filterKeyword.value.trim()) {
      params.keyword = filterKeyword.value.trim();
    }
    const resp = await getOrders(params);
    const data = (resp.data || {}) as OrderListResponse;
    orders.value = data.list || [];
    total.value = data.total || 0;
  } catch (e) {
    orders.value = [];
    total.value = 0;
    error.value = e instanceof Error ? e.message : "加载失败";
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  page.value = 1;
  fetchOrders();
}

function handleStatusChange(e: Event) {
  filterStatus.value = (e.target as HTMLSelectElement).value;
}

function handleKeywordInput(e: Event) {
  filterKeyword.value = (e.target as HTMLInputElement).value;
}

function toggleSelectAll() {
  if (isAllSelected.value) {
    selectedIds.value = new Set();
  } else {
    selectedIds.value = new Set(orders.value.map((o) => o.id));
  }
}

function toggleSelect(id: number) {
  const next = new Set(selectedIds.value);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  selectedIds.value = next;
}

function handlePageChange(p: number) {
  page.value = p;
  fetchOrders();
}

function handlePageSizeChange(e: Event) {
  pageSize.value = Number((e.target as HTMLSelectElement).value);
  page.value = 1;
  fetchOrders();
}

function formatDate(s: string) {
  if (!s) return "-";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatDateOnly(s: string) {
  if (!s) return "-";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function openBatchDialog(type: string) {
  if (selectedIds.value.size === 0) return;
  batchDialogType.value = type;
  batchEvidence.value = "";
  batchReturnReason.value = "";
  batchRemark.value = "";
  showBatchDialog.value = true;
}

async function executeBatch() {
  const type = batchDialogType.value;
  let action = "";
  const evidenceURL = batchEvidence.value;
  const returnReason = batchReturnReason.value;
  const remark = batchRemark.value;

  switch (type) {
    case "submit":
      action = "submit";
      break;
    case "audit_pass":
      action = "audit_pass";
      break;
    case "audit_return":
      action = "audit_return";
      if (!returnReason.trim()) {
        alert("请填写退回原因");
        return;
      }
      break;
    case "review_pass":
      action = "review_pass";
      break;
    case "review_return":
      action = "review_return";
      if (!returnReason.trim()) {
        alert("请填写退回原因");
        return;
      }
      break;
    case "push_overdue":
      action = "push_overdue";
      break;
  }

  if (type === "audit_pass" || type === "review_pass") {
    if (!evidenceURL.trim()) {
      alert("请上传核验/复核证据");
      return;
    }
  }

  const orderMap: Record<number, TraceabilityOrder> = {};
  for (const o of orders.value) {
    orderMap[o.id] = o;
  }
  const orderIDs = Array.from(selectedIds.value);
  const versions = orderIDs.map((id) => orderMap[id]?.version || 0);

  showBatchDialog.value = false;
  doBatchProcess(action, evidenceURL, returnReason, remark, orderIDs, versions);
}

async function doBatchProcess(
  action: string,
  evidenceURL: string,
  returnReason: string,
  remark: string,
  orderIDs: number[],
  versions: number[]
) {
  batchError.value = "";
  try {
    const resp = await batchProcess({
      OrderIDs: orderIDs,
      Versions: versions,
      Action: action,
      EvidenceURL: evidenceURL || undefined,
      ReturnReason: returnReason || undefined,
      Remark: remark || undefined,
    });
    batchResult.value = (resp.data || []) as BatchResultItem[];
  } catch (e) {
    const errMsg = e instanceof Error ? e.message : "批量操作失败";
    batchError.value = errMsg;
    batchResult.value = null;
  }
  showBatchResult.value = true;
  selectedIds.value = new Set();
  fetchOrders();
}

async function handleBatchSubmit() {
  openBatchDialog("submit");
}

async function handleBatchAudit(pass: boolean) {
  openBatchDialog(pass ? "audit_pass" : "audit_return");
}

async function handleBatchReview(pass: boolean) {
  openBatchDialog(pass ? "review_pass" : "review_return");
}

async function handleBatchPushOverdue() {
  openBatchDialog("push_overdue");
}

function renderOperationButtons(order: TraceabilityOrder) {
  const buttons: JSX.Element[] = [];
  buttons.push(
    <button
      key="view"
      class="secondary"
      style={{ padding: "4px 10px", fontSize: "12px", marginRight: "6px" }}
      onClick={() => (window.location.href = `/orders/${order.id}`)}
    >
      查看详情
    </button>
  );
  if (isRegistrant.value) {
    if (order.status === STATUS_RETURNED) {
      buttons.push(
        <button
          key="correct"
          class="warning"
          style={{ padding: "4px 10px", fontSize: "12px", marginRight: "6px" }}
          onClick={() => (window.location.href = `/orders/${order.id}?action=correct`)}
        >
          补正
        </button>
      );
      buttons.push(
        <button
          key="resubmit"
          style={{ padding: "4px 10px", fontSize: "12px" }}
          onClick={() => (window.location.href = `/orders/${order.id}?action=resubmit`)}
        >
          重新提交
        </button>
      );
    }
  }
  if (isAuditor.value) {
    if (order.status === STATUS_SUBMITTED || order.status === STATUS_RESUBMITTED) {
      buttons.push(
        <button
          key="audit"
          class="success"
          style={{ padding: "4px 10px", fontSize: "12px" }}
          onClick={() => (window.location.href = `/orders/${order.id}?action=audit`)}
        >
          核验
        </button>
      );
    }
  }
  if (isReviewer.value) {
    if (order.status === STATUS_AUDITED_PASS || order.status === STATUS_REJECTED) {
      buttons.push(
        <button
          key="review"
          style={{ padding: "4px 10px", fontSize: "12px", backgroundColor: "#059669" }}
          onClick={() => (window.location.href = `/orders/${order.id}?action=review`)}
        >
          复核
        </button>
      );
    }
  }
  return buttons;
}

export default function OrderList() {
  useEffect(() => {
    fetchOrders();
  }, []);

  const totalPages = Math.max(1, Math.ceil(total.value / pageSize.value));

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: "20px",
          gap: "16px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <select
            value={filterStatus.value}
            onChange={handleStatusChange}
            style={{ width: "160px" }}
          >
            {STATUS_LIST.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="搜索单号/患者/器械名"
            value={filterKeyword.value}
            onInput={handleKeywordInput}
            style={{ width: "260px" }}
          />
          <button onClick={handleSearch}>查询</button>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {isRegistrant.value && (
            <>
              <button onClick={() => (window.location.href = "/orders/new")}>
                新建追溯单
              </button>
              <button
                class="secondary"
                onClick={handleBatchSubmit}
                disabled={selectedIds.value.size === 0}
                style={{
                  opacity: selectedIds.value.size === 0 ? 0.5 : 1,
                  cursor: selectedIds.value.size === 0 ? "not-allowed" : "pointer",
                }}
              >
                批量提交 ({selectedIds.value.size})
              </button>
            </>
          )}
          {isAuditor.value && (
            <>
              <button
                class="success"
                onClick={() => handleBatchAudit(true)}
                disabled={selectedIds.value.size === 0}
                style={{
                  opacity: selectedIds.value.size === 0 ? 0.5 : 1,
                  cursor: selectedIds.value.size === 0 ? "not-allowed" : "pointer",
                }}
              >
                批量核验通过 ({selectedIds.value.size})
              </button>
              <button
                class="danger"
                onClick={() => handleBatchAudit(false)}
                disabled={selectedIds.value.size === 0}
                style={{
                  opacity: selectedIds.value.size === 0 ? 0.5 : 1,
                  cursor: selectedIds.value.size === 0 ? "not-allowed" : "pointer",
                }}
              >
                批量核验退回 ({selectedIds.value.size})
              </button>
            </>
          )}
          {isReviewer.value && (
            <>
              <button
                style={{ backgroundColor: "#059669" }}
                onClick={() => handleBatchReview(true)}
                disabled={selectedIds.value.size === 0}
              >
                批量复核通过 ({selectedIds.value.size})
              </button>
              <button
                class="warning"
                onClick={() => handleBatchReview(false)}
                disabled={selectedIds.value.size === 0}
                style={{
                  opacity: selectedIds.value.size === 0 ? 0.5 : 1,
                  cursor: selectedIds.value.size === 0 ? "not-allowed" : "pointer",
                }}
              >
                批量复核退回 ({selectedIds.value.size})
              </button>
              <button
                class="secondary"
                onClick={handleBatchPushOverdue}
                disabled={selectedIds.value.size === 0}
                style={{
                  opacity: selectedIds.value.size === 0 ? 0.5 : 1,
                  cursor: selectedIds.value.size === 0 ? "not-allowed" : "pointer",
                }}
              >
                批量推进逾期 ({selectedIds.value.size})
              </button>
            </>
          )}
        </div>
      </div>

      {error.value && (
        <div
          style={{
            marginBottom: "16px",
            padding: "12px 16px",
            backgroundColor: "#fef2f2",
            borderRadius: "8px",
            border: "1px solid #fecaca",
            color: "#dc2626",
            fontSize: "13px",
          }}
        >
          加载失败：{error.value}
        </div>
      )}

      <div style={{ backgroundColor: "#fff", borderRadius: "8px", overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
        <table style={{ marginBottom: 0 }}>
          <thead>
            <tr>
              <th style={{ width: "40px" }}>
                <input
                  type="checkbox"
                  checked={isAllSelected.value}
                  onChange={toggleSelectAll}
                />
              </th>
              <th>单号</th>
              <th>患者姓名</th>
              <th>器械名称</th>
              <th>批次号</th>
              <th>状态</th>
              <th>登记人</th>
              <th>当前处理人角色</th>
              <th>应完成日期</th>
              <th>创建时间</th>
              <th style={{ width: "200px" }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading.value && (
              <tr>
                <td colSpan={11} style={{ textAlign: "center", padding: "40px", color: "#6b7280" }}>
                  加载中...
                </td>
              </tr>
            )}
            {!loading.value && orders.value.length === 0 && (
              <tr>
                <td colSpan={11} style={{ textAlign: "center", padding: "40px", color: "#6b7280" }}>
                  {error.value ? "加载失败，请刷新重试" : "暂无数据"}
                </td>
              </tr>
            )}
            {!loading.value &&
              orders.value.map((order) => (
                <tr key={order.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.value.has(order.id)}
                      onChange={() => toggleSelect(order.id)}
                    />
                  </td>
                  <td style={{ fontFamily: "monospace", color: "#1e40af", fontWeight: 500 }}>
                    {order.orderNo}
                  </td>
                  <td>{order.patientName}</td>
                  <td>{order.deviceName}</td>
                  <td style={{ fontFamily: "monospace", fontSize: "12px" }}>
                    {order.deviceBatchNo}
                  </td>
                  <td>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "3px 10px",
                        borderRadius: "12px",
                        fontSize: "12px",
                        fontWeight: 500,
                        backgroundColor: STATUS_BG_COLORS[order.status] || "#f3f4f6",
                        color: STATUS_COLORS[order.status] || "#374151",
                      }}
                    >
                      {order.status}
                    </span>
                  </td>
                  <td>{order.registrantName}</td>
                  <td>{order.currentHandlerRole || "-"}</td>
                  <td>{formatDateOnly(order.dueDate)}</td>
                  <td style={{ fontSize: "12px", color: "#6b7280" }}>
                    {formatDate(order.createdAt)}
                  </td>
                  <td>{renderOperationButtons(order)}</td>
                </tr>
              ))}
          </tbody>
        </table>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "12px 16px",
            borderTop: "1px solid #e5e7eb",
            backgroundColor: "#fff",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#6b7280" }}>
            <span>共 {total.value} 条</span>
            <span>每页</span>
            <select value={pageSize.value} onChange={handlePageSizeChange} style={{ width: "auto" }}>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
            <span>条</span>
          </div>
          <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
            <button
              class="secondary"
              onClick={() => handlePageChange(page.value - 1)}
              disabled={page.value <= 1}
              style={{
                padding: "6px 12px",
                opacity: page.value <= 1 ? 0.5 : 1,
                cursor: page.value <= 1 ? "not-allowed" : "pointer",
              }}
            >
              上一页
            </button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let p: number;
              if (totalPages <= 5) {
                p = i + 1;
              } else if (page.value <= 3) {
                p = i + 1;
              } else if (page.value >= totalPages - 2) {
                p = totalPages - 4 + i;
              } else {
                p = page.value - 2 + i;
              }
              return (
                <button
                  key={p}
                  onClick={() => handlePageChange(p)}
                  style={{
                    padding: "6px 12px",
                    backgroundColor: p === page.value ? "#1e40af" : "#f9fafb",
                    color: p === page.value ? "#fff" : "#374151",
                    border: p === page.value ? "none" : "1px solid #e5e7eb",
                    borderRadius: "6px",
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  {p}
                </button>
              );
            })}
            <button
              class="secondary"
              onClick={() => handlePageChange(page.value + 1)}
              disabled={page.value >= totalPages}
              style={{
                padding: "6px 12px",
                opacity: page.value >= totalPages ? 0.5 : 1,
                cursor: page.value >= totalPages ? "not-allowed" : "pointer",
              }}
            >
              下一页
            </button>
          </div>
        </div>
      </div>

      {showBatchResult.value && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
          }}
          onClick={() => (showBatchResult.value = false)}
        >
          <div
            style={{
              backgroundColor: "#fff",
              borderRadius: "12px",
              padding: "24px",
              width: "90%",
              maxWidth: "680px",
              maxHeight: "80vh",
              overflow: "auto",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "16px",
              }}
            >
              <h3 style={{ fontSize: "16px", fontWeight: 600 }}>批量操作结果</h3>
              <button
                class="secondary"
                onClick={() => (showBatchResult.value = false)}
                style={{ padding: "4px 10px", fontSize: "12px" }}
              >
                关闭
              </button>
            </div>

            {batchError.value && (
              <div
                style={{
                  marginBottom: "12px",
                  padding: "10px 12px",
                  backgroundColor: "#fef2f2",
                  borderRadius: "6px",
                  border: "1px solid #fecaca",
                  color: "#dc2626",
                  fontSize: "13px",
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: "4px" }}>请求失败</div>
                <div>{batchError.value}</div>
              </div>
            )}

            {batchResult.value && (
              <>
                <div style={{ marginBottom: "12px", fontSize: "13px", color: "#6b7280" }}>
                  共 {batchResult.value.length} 条，成功{" "}
                  <span style={{ color: "#22c55e", fontWeight: 600 }}>
                    {batchResult.value.filter((r) => r.success).length}
                  </span>{" "}
                  条，失败{" "}
                  <span style={{ color: "#ef4444", fontWeight: 600 }}>
                    {batchResult.value.filter((r) => !r.success).length}
                  </span>{" "}
                  条
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {batchResult.value.map((item) => (
                    <div
                      key={item.orderID}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "6px",
                        backgroundColor: item.success ? "#f0fdf4" : "#fef2f2",
                        border: `1px solid ${item.success ? "#bbf7d0" : "#fecaca"}`,
                        fontSize: "13px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px", flexWrap: "wrap" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: "1", minWidth: "200px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span
                              style={{
                                color: item.success ? "#16a34a" : "#dc2626",
                                fontWeight: 600,
                                fontSize: "16px",
                              }}
                            >
                              {item.success ? "✓" : "✗"}
                            </span>
                            <span style={{ fontFamily: "monospace", fontWeight: 500 }}>
                              {item.orderNo}
                            </span>
                            {item.actionName && (
                              <span style={{ color: "#6b7280", fontSize: "12px" }}>
                              {item.actionName}
                            </span>
                            )}
                          </div>
                          {(item.previousStatus || item.currentStatus) && (
                            <div style={{ color: "#6b7280", fontSize: "12px" }}>
                              {item.previousStatus}
                              {item.previousStatus && item.currentStatus && " → "}
                              {item.currentStatus}
                            </div>
                          )}
                          {item.evidenceURL && item.success && (
                            <div style={{ color: "#6b7280", fontSize: "12px", wordBreak: "break-all" }}>
                              证据：{item.evidenceURL}
                            </div>
                          )}
                        </div>
                        <span style={{ color: item.success ? "#16a34a" : "#dc2626", fontWeight: 500 }}>
                          {item.reason}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showBatchDialog.value && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
          }}
          onClick={() => (showBatchDialog.value = false)}
        >
          <div
            style={{
              backgroundColor: "#fff",
              borderRadius: "12px",
              padding: "24px",
              width: "90%",
              maxWidth: "480px",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "16px" }}>
              {batchDialogType.value === "submit" && "批量提交"}
              {batchDialogType.value === "audit_pass" && "批量核验通过"}
              {batchDialogType.value === "audit_return" && "批量核验退回"}
              {batchDialogType.value === "review_pass" && "批量复核通过"}
              {batchDialogType.value === "review_return" && "批量复核退回"}
              {batchDialogType.value === "push_overdue" && "批量推进逾期"}
            </h3>

            {(batchDialogType.value === "submit" ||
              batchDialogType.value === "audit_pass" ||
              batchDialogType.value === "review_pass") && (
              <div style={{ marginBottom: "12px" }}>
                <label style={{ display: "block", fontSize: "13px", color: "#374151", marginBottom: "6px" }}>
                  证据链接 {batchDialogType.value !== "submit" && <span style={{ color: "#ef4444" }}>*</span>}
                </label>
                <input
                  type="text"
                  placeholder="请输入证据文件链接"
                  value={batchEvidence.value}
                  onInput={(e) => (batchEvidence.value = (e.target as HTMLInputElement).value)}
                  style={{ width: "100%", padding: "8px 12px" }}
                />
              </div>
            )}

            {(batchDialogType.value === "audit_return" ||
              batchDialogType.value === "review_return") && (
              <div style={{ marginBottom: "12px" }}>
                <label style={{ display: "block", fontSize: "13px", color: "#374151", marginBottom: "6px" }}>
                  退回原因 <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <textarea
                  placeholder="请输入退回原因"
                  value={batchReturnReason.value}
                  onInput={(e) => (batchReturnReason.value = (e.target as HTMLTextAreaElement).value)}
                  style={{ width: "100%", padding: "8px 12px", minHeight: "80px" }}
                />
              </div>
            )}

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "13px", color: "#374151", marginBottom: "6px" }}>
                备注（选填）
              </label>
              <textarea
                placeholder="请输入备注信息"
                value={batchRemark.value}
                onInput={(e) => (batchRemark.value = (e.target as HTMLTextAreaElement).value)}
                style={{ width: "100%", padding: "8px 12px", minHeight: "60px" }}
              />
            </div>

            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
              <button
                class="secondary"
                onClick={() => (showBatchDialog.value = false)}
              >
                取消
              </button>
              <button onClick={executeBatch}>
                确认提交
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
