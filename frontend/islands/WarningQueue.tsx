import { useState, useEffect } from "preact/hooks";
import { currentUser } from "../lib/store.ts";
import { getWarningQueue, batchProcess } from "../lib/api.ts";
import type { WarningQueueResponse, WarningItem, BatchResultItem } from "../lib/types.ts";
import { ROLE_REVIEWER, STATUS_COLORS, STATUS_BG_COLORS } from "../lib/types.ts";

interface CardProps {
  item: WarningItem;
  showCheckbox?: boolean;
  checked?: boolean;
  onToggle?: (orderId: number) => void;
}

function OrderCard({ item, showCheckbox, checked, onToggle }: CardProps) {
  const { order, remainingDays } = item;
  const isOverdue = remainingDays < 0;
  const daysText = isOverdue
    ? `已逾期 ${Math.abs(remainingDays)} 天`
    : `剩余 ${remainingDays} 天`;
  const daysColor = isOverdue ? "#ef4444" : remainingDays <= 3 ? "#f59e0b" : "#6b7280";

  return (
    <div
      style={{
        backgroundColor: "#ffffff",
        borderRadius: "8px",
        padding: "14px",
        border: "1px solid #e5e7eb",
        marginBottom: "10px",
        boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "8px",
        }}
      >
        {showCheckbox ? (
          <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onToggle?.(order.id)}
            />
            <span
              style={{
                fontSize: "13px",
                fontWeight: 600,
                color: "#1f2937",
              }}
            >
              {order.orderNo}
            </span>
          </label>
        ) : (
          <span
            style={{
              fontSize: "13px",
              fontWeight: 600,
              color: "#1f2937",
            }}
          >
            {order.orderNo}
          </span>
        )}
      </div>
      <div style={{ fontSize: "13px", color: "#374151", marginBottom: "4px" }}>
        <span style={{ color: "#6b7280" }}>患者：</span>
        {order.patientName}
      </div>
      <div style={{ fontSize: "13px", color: "#374151", marginBottom: "4px" }}>
        <span style={{ color: "#6b7280" }}>器械：</span>
        {order.deviceName}
      </div>
      <div
        style={{
          fontSize: "12px",
          fontWeight: 600,
          color: daysColor,
          marginTop: "8px",
        }}
      >
        {daysText}
      </div>
    </div>
  );
}

interface ColumnProps {
  title: string;
  count: number;
  color: string;
  bgColor: string;
  borderColor: string;
  items: WarningItem[];
  showCheckbox?: boolean;
  checkedIds?: number[];
  onToggle?: (orderId: number) => void;
}

function WarningColumn({
  title,
  count,
  color,
  bgColor,
  borderColor,
  items,
  showCheckbox,
  checkedIds,
  onToggle,
}: ColumnProps) {
  return (
    <div
      style={{
        backgroundColor: bgColor,
        borderRadius: "12px",
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        minHeight: "500px",
        border: `1px solid ${borderColor}`,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              backgroundColor: color,
            }}
          />
          <span style={{ fontSize: "15px", fontWeight: 600, color: "#1f2937" }}>
            {title}
          </span>
        </div>
        <span
          style={{
            fontSize: "20px",
            fontWeight: 700,
            color: color,
            backgroundColor: "#ffffff",
            padding: "2px 12px",
            borderRadius: "12px",
          }}
        >
          {count}
        </span>
      </div>
      <div
        style={{
          flex: 1,
          overflowY: "auto",
        }}
      >
        {items.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "40px 0",
              color: "#9ca3af",
              fontSize: "13px",
            }}
          >
            暂无数据
          </div>
        ) : (
          items.map((item, index) => (
            <OrderCard
              key={`${item.order.id}-${index}`}
              item={item}
              showCheckbox={showCheckbox}
              checked={checkedIds?.includes(item.order.id)}
              onToggle={onToggle}
            />
          ))
        )}
      </div>
    </div>
  );
}

