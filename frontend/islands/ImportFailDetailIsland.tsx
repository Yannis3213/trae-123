// 失败行详情 island（原始数据、失败原因、补正单据、补正创建表单）
import { useEffect, useState } from "preact/hooks";
import {
  apiRequest,
  ImportDetailFull,
  TYPE_COLORS,
} from "../utils/api.ts";
import { getCurrentUser } from "../utils/auth.ts";
import AppLayout from "./AppLayout.tsx";
import ProtectedRoute from "./ProtectedRoute.tsx";

interface Props {
  detailId: string;
}

export default function ImportFailDetailIsland({ detailId }: Props) {
  const [detail, setDetail] = useState<ImportDetailFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const user = getCurrentUser();

  const [showCorrectForm, setShowCorrectForm] = useState(false);
  const [correctData, setCorrectData] = useState({
    new_order_no: "",
    customer_name: "",
    product_name: "",
    product_sku: "",
    quantity: "",
    return_reason: "",
    order_type: "退回补正",
    comment: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    fetchDetail();
  }, [detailId]);

  const fetchDetail = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await apiRequest<ImportDetailFull>(`/api/imports/details/${detailId}`);
      setDetail(res.data);
      if (res.data) {
        setCorrectData((prev) => ({
          ...prev,
          customer_name: res.data.customer_name || "",
          product_name: res.data.product_name || "",
          product_sku: res.data.product_sku || "",
          quantity: res.data.quantity?.toString() || "",
          return_reason: res.data.return_reason || "",
          order_type: res.data.order_type || "退回补正",
        }));
      }
    } catch (err: any) {
      setError(err.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  const handleCorrect = async (e: Event) => {
    e.preventDefault();
    if (!detail) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      const res = await apiRequest<any>(`/api/imports/details/${detail.id}/correct`, {
        method: "POST",
        body: JSON.stringify({
          new_order_no: correctData.new_order_no,
          customer_name: correctData.customer_name || undefined,
          product_name: correctData.product_name || undefined,
          product_sku: correctData.product_sku || undefined,
          quantity: parseInt(correctData.quantity) || undefined,
          return_reason: correctData.return_reason || undefined,
          order_type: correctData.order_type || undefined,
          comment: correctData.comment || undefined,
        }),
      });
      window.location.href = `/complaints/${res.data.order_id}`;
    } catch (err: any) {
      setSubmitError(err.message || "补正创建失败");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <AppLayout>
          <div className="flex items-center justify-center py-24">
            <div className="text-gray-500">加载中...</div>
          </div>
        </AppLayout>
      </ProtectedRoute>
    );
  }

  if (error || !detail) {
    return (
      <ProtectedRoute>
        <AppLayout>
          <div className="flex items-center justify-center py-24">
            <div className="text-center">
              <div className="text-red-500 text-lg mb-4">❌ 加载失败</div>
              <p className="text-gray-500 mb-6">{error || "数据不存在"}</p>
              <a href="/imports" className="text-blue-600 hover:text-blue-800">
                ← 返回批量导入列表
              </a>
            </div>
          </div>
        </AppLayout>
      </ProtectedRoute>
    );
  }

  const isKeeper = user?.role === "库管员";
  const hasCorrected = detail.corrected_orders.length > 0;

  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="mb-6">
          <a
            href={`/imports/${detail.batch_import_id}`}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            ← 返回导入审计详情
          </a>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-6">
          <div className="p-6 border-b border-gray-100">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h1 className="text-xl font-bold text-gray-900 flex items-center gap-3">
                  <span>📋</span>
                  导入明细详情
                </h1>
                <p className="text-sm text-gray-500 mt-1">
                  批次：<span className="font-mono">{detail.batch_no}</span>
                  &nbsp;·&nbsp;
                  第 {detail.row_number} 行
                </p>
              </div>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                  detail.success
                    ? "bg-green-100 text-green-800 border border-green-300"
                    : "bg-red-100 text-red-800 border border-red-300"
                }`}
              >
                {detail.success ? "✓ 导入成功" : "✗ 导入失败"}
              </span>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <span>📝</span>
                原始数据
              </h3>
              <div className="bg-gray-50 rounded-lg p-4 space-y-3 text-sm">
                {[
                  ["退货入库单号", detail.order_no, true],
                  ["客户名称", detail.customer_name, false],
                  ["产品名称", detail.product_name, false],
                  ["产品SKU", detail.product_sku, false],
                  [
                    "数量",
                    detail.quantity !== null && detail.quantity !== undefined
                      ? detail.quantity
                      : null,
                    false,
                  ],
                  ["退货原因", detail.return_reason, false],
                  ["单据类型", detail.order_type, false],
                ].map(([k, v, isOrderNo]) => (
                  <div key={k as string} className="flex justify-between">
                    <span className="text-gray-500">{k}</span>
                    <span className="font-medium">
                      {v ||
                        (isOrderNo ? (
                          <span className="text-red-500">（空）</span>
                        ) : (
                          <span className="text-red-400">（空）</span>
                        ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <span>⚠️</span>
                失败原因
              </h3>
              {detail.error_message ? (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <p className="text-red-700 text-sm whitespace-pre-wrap">
                    {detail.error_message}
                  </p>
                </div>
              ) : (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-green-700 text-sm">该行导入成功，无失败原因</p>
                </div>
              )}

              {detail.corrected_by_name && (
                <div className="mt-4 bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                  <h4 className="font-medium text-emerald-800 mb-2 flex items-center gap-2">
                    <span>✓</span>
                    已补正
                  </h4>
                  <div className="text-sm text-emerald-700 space-y-1">
                    <p>补正人：{detail.corrected_by_name}</p>
                    <p>
                      补正时间：
                      {detail.corrected_at
                        ? new Date(detail.corrected_at).toLocaleString("zh-CN")
                        : "—"}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {hasCorrected && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-6">
            <div className="p-6 border-b border-gray-100">
              <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                <span>🔗</span>
                补正创建的单据
                <span className="text-xs text-gray-500 font-normal">
                  （共 {detail.corrected_orders.length} 条）
                </span>
              </h3>
            </div>
            <div className="p-6">
              <div className="space-y-3">
                {detail.corrected_orders.map((order) => (
                  <a
                    key={order.id}
                    href={`/complaints/${order.id}`}
                    className="flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 rounded-lg transition"
                  >
                    <div>
                      <p className="font-mono font-medium text-gray-900">
                        {order.order_no}
                      </p>
                      <p className="text-sm text-gray-500 mt-1">
                        创建时间：
                        {new Date(order.created_at).toLocaleString("zh-CN")}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          (TYPE_COLORS as any)[order.order_type] ||
                          "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {order.order_type}
                      </span>
                      <span className="text-blue-600 text-sm font-medium">
                        查看 →
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {!detail.success && isKeeper && !hasCorrected && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-6">
            <div className="p-6 border-b border-gray-100">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                  <span>🔧</span>
                  补正创建退货单
                </h3>
                {!showCorrectForm && (
                  <button
                    onClick={() => setShowCorrectForm(true)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition"
                  >
                    开始补正
                  </button>
                )}
              </div>
            </div>
            {showCorrectForm && (
              <form onSubmit={handleCorrect} className="p-6">
                {submitError && (
                  <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                    {submitError}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      新的退货入库单号 <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={correctData.new_order_no}
                      onInput={(e) =>
                        setCorrectData({
                          ...correctData,
                          new_order_no: (e.target as HTMLInputElement).value,
                        })
                      }
                      placeholder="如：RT20260601007"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      客户名称
                    </label>
                    <input
                      type="text"
                      value={correctData.customer_name}
                      onInput={(e) =>
                        setCorrectData({
                          ...correctData,
                          customer_name: (e.target as HTMLInputElement).value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      产品名称
                    </label>
                    <input
                      type="text"
                      value={correctData.product_name}
                      onInput={(e) =>
                        setCorrectData({
                          ...correctData,
                          product_name: (e.target as HTMLInputElement).value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      产品SKU
                    </label>
                    <input
                      type="text"
                      value={correctData.product_sku}
                      onInput={(e) =>
                        setCorrectData({
                          ...correctData,
                          product_sku: (e.target as HTMLInputElement).value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      数量
                    </label>
                    <input
                      type="number"
                      value={correctData.quantity}
                      onInput={(e) =>
                        setCorrectData({
                          ...correctData,
                          quantity: (e.target as HTMLInputElement).value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      min="1"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      单据类型
                    </label>
                    <select
                      value={correctData.order_type}
                      onInput={(e) =>
                        setCorrectData({
                          ...correctData,
                          order_type: (e.target as HTMLSelectElement).value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="正常">正常</option>
                      <option value="缺材料">缺材料</option>
                      <option value="逾期">逾期</option>
                      <option value="退回补正">退回补正</option>
                      <option value="状态冲突">状态冲突</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      退货原因
                    </label>
                    <input
                      type="text"
                      value={correctData.return_reason}
                      onInput={(e) =>
                        setCorrectData({
                          ...correctData,
                          return_reason: (e.target as HTMLInputElement).value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      备注
                    </label>
                    <textarea
                      value={correctData.comment}
                      onInput={(e) =>
                        setCorrectData({
                          ...correctData,
                          comment: (e.target as HTMLTextAreaElement).value,
                        })
                      }
                      rows={2}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="可选：补正说明..."
                    />
                  </div>
                </div>
                <div className="flex gap-3 mt-6">
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`px-6 py-2 rounded-lg font-medium transition ${
                      submitting
                        ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                        : "bg-blue-600 hover:bg-blue-700 text-white"
                    }`}
                  >
                    {submitting ? "创建中..." : "确认补正创建"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCorrectForm(false)}
                    className="px-6 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition"
                  >
                    取消
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {detail.success && detail.order_id && (
          <div className="text-center">
            <a
              href={`/complaints/${detail.order_id}`}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition"
            >
              <span>📄</span>
              查看对应的退货入库单详情
            </a>
          </div>
        )}
      </AppLayout>
    </ProtectedRoute>
  );
}
