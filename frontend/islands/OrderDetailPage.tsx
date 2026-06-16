import { useState, useEffect } from "preact/hooks";
import { apiRequest } from "../utils/api.ts";
import { OrderDetailResponse, UserInfo, BatchImport } from "../utils/types.ts";
import OrderDetail from "../components/OrderDetail.tsx";
import AuditTrailList from "../components/AuditTrailList.tsx";
import OrderActions from "./OrderActions.tsx";

interface OrderDetailPageProps {
  orderId: number;
  user: UserInfo;
}

export default function OrderDetailPage({ orderId, user }: OrderDetailPageProps) {
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"detail" | "trails">("detail");

  useEffect(() => {
    loadDetail();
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

  if (loading) {
    return (
      <div class="flex items-center justify-center py-12">
        <div class="text-gray-500">加载中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
        {error}
        <button
          onClick={loadDetail}
          class="ml-4 text-sm underline hover:no-underline"
        >
          重试
        </button>
      </div>
    );
  }

  if (!detail) {
    return null;
  }

  return (
    <div>
      <div class="mb-6">
        <a
          href="javascript:history.back()"
          class="text-sm text-primary-600 hover:text-primary-800"
        >
          ← 返回列表
        </a>
        <h2 class="text-2xl font-bold text-gray-900 mt-2">
          补货计划单详情
        </h2>
        <p class="text-gray-500 mt-1">
          补货计划单号: {detail.order.order_no}
        </p>
      </div>

      <OrderActions
        order={detail.order}
        userRole={user.role}
        onSuccess={handleActionSuccess}
      />

      <div class="mb-6">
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
  );
}