export default function WarningQueue() {
  const [data, setData] = useState<WarningQueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<BatchResultItem[] | null>(null);
  const [selectedOverdue, setSelectedOverdue] = useState<number[]>([]);
  const user = currentUser.value;

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const resp = await getWarningQueue();
        setData(resp.data);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "加载失败";
        setError(msg);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const normal = data?.normal || [];
  const nearDue = data?.nearDue || [];
  const overdue = data?.overdue || [];

  const isReviewer = user?.role === ROLE_REVIEWER;

  const handleSelectAllOverdue = () => {
    if (selectedOverdue.length === overdue.length) {
      setSelectedOverdue([]);
    } else {
      setSelectedOverdue(overdue.map((item) => item.order.id));
    }
  };

  const handleSelectOverdue = (orderId: number) => {
    setSelectedOverdue((prev) =>
      prev.includes(orderId)
        ? prev.filter((id) => id !== orderId)
        : [...prev, orderId]
    );
  };

  const handleBatchPush = async () => {
    if (selectedOverdue.length === 0) return;
    setBatchError(null);
    setBatchResult(null);
    try {
      const overdueMap: Record<number, WarningItem> = {};
      for (const w of overdue) {
        overdueMap[w.order.id] = w;
      }
      const orderIDs = [...selectedOverdue];
      const versions = orderIDs.map((id) => overdueMap[id]?.order.version || 0);
      const resp = await batchProcess({
        OrderIDs: orderIDs,
        Versions: versions,
        Action: "push_overdue",
      });
      setBatchResult(resp.data || []);
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("lastBatchResult", JSON.stringify({
          timestamp: new Date().toISOString(),
          action: "push_overdue",
          results: resp.data,
        }));
      }
      const fetchData = async () => {
        try {
          const r = await getWarningQueue();
          setData(r.data);
        } catch (_e) {}
      };
      fetchData();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "批量推进失败";
      setBatchError(msg);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "80px", color: "#6b7280" }}>
        加载中...
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "24px",
        }}
      >
        <div>
          <h2 style={{ fontSize: "20px", fontWeight: 600, color: "#1f2937" }}>
            到期预警队列
          </h2>
          <p style={{ fontSize: "13px", color: "#6b7280", marginTop: "4px" }}>
            按应完成日期自动分类，节点超时按当前责任人计算
          </p>
        </div>
        {isReviewer && (
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#374151" }}>
              <input
                type="checkbox"
                checked={selectedOverdue.length === overdue.length && overdue.length > 0}
                onChange={handleSelectAllOverdue}
              />
              全选逾期
            </label>
            <button
              onClick={handleBatchPush}
              disabled={selectedOverdue.length === 0}
              style={{
                backgroundColor: selectedOverdue.length === 0 ? "#9ca3af" : "#ef4444",
                color: "#ffffff",
                padding: "8px 18px",
                borderRadius: "6px",
                border: "none",
                cursor: selectedOverdue.length === 0 ? "not-allowed" : "pointer",
                fontSize: "14px",
                fontWeight: 500,
              }}
            >
              批量推进逾期 ({selectedOverdue.length})
            </button>
          </div>
        )}
      </div>

      {error && (
        <div style={{ marginBottom: "16px", padding: "12px 16px", backgroundColor: "#fef2f2", borderRadius: "8px", border: "1px solid #fecaca", color: "#dc2626", fontSize: "13px" }}>
          加载失败：{error}
        </div>
      )}

      {batchError && (
        <div style={{ marginBottom: "16px", padding: "12px 16px", backgroundColor: "#fef2f2", borderRadius: "8px", border: "1px solid #fecaca", color: "#dc2626", fontSize: "13px" }}>
          批量推进失败：{batchError}
        </div>
      )}

      {batchResult && (
        <div
          style={{
            marginBottom: "20px",
            padding: "16px",
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e5e7eb",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
            <div style={{ fontSize: "14px", fontWeight: 600, color: "#1f2937" }}>
              批量推进结果
            </div>
            <div style={{ fontSize: "13px", color: "#6b7280" }}>
              成功 <span style={{ color: "#16a34a", fontWeight: 600 }}>{batchResult.filter((r) => r.success).length}</span>
              {" / "}
              失败 <span style={{ color: "#dc2626", fontWeight: 600 }}>{batchResult.filter((r) => !r.success).length}</span>
              {" / "}
              共 {batchResult.length}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {batchResult.map((item) => (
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
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: item.success ? "#16a34a" : "#dc2626", fontWeight: 600 }}>
                      {item.success ? "✓" : "✗"}
                    </span>
                    <span style={{ fontFamily: "monospace", fontWeight: 500 }}>{item.orderNo}</span>
                    {item.previousStatus && item.currentStatus && (
                      <span style={{ color: "#6b7280", fontSize: "12px" }}>
                        {item.previousStatus} → {item.currentStatus}
                      </span>
                    )}
                  </div>
                  <span style={{ color: item.success ? "#16a34a" : "#dc2626" }}>
                    {item.reason}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {batchResult.some((r) => !r.success) && (
            <div style={{ marginTop: "12px", textAlign: "right" }}>
              <a
                href="/batch/result"
                style={{
                  fontSize: "13px",
                  color: "#1e40af",
                  textDecoration: "none",
                }}
              >
                查看完整结果 →
              </a>
            </div>
          )}
        </div>
      )}

      {isReviewer && overdue.length > 0 && (
        <div style={{ marginBottom: "16px", padding: "12px 16px", backgroundColor: "#fef2f2", borderRadius: "8px", border: "1px solid #fecaca" }}>
          <p style={{ fontSize: "13px", color: "#dc2626", margin: 0 }}>
            请勾选需要批量推进的逾期订单，然后点击"批量推进逾期"按钮
          </p>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: "16px",
        }}
      >
        <WarningColumn
          title="正常"
          count={normal.length}
          color="#22c55e"
          bgColor="#f0fdf4"
          borderColor="#bbf7d0"
          items={normal}
        />
        <WarningColumn
          title="临期警告"
          count={nearDue.length}
          color="#f59e0b"
          bgColor="#fffbeb"
          borderColor="#fde68a"
          items={nearDue}
        />
        <WarningColumn
          title="逾期危险"
          count={overdue.length}
          color="#ef4444"
          bgColor="#fef2f2"
          borderColor="#fecaca"
          items={overdue}
          showCheckbox={isReviewer}
          checkedIds={selectedOverdue}
          onToggle={handleSelectOverdue}
        />
      </div>
    </div>
  );
}
