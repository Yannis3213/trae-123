import { OrderDetailResponse, STATUS_LABELS, STATUS_COLORS, OfflineLedger } from "../utils/types.ts";
import { formatDate, formatCurrency } from "../utils/api.ts";

interface OrderDetailProps {
  detail: OrderDetailResponse;
}

export default function OrderDetail({ detail }: OrderDetailProps) {
  const { order, items, overseas_info, customs_info, offline_ledger } = detail;

  return (
    <div class="space-y-6">
      <div class="bg-white rounded-lg shadow-sm p-6">
        <div class="flex justify-between items-start mb-6">
          <div>
            <h2 class="text-xl font-bold text-gray-900">补货计划单基本信息</h2>
            <p class="text-sm text-gray-500 mt-1">补货计划单号: {order.order_no}</p>
          </div>
          <span class={`px-3 py-1 text-sm font-medium rounded-full ${STATUS_COLORS[order.status]}`}>
            {STATUS_LABELS[order.status]}
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label class="block text-sm font-medium text-gray-500">批次号</label>
            <p class="mt-1 text-sm text-gray-900">{order.batch_no || "-"}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-500">来源</label>
            <p class="mt-1 text-sm text-gray-900">{order.source}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-500">海外仓</label>
            <p class="mt-1 text-sm text-gray-900">{order.overseas_warehouse}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-500">统一报关单号</label>
            <p class="mt-1 text-sm text-gray-900">{order.customs_declaration_no || "-"}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-500">总数量</label>
            <p class="mt-1 text-sm text-gray-900 font-medium">{order.total_quantity || 0}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-500">总金额</label>
            <p class="mt-1 text-sm text-gray-900 font-medium">{formatCurrency(order.total_amount)}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-500">创建时间</label>
            <p class="mt-1 text-sm text-gray-900">{formatDate(order.created_at)}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-500">提交时间</label>
            <p class="mt-1 text-sm text-gray-900">{formatDate(order.submitted_at)}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-500">审核时间</label>
            <p class="mt-1 text-sm text-gray-900">{formatDate(order.approved_at)}</p>
          </div>
          <div class="md:col-span-3">
            <label class="block text-sm font-medium text-gray-500">备注</label>
            <p class="mt-1 text-sm text-gray-900">{order.remarks || "-"}</p>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm p-6">
        <h3 class="text-lg font-semibold text-gray-900 mb-4">📦 补货明细</h3>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKU</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">商品名称</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">数量</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">单价</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">金额</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">币种</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">HS编码</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">备注</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              {items.map((item) => (
                <tr key={item.id}>
                  <td class="px-4 py-3 text-sm text-gray-900 font-mono">{item.sku}</td>
                  <td class="px-4 py-3 text-sm text-gray-900">{item.product_name}</td>
                  <td class="px-4 py-3 text-sm text-gray-900">{item.quantity}</td>
                  <td class="px-4 py-3 text-sm text-gray-900">{formatCurrency(item.unit_price)}</td>
                  <td class="px-4 py-3 text-sm text-gray-900 font-medium">{formatCurrency(item.amount)}</td>
                  <td class="px-4 py-3 text-sm text-gray-500">{item.currency || "USD"}</td>
                  <td class="px-4 py-3 text-sm text-gray-500 font-mono">{item.hs_code || "-"}</td>
                  <td class="px-4 py-3 text-sm text-gray-500">{item.remarks || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {overseas_info && (
        <div class="bg-white rounded-lg shadow-sm p-6">
          <h3 class="text-lg font-semibold text-gray-900 mb-4">🌍 海外仓补货信息</h3>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label class="block text-sm font-medium text-gray-500">仓库编码</label>
              <p class="mt-1 text-sm text-gray-900 font-mono">{overseas_info.warehouse_code}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">仓库名称</label>
              <p class="mt-1 text-sm text-gray-900">{overseas_info.warehouse_name}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">状态</label>
              <p class="mt-1 text-sm text-gray-900">{overseas_info.status || "pending"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">预计到货日期</label>
              <p class="mt-1 text-sm text-gray-900">{overseas_info.expected_delivery_date || "-"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">物流商</label>
              <p class="mt-1 text-sm text-gray-900">{overseas_info.logistics_provider || "-"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">运输方式</label>
              <p class="mt-1 text-sm text-gray-900">{overseas_info.shipping_method || "-"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">物流单号</label>
              <p class="mt-1 text-sm text-gray-900 font-mono">{overseas_info.tracking_no || "-"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">保险金额</label>
              <p class="mt-1 text-sm text-gray-900">{formatCurrency(overseas_info.insurance_amount)}</p>
            </div>
            {overseas_info.exception_reason && (
              <div class="md:col-span-3">
                <label class="block text-sm font-medium text-red-500">异常原因</label>
                <p class="mt-1 text-sm text-red-600 bg-red-50 p-3 rounded">{overseas_info.exception_reason}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {customs_info && (
        <div class="bg-white rounded-lg shadow-sm p-6">
          <h3 class="text-lg font-semibold text-gray-900 mb-4">📋 报关资料</h3>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label class="block text-sm font-medium text-gray-500">报关单号</label>
              <p class="mt-1 text-sm text-gray-900 font-mono">{customs_info.declaration_no || "-"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">报关行</label>
              <p class="mt-1 text-sm text-gray-900">{customs_info.customs_broker || "-"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">报关类型</label>
              <p class="mt-1 text-sm text-gray-900">{customs_info.declaration_type || "-"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">税费金额</label>
              <p class="mt-1 text-sm text-gray-900">{formatCurrency(customs_info.tax_amount)}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">关税金额</label>
              <p class="mt-1 text-sm text-gray-900">{formatCurrency(customs_info.duty_amount)}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">增值税金额</label>
              <p class="mt-1 text-sm text-gray-900">{formatCurrency(customs_info.vat_amount)}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">状态</label>
              <p class="mt-1 text-sm text-gray-900">{customs_info.status || "pending"}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">放行时间</label>
              <p class="mt-1 text-sm text-gray-900">{formatDate(customs_info.cleared_at)}</p>
            </div>
            {customs_info.documents && (
              <div>
                <label class="block text-sm font-medium text-gray-500">随附单证</label>
                <p class="mt-1 text-sm text-gray-900">{customs_info.documents}</p>
              </div>
            )}
            {customs_info.rejection_reason && (
              <div class="md:col-span-3">
                <label class="block text-sm font-medium text-red-500">退回原因</label>
                <p class="mt-1 text-sm text-red-600 bg-red-50 p-3 rounded">{customs_info.rejection_reason}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {offline_ledger && (
        <div class={`bg-white rounded-lg shadow-sm p-6 ${offline_ledger.is_duplicate ? "border-2 border-orange-300" : ""}`}>
          <h3 class="text-lg font-semibold text-gray-900 mb-4">
            📒 线下台账
            {offline_ledger.is_duplicate ? (
              <span class="ml-3 px-2 py-1 text-xs font-medium rounded-full bg-orange-100 text-orange-800">
                重复拦截
              </span>
            ) : null}
          </h3>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label class="block text-sm font-medium text-gray-500">台账批次号</label>
              <p class="mt-1 text-sm text-gray-900 font-mono">{offline_ledger.batch_no}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">来源</label>
              <p class="mt-1 text-sm text-gray-900">{offline_ledger.source}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-500">版本</label>
              <p class="mt-1 text-sm text-gray-900">v{offline_ledger.version}</p>
            </div>
            {offline_ledger.is_duplicate && offline_ledger.duplicate_order_no && (
              <div class="md:col-span-3">
                <label class="block text-sm font-medium text-orange-600">重复单号</label>
                <p class="mt-1 text-sm text-orange-700 bg-orange-50 p-3 rounded">
                  与补货计划单 <span class="font-mono font-bold">{offline_ledger.duplicate_order_no}</span> 重复，已自动拦截
                </p>
              </div>
            )}
            {offline_ledger.diff_data && (
              <div class="md:col-span-3">
                <label class="block text-sm font-medium text-gray-500">补正差异</label>
                <div class="mt-1 bg-yellow-50 border border-yellow-200 rounded p-3">
                  <pre class="text-xs text-gray-700 whitespace-pre-wrap">{offline_ledger.diff_data}</pre>
                </div>
              </div>
            )}
            {(offline_ledger.diff_amount > 0 || offline_ledger.diff_quantity > 0) && (
              <>
                <div>
                  <label class="block text-sm font-medium text-gray-500">差异金额</label>
                  <p class="mt-1 text-sm font-medium text-yellow-700">{formatCurrency(offline_ledger.diff_amount)}</p>
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-500">差异数量</label>
                  <p class="mt-1 text-sm font-medium text-yellow-700">{offline_ledger.diff_quantity}</p>
                </div>
              </>
            )}
            <div class="md:col-span-3">
              <label class="block text-sm font-medium text-gray-500">原始数据</label>
              <details class="mt-1">
                <summary class="text-sm text-primary-600 cursor-pointer hover:underline">展开查看</summary>
                <pre class="mt-2 bg-gray-50 border border-gray-200 rounded p-3 text-xs text-gray-600 whitespace-pre-wrap overflow-x-auto">{offline_ledger.original_data}</pre>
              </details>
            </div>
            {offline_ledger.current_data && (
              <div class="md:col-span-3">
                <label class="block text-sm font-medium text-gray-500">补正后数据</label>
                <details class="mt-1">
                  <summary class="text-sm text-primary-600 cursor-pointer hover:underline">展开查看</summary>
                  <pre class="mt-2 bg-green-50 border border-green-200 rounded p-3 text-xs text-gray-600 whitespace-pre-wrap overflow-x-auto">{offline_ledger.current_data}</pre>
                </details>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
