import {
  type LoaderFunctionArgs,
  type MetaFunction,
  json,
} from "@remix-run/node";
import { useLoaderData, Link } from "@remix-run/react";
import {
  API_BASE,
  SERVER_API_BASE,
  STATUS_LABELS,
  STATUS_COLORS,
  STAGE_LABELS,
  ABNORMAL_LABELS,
  ABNORMAL_COLORS,
} from "~/types";
import type { BatchImportResult, ProcessChangeOrder } from "~/types";

function getAbnormals(order: ProcessChangeOrder): string[] {
  const list: string[] = [];
  if (order.is_overdue) list.push("overdue");
  if (order.has_missing_materials) list.push("missing_materials");
  if (order.has_status_conflict) list.push("status_conflict");
  if (order.has_returned_correction) list.push("returned_correction");
  return list;
}

export const meta: MetaFunction<typeof loader> = ({ data }) => {
  if (!data?.result) {
    return [{ title: "批次详情 - 未找到" }];
  }
  return [{ title: `${data.result.batch.batch_no} - 批次详情` }];
};

export async function loader({ params }: LoaderFunctionArgs) {
  const res = await fetch(`${SERVER_API_BASE}/batches/${params.id}`, {
    headers: { "Content-Type": "application/json" },
  });
  const result: BatchImportResult | null = await res.json();
  return json({ result });
}

export default function BatchDetailPage() {
  const { result } = useLoaderData<typeof loader>();

  if (!result) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-500 mb-4">未找到该批次</p>
          <Link to="/batches" className="btn-primary">
            返回批次列表
          </Link>
        </div>
      </div>
    );
  }

  const { batch, statistics, failed_orders } = result;

  const statItems = [
    { label: "总数", value: statistics.total, color: "text-gray-900", bg: "bg-gray-50" },
    { label: "成功", value: statistics.success, color: "text-green-600", bg: "bg-green-50" },
    { label: "失败", value: statistics.fail, color: "text-red-600", bg: "bg-red-50" },
    { label: "待处理", value: statistics.pending, color: "text-yellow-600", bg: "bg-yellow-50" },
    { label: "已逾期", value: statistics.overdue, color: "text-orange-600", bg: "bg-orange-50" },
    { label: "缺材料", value: statistics.missing_materials, color: "text-orange-600", bg: "bg-orange-50" },
    { label: "状态冲突", value: statistics.status_conflict, color: "text-purple-600", bg: "bg-purple-50" },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link to="/batches" className="text-gray-500 hover:text-gray-700">
                ← 返回批次列表
              </Link>
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  {batch.batch_no}
                </h1>
                <p className="text-sm text-gray-500">
                  导入来源：{batch.import_source}
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-7 gap-4 mb-6">
          {statItems.map((item) => (
            <div key={item.label} className={`card p-4 ${item.bg}`}>
              <div className="text-sm text-gray-500">{item.label}</div>
              <div className={`text-2xl font-bold mt-1 ${item.color}`}>
                {item.value}
              </div>
            </div>
          ))}
        </div>

        <div className="card p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            批次基本信息
          </h2>
          <div className="grid grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-gray-500">批次号：</span>
              <span className="text-gray-900">{batch.batch_no}</span>
            </div>
            <div>
              <span className="text-gray-500">导入来源：</span>
              <span className="text-gray-900">{batch.import_source}</span>
            </div>
            <div>
              <span className="text-gray-500">导入时间：</span>
              <span className="text-gray-900">
                {new Date(batch.import_time).toLocaleString("zh-CN")}
              </span>
            </div>
            <div>
              <span className="text-gray-500">操作人：</span>
              <span className="text-gray-900">{batch.operator}</span>
            </div>
            <div>
              <span className="text-gray-500">总数：</span>
              <span className="text-gray-900">{batch.total_count}</span>
            </div>
            <div>
              <span className="text-gray-500">成功：</span>
              <span className="text-green-600 font-medium">{batch.success_count}</span>
            </div>
            <div>
              <span className="text-gray-500">失败：</span>
              <span className="text-red-600 font-medium">{batch.fail_count}</span>
            </div>
            <div>
              <span className="text-gray-500">备注：</span>
              <span className="text-gray-900">{batch.remark || "-"}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              失败/异常明细
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              共 {failed_orders.length} 条异常记录，统计结果从同一批明细汇总
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    变更单号
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    产品信息
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    状态
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    异常类型
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    申请人
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {failed_orders.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {order.order_no}
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {order.product_name}
                      </div>
                      <div className="text-xs text-gray-500">
                        {order.product_code}
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span
                        className={`badge ${STATUS_COLORS[order.status] || "bg-gray-100 text-gray-800"}`}
                      >
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1">
                        {getAbnormals(order).map((abn) => (
                          <span
                            key={abn}
                            className={`badge ${ABNORMAL_COLORS[abn] || "bg-gray-100 text-gray-800"}`}
                          >
                            {ABNORMAL_LABELS[abn] || abn}
                          </span>
                        ))}
                        {getAbnormals(order).length === 0 && (
                          <span className="text-gray-400 text-xs">无</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.applicant}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right text-sm">
                      <Link
                        to={`/orders/${order.id}`}
                        className="text-primary-600 hover:text-primary-900 font-medium"
                      >
                        查看详情
                      </Link>
                    </td>
                  </tr>
                ))}
                {failed_orders.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-gray-500"
                    >
                      该批次无异常记录
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
