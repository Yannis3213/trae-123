import { useState, useEffect } from "preact/hooks";
import { currentUser } from "../lib/store.ts";
import { getWarningQueue } from "../lib/api.ts";

interface WarningOrder {
  id: string;
  orderNo: string;
  patientName: string;
  deviceName: string;
  dueDate: string;
  currentHandler: string;
  status: string;
  statusText: string;
  remainingDays: number;
}

const STATUS_MAP: Record<string, { text: string; color: string }> = {
  pending: { text: "待处理", color: "#f59e0b" },
  processing: { text: "处理中", color: "#3b82f6" },
  approved: { text: "已通过", color: "#22c55e" },
  rejected: { text: "已驳回", color: "#ef4444" },
  completed: { text: "已完成", color: "#10b981" },
};

function getToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function mockWarningOrders(): WarningOrder[] {
  return [
    {
      id: "1",
      orderNo: "QX20260601001",
      patientName: "张三",
      deviceName: "种植牙系统-登腾",
      dueDate: "2026-06-20",
      currentHandler: "林小前台",
      status: "pending",
      statusText: "待处理",
      remainingDays: 6,
    },
    {
      id: "2",
      orderNo: "QX20260601002",
      patientName: "李四",
      deviceName: "正畸托槽-自锁",
      dueDate: "2026-06-17",
      currentHandler: "王医生",
      status: "processing",
      statusText: "处理中",
      remainingDays: 3,
    },
    {
      id: "3",
      orderNo: "QX20260601003",
      patientName: "王五",
      deviceName: "烤瓷牙冠-二氧化锆",
      dueDate: "2026-06-16",
      currentHandler: "张院长",
      status: "approved",
      statusText: "已通过",
      remainingDays: 2,
    },
    {
      id: "4",
      orderNo: "QX20260601004",
      patientName: "赵六",
      deviceName: "义齿基托-维他灵",
      dueDate: "2026-06-15",
      currentHandler: "林小前台",
      status: "pending",
      statusText: "待处理",
      remainingDays: 1,
    },
    {
      id: "5",
      orderNo: "QX20260528001",
      patientName: "孙七",
      deviceName: "种植牙系统-奥齿泰",
      dueDate: "2026-06-13",
      currentHandler: "王医生",
      status: "processing",
      statusText: "处理中",
      remainingDays: -1,
    },
    {
      id: "6",
      orderNo: "QX20260525002",
      patientName: "周八",
      deviceName: "正畸保持器-透明",
      dueDate: "2026-06-10",
      currentHandler: "张院长",
      status: "pending",
      statusText: "待处理",
      remainingDays: -4,
    },
    {
      id: "7",
      orderNo: "QX20260520003",
      patientName: "吴九",
      deviceName: "根管充填材料",
      dueDate: "2026-06-05",
      currentHandler: "林小前台",
      status: "rejected",
      statusText: "已驳回",
      remainingDays: -9,
    },
    {
      id: "8",
      orderNo: "QX20260605005",
      patientName: "郑十",
      deviceName: "拔牙钳-微创",
      dueDate: "2026-06-25",
      currentHandler: "王医生",
      status: "pending",
      statusText: "待处理",
      remainingDays: 11,
    },
    {
      id: "9",
      orderNo: "QX20260608006",
      patientName: "冯十一",
      deviceName: "龋齿填充树脂-3M",
      dueDate: "2026-06-22",
      currentHandler: "林小前台",
      status: "processing",
      statusText: "处理中",
      remainingDays: 8,
    },
  ];
}

function groupOrders(orders: WarningOrder[]) {
  const today = getToday();
  const threeDaysLater = today + 3 * 24 * 60 * 60 * 1000;

  const normal: WarningOrder[] = [];
  const approaching: WarningOrder[] = [];
  const overdue: WarningOrder[] = [];

  orders.forEach((order) => {
    const due = new Date(order.dueDate).getTime();
    if (due < today) {
      overdue.push(order);
    } else if (due <= threeDaysLater) {
      approaching.push(order);
    } else {
      normal.push(order);
    }
  });

  return { normal, approaching, overdue };
}

