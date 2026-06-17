import { useState, useEffect } from "preact/hooks";
import { apiRequest } from "../utils/api.ts";
import {
  OrderDetailResponse,
  UserInfo,
  CreateOrderRequest,
  CreateOrderItemRequest,
  CreateOverseasInfoRequest,
  CreateCustomsInfoRequest,
  AuditTrailRequest,
  ROLE_LABELS,
  STATUS_LABELS,
} from "../utils/types.ts";
import PageLayout from "../components/PageLayout.tsx";

interface OrderCorrectPageProps {
  orderId: number;
}

export default function OrderCorrectPage({ orderId }: OrderCorrectPageProps) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const [orderNo, setOrderNo] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [source, setSource] = useState("");
  const [overseasWarehouse, setOverseasWarehouse] = useState("");
  const [customsDeclarationNo, setCustomsDeclarationNo] = useState("");
  const [remarks, setRemarks] = useState("");

  const [items, setItems] = useState<CreateOrderItemRequest[]>([]);
  const [warehouseCode, setWarehouseCode] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [logisticsProvider, setLogisticsProvider] = useState("");
  const [shippingMethod, setShippingMethod] = useState("");
  const [insuranceAmount, setInsuranceAmount] = useState("");

  const [declarationNo, setDeclarationNo] = useState("");
  const [customsBroker, setCustomsBroker] = useState("");
  const [declarationType, setDeclarationType] = useState("");
  const [documents, setDocuments] = useState("");

  const [evidence, setEvidence] = useState("");
  const [exceptionReason, setExceptionReason] = useState("");
  const [auditRemarks, setAuditRemarks] = useState("");

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    const token = localStorage.getItem("token");

    if (!token || !userStr) {
      window.location.href = "/login";
      return;
    }

    let userData: UserInfo;
    try {
      userData = JSON.parse(userStr);
      setUser(userData);
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
      return;
    }

    loadDetail(userData);
  }, [orderId]);

  const loadDetail = async (currentUser: UserInfo) => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<OrderDetailResponse>(
        `/replenishment-orders/${orderId}`
      );

      if (response.code === 0 && response.data) {
        const d = response.data;

        if (currentUser.role !== "clerk") {
          setError(`越权操作：当前角色为「${ROLE_LABELS[currentUser.role] || currentUser.role}」，只有补货计划登记员可以补正`);
          setLoading(false);
          return;
        }

        if (d.order.status !== "returned") {
          setError(`状态不符：当前补货计划单状态为「${STATUS_LABELS[d.order.status as any] || d.order.status}」，只有「已退回」状态才能补正`);
          setLoading(false);
          return;
        }

        if (d.order.created_by !== currentUser.id) {
          setError("越权操作：只能补正自己创建的补货计划单");
          setLoading(false);
          return;
        }

        setDetail(d);
        setOrderNo(d.order.order_no);
        setBatchNo(d.order.batch_no || "");
        setSource(d.order.source);
        setOverseasWarehouse(d.order.overseas_warehouse);
        setCustomsDeclarationNo(d.order.customs_declaration_no || "");
        setRemarks(d.order.remarks || "");

        setItems(
          d.items.map((i) => ({
            sku: i.sku,
            product_name: i.product_name,
            quantity: i.quantity,
            unit_price: i.unit_price,
            currency: i.currency,
            origin_country: i.origin_country,
            hs_code: i.hs_code,
            weight_per_unit: i.weight_per_unit,
            volume_per_unit: i.volume_per_unit,
            remarks: i.remarks,
          }))
        );

        if (d.overseas_info) {
          setWarehouseCode(d.overseas_info.warehouse_code);
          setWarehouseName(d.overseas_info.warehouse_name);
          setExpectedDeliveryDate(d.overseas_info.expected_delivery_date || "");
          setLogisticsProvider(d.overseas_info.logistics_provider || "");
          setShippingMethod(d.overseas_info.shipping_method || "");
          setInsuranceAmount(
            d.overseas_info.insurance_amount?.toString() || ""
          );
        }

        if (d.customs_info) {
          setDeclarationNo(d.customs_info.declaration_no || "");
          setCustomsBroker(d.customs_info.customs_broker || "");
          setDeclarationType(d.customs_info.declaration_type || "");
          setDocuments(d.customs_info.documents || "");
        }

        const lastReturnTrail = d.audit_trails.find(
          (t) => t.operation_type === "return"
        );
        if (lastReturnTrail && lastReturnTrail.exception_reason) {
          setExceptionReason(lastReturnTrail.exception_reason);
        }
      } else {
        setError(response.message || "加载失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const updateItem = (index: number, field: string, value: string) => {
    const newItems = [...items];
    (newItems[index] as any)[field] = value;
    setItems(newItems);
  };

  const addItem = () => {
    setItems([
      ...items,
      {
        sku: "",
        product_name: "",
        quantity: 1,
        unit_price: 0,
        currency: "USD",
        origin_country: "",
        hs_code: "",
        weight_per_unit: undefined,
        volume_per_unit: undefined,
        remarks: "",
      },
    ]);
  };

  const removeItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const orderItems = items.map((i) => ({
        ...i,
        quantity: parseInt(String(i.quantity)),
        unit_price: parseFloat(String(i.unit_price)),
      }));

      const overseasInfo: CreateOverseasInfoRequest | undefined =
        warehouseCode && warehouseName
          ? {
              warehouse_code: warehouseCode,
              warehouse_name: warehouseName,
              expected_delivery_date: expectedDeliveryDate || undefined,
              logistics_provider: logisticsProvider || undefined,
              shipping_method: shippingMethod || undefined,
              insurance_amount: insuranceAmount
                ? parseFloat(insuranceAmount)
                : undefined,
            }
          : undefined;

      const customsInfo: CreateCustomsInfoRequest | undefined =
        declarationNo || customsBroker
          ? {
              declaration_no: declarationNo || undefined,
              customs_broker: customsBroker || undefined,
              declaration_type: declarationType || undefined,
              documents: documents || undefined,
            }
          : undefined;

      const order: CreateOrderRequest = {
        order_no: orderNo,
        batch_no: batchNo || undefined,
        source,
        overseas_warehouse: overseasWarehouse,
        customs_declaration_no: customsDeclarationNo || undefined,
        remarks: remarks || undefined,
        items: orderItems,
        overseas_info: overseasInfo,
        customs_info: customsInfo,
      };

      const audit: AuditTrailRequest = {
        operation_type: "correct",
        evidence: evidence || undefined,
        exception_reason: exceptionReason || undefined,
        remarks: auditRemarks || undefined,
      };

      const response = await apiRequest(`/replenishment-orders/${orderId}/correct`, {
        method: "PUT",
        body: JSON.stringify({ order, audit }),
      });

      if (response.code === 0) {
        setSuccess(true);
        setTimeout(() => {
          window.location.href = `/orders/${orderId}`;
        }, 1500);
      } else {
        setError(response.message || "补正失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setSubmitting(false);
    }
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
    <PageLayout user={user} currentPage="orders-initiate" onLogout={handleLogout}>
      {loading ? (
        <div class="bg-white rounded-lg shadow-sm p-12 text-center text-gray-500">
          加载中...
        </div>
      ) : error && !detail ? (
        <div class="space-y-4">
          <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
            {error}
          </div>
          <a
            href={`/orders/${orderId}`}
            class="inline-block text-sm text-primary-600 hover:text-primary-800"
          >
            ← 返回详情
          </a>
        </div>
      ) : detail ? (
        <div>
          <div class="mb-6">
            <a href={`/orders/${orderId}`} class="text-sm text-primary-600 hover:text-primary-800">
              ← 返回详情
            </a>
            <div class="flex items-center justify-between mt-2">
              <div>
                <h2 class="text-2xl font-bold text-gray-900">补正补货计划单</h2>
                <p class="text-gray-500 mt-1">原单号: {detail.order.order_no}</p>
              </div>
              <div class="text-sm text-gray-500">
                当前角色：{ROLE_LABELS[user.role] || user.role}
                {detail.order.created_by === user.id ? (
                  <span class="ml-2 text-green-600">（创建人）</span>
                ) : (
                  <span class="ml-2 text-orange-600">（非创建人）</span>
                )}
              </div>
            </div>
          </div>

          {detail.offline_ledger && detail.offline_ledger.diff_data && (
            <div class="mb-6 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <p class="text-sm font-medium text-yellow-800">上一次补正差异</p>
              <pre class="mt-2 text-xs text-yellow-700 whitespace-pre-wrap">{detail.offline_ledger.diff_data}</pre>
              {(detail.offline_ledger.diff_amount > 0 || detail.offline_ledger.diff_quantity > 0) && (
                <p class="mt-2 text-xs text-yellow-700">
                  差异金额: ¥{detail.offline_ledger.diff_amount.toFixed(2)} / 差异数量: {detail.offline_ledger.diff_quantity}
                </p>
              )}
            </div>
          )}

          {detail.audit_trails.filter((t) => t.operation_type === "return").length > 0 && (
            <div class="mb-6 bg-orange-50 border border-orange-200 rounded-lg p-4">
              <p class="text-sm font-medium text-orange-800">退回原因</p>
              {detail.audit_trails
                .filter((t) => t.operation_type === "return")
                .map((t) => (
                  <div key={t.id} class="mt-2">
                    <p class="text-sm text-orange-700">{t.exception_reason || "无"}</p>
                    {t.remarks && <p class="text-xs text-orange-600 mt-1">备注: {t.remarks}</p>}
                  </div>
                ))}
            </div>
          )}

          {success && (
            <div class="mb-6 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg">
              补正成功！正在跳转...
            </div>
          )}

          {error && (
            <div class="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} class="space-y-6">
            <div class="bg-white rounded-lg shadow-sm p-6">
              <h3 class="text-lg font-semibold text-gray-900 mb-4">
                📋 基本信息
              </h3>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    补货计划单号 <span class="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={orderNo}
                    onInput={(e) => setOrderNo((e.target as HTMLInputElement).value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    批次号
                  </label>
                  <input
                    type="text"
                    value={batchNo}
                    onInput={(e) => setBatchNo((e.target as HTMLInputElement).value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    来源 <span class="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={source}
                    onInput={(e) => setSource((e.target as HTMLInputElement).value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    海外仓 <span class="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={overseasWarehouse}
                    onInput={(e) => setOverseasWarehouse((e.target as HTMLInputElement).value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    统一报关单号
                  </label>
                  <input
                    type="text"
                    value={customsDeclarationNo}
                    onInput={(e) => setCustomsDeclarationNo((e.target as HTMLInputElement).value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
                <div class="md:col-span-3">
                  <label class="block text-sm font-medium text-gray-700 mb-1">
                    备注
                  </label>
                  <textarea
                    value={remarks}
                    onInput={(e) => setRemarks((e.target as HTMLTextAreaElement).value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    rows={2}
                  />
                </div>
              </div>
            </div>

            <div class="bg-white rounded-lg shadow-sm p-6">
              <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-semibold text-gray-900">📦 补货明细</h3>
                <button
                  type="button"
                  onClick={addItem}
                  class="text-sm text-primary-600 hover:text-primary-800"
                >
                  + 添加明细
                </button>
              </div>
              {items.map((item, index) => (
                <div key={index} class="border-t border-gray-200 pt-4 mb-4">
                  <div class="flex justify-between items-center mb-3">
                    <span class="font-medium text-gray-700">明细 {index + 1}</span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        class="text-sm text-red-600 hover:text-red-800"
                      >
                        删除
                      </button>
                    )}
                  </div>
                  <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <label class="block text-xs font-medium text-gray-500 mb-1">SKU *</label>
                      <input type="text" value={item.sku} onInput={(e) => updateItem(index, "sku", (e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" required />
                    </div>
                    <div>
                      <label class="block text-xs font-medium text-gray-500 mb-1">商品名称 *</label>
                      <input type="text" value={item.product_name} onInput={(e) => updateItem(index, "product_name", (e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" required />
                    </div>
                    <div>
                      <label class="block text-xs font-medium text-gray-500 mb-1">数量 *</label>
                      <input type="number" value={item.quantity} onInput={(e) => updateItem(index, "quantity", (e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" min="1" required />
                    </div>
                    <div>
                      <label class="block text-xs font-medium text-gray-500 mb-1">单价 *</label>
                      <input type="number" value={item.unit_price} onInput={(e) => updateItem(index, "unit_price", (e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" min="0.01" step="0.01" required />
                    </div>
                    <div>
                      <label class="block text-xs font-medium text-gray-500 mb-1">币种</label>
                      <input type="text" value={item.currency || ""} onInput={(e) => updateItem(index, "currency", (e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                    </div>
                    <div>
                      <label class="block text-xs font-medium text-gray-500 mb-1">HS编码</label>
                      <input type="text" value={item.hs_code || ""} onInput={(e) => updateItem(index, "hs_code", (e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                    </div>
                    <div class="md:col-span-2">
                      <label class="block text-xs font-medium text-gray-500 mb-1">备注</label>
                      <input type="text" value={item.remarks || ""} onInput={(e) => updateItem(index, "remarks", (e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div class="bg-white rounded-lg shadow-sm p-6">
              <h3 class="text-lg font-semibold text-gray-900 mb-4">🌍 海外仓信息</h3>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">仓库编码</label>
                  <input type="text" value={warehouseCode} onInput={(e) => setWarehouseCode((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">仓库名称</label>
                  <input type="text" value={warehouseName} onInput={(e) => setWarehouseName((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">预计到货日期</label>
                  <input type="date" value={expectedDeliveryDate} onInput={(e) => setExpectedDeliveryDate((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">物流商</label>
                  <input type="text" value={logisticsProvider} onInput={(e) => setLogisticsProvider((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">运输方式</label>
                  <input type="text" value={shippingMethod} onInput={(e) => setShippingMethod((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">保险金额</label>
                  <input type="number" value={insuranceAmount} onInput={(e) => setInsuranceAmount((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" min="0" step="0.01" />
                </div>
              </div>
            </div>

            <div class="bg-white rounded-lg shadow-sm p-6">
              <h3 class="text-lg font-semibold text-gray-900 mb-4">📋 报关资料</h3>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">报关单号</label>
                  <input type="text" value={declarationNo} onInput={(e) => setDeclarationNo((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">报关行</label>
                  <input type="text" value={customsBroker} onInput={(e) => setCustomsBroker((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">报关类型</label>
                  <input type="text" value={declarationType} onInput={(e) => setDeclarationType((e.target as HTMLInputElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div class="md:col-span-2">
                  <label class="block text-sm font-medium text-gray-700 mb-1">随附单证</label>
                  <textarea value={documents} onInput={(e) => setDocuments((e.target as HTMLTextAreaElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" rows={2} />
                </div>
              </div>
            </div>

            <div class="bg-white rounded-lg shadow-sm p-6">
              <h3 class="text-lg font-semibold text-gray-900 mb-4">📝 审计信息</h3>
              <div class="space-y-4">
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">证据</label>
                  <textarea value={evidence} onInput={(e) => setEvidence((e.target as HTMLTextAreaElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" rows={2} placeholder="请输入相关证据描述" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">异常原因说明</label>
                  <textarea value={exceptionReason} onInput={(e) => setExceptionReason((e.target as HTMLTextAreaElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" rows={3} placeholder="请说明针对退回原因的补正说明" />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">备注</label>
                  <textarea value={auditRemarks} onInput={(e) => setAuditRemarks((e.target as HTMLTextAreaElement).value)} class="w-full px-3 py-2 border border-gray-300 rounded-lg" rows={2} placeholder="请输入备注信息" />
                </div>
              </div>
            </div>

            <div class="flex gap-4">
              <button
                type="button"
                onClick={() => window.history.back()}
                class="flex-1 py-3 px-4 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition font-medium"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting || success}
                class="flex-1 py-3 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition font-medium disabled:opacity-50"
              >
                {submitting ? "提交中..." : "确认补正并提交"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </PageLayout>
  );
}
