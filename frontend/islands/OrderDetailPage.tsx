import { useState, useEffect } from "preact/hooks";
import {
  OrderDetailResponse,
  UserInfo,
  STATUS_LABELS,
  STATUS_COLORS,
  OrderStatus,
} from "../utils/types.ts";
import { apiRequest, formatCurrency, formatDate } from "../utils/api.ts";
import PageLayout from "../components/PageLayout.tsx";
import OrderDetail from "../components/OrderDetail.tsx";
import AuditTrailList from "../components/AuditTrailList.tsx";
import OrderActions from "./OrderActions.tsx";

interface OrderDetailPageProps {
  orderId: number;
}

export default function OrderDetailPage({ orderId }: OrderDetailPageProps) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"detail" | "trails">("detail");

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    const token = localStorage.getItem("token");

    if (!token || !userStr) {
      window.location.href = "/login";
      return;
    }

    try {
      const userData = JSON.parse(userStr);
      setUser(userData);
      loadDetail();
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
      return;
    }
  }, [orderId]);

  const loadDetail = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<OrderDetailResponse>(
        `/replenishment-orders/${orderId}`
      );

      if (response.code === 0 && response.data) {
        setDetail(response.data);
      } else {
        setError(response.message || "加载失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const handleActionSuccess = () => {
    loadDetail();
  };

  const handleLogout = (e: Event) => {
    e.preventDefault();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  if (!user) {
    return (
      <div class="min-h-screen bg-gray-50 flex items-center justify-center">
        <div class="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <PageLayout user={user} currentPage="orders-all" onLogout={handleLogout}>
      {loading ? (
        <div class="bg-white rounded-lg shadow-sm p-12 text-center text-gray-500">
          加载中...
        </div>
      ) : error ? (
        <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
          <button
            onClick={loadDetail}
            class="ml-4 text-sm underline hover:no-underline"
          >
            重试
          </button>
        </div>
      ) : detail ? (
        <div>
          <div class="mb-6">
            <a
              href="javascript:history.back()"
              class="text-sm text-primary-600 hover:text-primary-800"
            >
              ← 返回列表
            </a>
            <div class="flex items-center justify-between mt-2">
              <div>
                <h2 class="text-2xl font-bold text-gray-900">补货计划单详情</h2>
                <p class="text-gray-500 mt-1">
                  单号: {detail.order.order_no}
                  <span className="ml-4">
                    状态:
                    <span
                      className={`ml-2 px-2 py-1 text-xs font-medium rounded-full ${
                        STATUS_COLORS[detail.order.status as OrderStatus] ||
                        "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {STATUS_LABELS[detail.order.status as OrderStatus] ||
                        detail.order.status}
                    </span>
                  </span>
                </p>
              </div>
            </div>
          </div>

          <OrderActions
            order={detail.order}
            userRole={user.role}
            userId={user.id}
            onSuccess={handleActionSuccess}
          />

          <div class="mb-6 mt-6">
            <div class="border-b border-gray-200">
              <nav class="flex gap-8">
                <button
                  onClick={() => setActiveTab("detail")}
                  class={`py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === "detail"
                      ? "border-primary-500 text-primary-600"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  基本信息
                </button>
                <button
                  onClick={() => setActiveTab("trails")}
                  class={`py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === "trails"
                      ? "border-primary-500 text-primary-600"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  审计轨迹 ({detail.audit_trails.length})
                </button>
              </nav>
            </div>
          </div>

          {activeTab === "detail" && <OrderDetail detail={detail} />}
          {activeTab === "trails" && <AuditTrailList trails={detail.audit_trails} />}
        </div>
      ) : null}
    </PageLayout>
  );
}