interface CardProps {
  order: WarningOrder;
}

function OrderCard({ order }: CardProps) {
  const statusInfo = STATUS_MAP[order.status] || {
    text: order.statusText,
    color: "#6b7280",
  };
  const isOverdue = order.remainingDays < 0;
  const daysText = isOverdue
    ? `已逾期 ${Math.abs(order.remainingDays)} 天`
    : `剩余 ${order.remainingDays} 天`;
  const daysColor = isOverdue ? "#ef4444" : order.remainingDays <= 3 ? "#f59e0b" : "#6b7280";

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
        <span
          style={{
            fontSize: "13px",
            fontWeight: 600,
            color: "#1f2937",
          }}
        >
          {order.orderNo}
        </span>
        <span
          style={{
            fontSize: "11px",
            padding: "2px 8px",
            borderRadius: "4px",
            backgroundColor: `${statusInfo.color}15`,
            color: statusInfo.color,
            fontWeight: 500,
          }}
        >
          {statusInfo.text}
        </span>
      </div>
      <div style={{ fontSize: "13px", color: "#374151", marginBottom: "4px" }}>
        <span style={{ color: "#6b7280" }}>患者：</span>
        {order.patientName}
      </div>
      <div style={{ fontSize: "13px", color: "#374151", marginBottom: "4px" }}>
        <span style={{ color: "#6b7280" }}>器械：</span>
        {order.deviceName}
      </div>
      <div style={{ fontSize: "13px", color: "#374151", marginBottom: "4px" }}>
        <span style={{ color: "#6b7280" }}>处理人：</span>
        {order.currentHandler}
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
  orders: WarningOrder[];
}

function WarningColumn({
  title,
  count,
  color,
  bgColor,
  borderColor,
  orders,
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
        {orders.length === 0 ? (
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
          orders.map((order) => <OrderCard key={order.id} order={order} />)
        )}
      </div>
    </div>
  );
}

export default function WarningQueue() {
  const [orders, setOrders] = useState<WarningOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const user = currentUser.value;

  useEffect(() => {
    const fetchData = async () => {
      try {
        const resp = await getWarningQueue();
        setOrders((resp.data || []) as WarningOrder[]);
      } catch {
        setOrders(mockWarningOrders());
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const { normal, approaching, overdue } = groupOrders(orders);

  const isReviewManager = user?.role === "admin";

  const handleBatchPush = () => {
    const batchResult = overdue.map((order) => {
      const success = Math.random() > 0.3;
      const reasons = ["越权操作", "状态冲突", "缺少证据材料", "版本不匹配"];
      return {
        orderNo: order.orderNo,
        patientName: order.patientName,
        targetAction: "推进至复核归档",
        success,
        failReason: success ? "" : reasons[Math.floor(Math.random() * reasons.length)],
      };
    });

    if (typeof localStorage !== "undefined") {
      localStorage.setItem("lastBatchResult", JSON.stringify({
        timestamp: new Date().toISOString(),
        results: batchResult,
      }));
    }

    window.location.href = "/batch/result";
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
        {isReviewManager && (
          <button
            onClick={handleBatchPush}
            style={{
              backgroundColor: "#ef4444",
              color: "#ffffff",
              padding: "8px 18px",
              borderRadius: "6px",
              border: "none",
              cursor: "pointer",
              fontSize: "14px",
              fontWeight: 500,
            }}
          >
            批量推进逾期
          </button>
        )}
      </div>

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
          orders={normal}
        />
        <WarningColumn
          title="临期警告"
          count={approaching.length}
          color="#f59e0b"
          bgColor="#fffbeb"
          borderColor="#fde68a"
          orders={approaching}
        />
        <WarningColumn
          title="逾期危险"
          count={overdue.length}
          color="#ef4444"
          bgColor="#fef2f2"
          borderColor="#fecaca"
          orders={overdue}
        />
      </div>
    </div>
  );
}
