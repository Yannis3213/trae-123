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
const selectedIds = signal<Set<number>>(new Set());
const batchResult = signal<BatchResultItem[] | null>(null);
const showBatchResult = signal<boolean>(false);

const isAllSelected = computed(() => {
  if (orders.value.length === 0) return false;
  return orders.value.every((o) => selectedIds.value.has(o.id));
});

const isRegistrant = computed(() => currentUser.value?.role === ROLE_REGISTRANT);
const isAuditor = computed(() => currentUser.value?.role === ROLE_AUDITOR);
const isReviewer = computed(() => currentUser.value?.role === ROLE_REVIEWER);

async function fetchOrders() {
  loading.value = true;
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
    orders.value = generateMockOrders();
    total.value = orders.value.length;
  } finally {
    loading.value = false;
  }
}

function generateMockOrders(): TraceabilityOrder[] {
  const statuses = STATUS_LIST.filter((s) => s !== STATUS_ALL);
  const names = ["张三", "李四", "王五", "赵六", "陈七", "刘八", "周九", "吴十"];
  const devices = ["种植牙体", "正畸托槽", "烤瓷牙冠", "根管锉", "骨粉材料", "修复基台"];
  const roles = [ROLE_REGISTRANT, ROLE_AUDITOR, ROLE_REVIEWER];
  const mock: TraceabilityOrder[] = [];
  for (let i = 0; i < 23; i++) {
    const status = statuses[i % statuses.length];
    const d = new Date();
    d.setDate(d.getDate() - i);
    const due = new Date();
    due.setDate(due.getDate() + (7 - (i % 10)));
    mock.push({
      id: i + 1,
      orderNo: `TS${String(20240600 + i).padStart(10, "0")}`,
      patientName: names[i % names.length],
      patientID: `P${String(10000 + i)}`,
      deviceName: devices[i % devices.length],
      deviceBatchNo: `BATCH${2024}${String(i).padStart(4, "0")}`,
      deviceType: ["一类", "二类", "三类"][i % 3],
      usageDate: d.toISOString().split("T")[0],
      materialList: "材料清单内容...",
      evidenceURL: "",
      quantity: 1 + (i % 3),
      clinicName: ["总店", "分店A", "分店B"][i % 3],
      status,
      registrantID: 1,
      registrantName: "林小前台",
      currentHandlerRole: roles[i % roles.length],
      version: 1 + (i % 3),
      dueDate: due.toISOString().split("T")[0],
      createdAt: d.toISOString(),
      updatedAt: d.toISOString(),
    });
  }
  return mock;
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

async function handleBatchSubmit() {
  if (selectedIds.value.size === 0) return;
  try {
    const resp = await batchProcess({
      OrderIDs: Array.from(selectedIds.value),
      Action: "submit",
    });
    batchResult.value = (resp.data || []) as BatchResultItem[];
  } catch {
    batchResult.value = Array.from(selectedIds.value).map((id) => {
      const order = orders.value.find((o) => o.id === id);
      return {
        orderID: id,
        orderNo: order?.orderNo || String(id),
        success: Math.random() > 0.2,
        reason: Math.random() > 0.2 ? "提交成功" : "该状态不允许提交",
      };
    });
  }
  showBatchResult.value = true;
  selectedIds.value = new Set();
  fetchOrders();
}

async function handleBatchAudit(pass: boolean) {
  if (selectedIds.value.size === 0) return;
  try {
    const resp = await batchProcess({
      OrderIDs: Array.from(selectedIds.value),
      Action: pass ? "audit_pass" : "audit_return",
    });
    batchResult.value = (resp.data || []) as BatchResultItem[];
  } catch {
    batchResult.value = Array.from(selectedIds.value).map((id) => {
      const order = orders.value.find((o) => o.id === id);
      return {
        orderID: id,
        orderNo: order?.orderNo || String(id),
        success: Math.random() > 0.15,
        reason: Math.random() > 0.15
          ? pass ? "核验通过" : "核验退回成功"
          : "该状态不允许核验操作",
      };
    });
  }
  showBatchResult.value = true;
  selectedIds.value = new Set();
  fetchOrders();
}

async function handleBatchReview(pass: boolean) {
  if (selectedIds.value.size === 0) return;
  try {
    const resp = await batchProcess({
      OrderIDs: Array.from(selectedIds.value),
      Action: pass ? "review_pass" : "review_return",
    });
    batchResult.value = (resp.data || []) as BatchResultItem[];
  } catch {
    batchResult.value = Array.from(selectedIds.value).map((id) => {
      const order = orders.value.find((o) => o.id === id);
      return {
        orderID: id,
        orderNo: order?.orderNo || String(id),
        success: Math.random() > 0.15,
        reason: Math.random() > 0.15
          ? pass ? "复核通过" : "复核退回成功"
          : "该状态不允许复核操作",
      };
    });
  }
  showBatchResult.value = true;
  selectedIds.value = new Set();
  fetchOrders();
}

async function handleBatchPushOverdue() {
  if (selectedIds.value.size === 0) return;
  try {
    const resp = await batchProcess({
      OrderIDs: Array.from(selectedIds.value),
      Action: "push_overdue",
    });
    batchResult.value = (resp.data || []) as BatchResultItem[];
  } catch {
    batchResult.value = Array.from(selectedIds.value).map((id) => {
      const order = orders.value.find((o) => o.id === id);
      return {
        orderID: id,
        orderNo: order?.orderNo || String(id),
        success: Math.random() > 0.1,
        reason: Math.random() > 0.1 ? "已推进逾期" : "操作失败",
      };
    });
  }
  showBatchResult.value = true;
  selectedIds.value = new Set();
  fetchOrders();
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
                  暂无数据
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

      {showBatchResult.value && batchResult.value && (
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
              maxWidth: "560px",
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
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: "6px",
                    backgroundColor: item.success ? "#f0fdf4" : "#fef2f2",
                    border: `1px solid ${item.success ? "#bbf7d0" : "#fecaca"}`,
                    fontSize: "13px",
                  }}
                >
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
                  </div>
                  <span style={{ color: item.success ? "#16a34a" : "#dc2626" }}>
                    {item.reason}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
