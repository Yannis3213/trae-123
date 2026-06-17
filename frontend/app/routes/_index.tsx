import { useState } from "react";
import {
  type LoaderFunctionArgs,
  type MetaFunction,
  json,
} from "@remix-run/node";
import { useLoaderData, useSearchParams, Link } from "@remix-run/react";
import { API_BASE, SERVER_API_BASE, STATUS_LABELS, STATUS_COLORS, ABNORMAL_LABELS, ABNORMAL_COLORS } from "~/types";
import type { ProcessChangeOrder, PaginatedResponse } from "~/types";

function getAbnormals(order: ProcessChangeOrder): string[] {
  const list: string[] = [];
  if (order.is_overdue) list.push("overdue");
  if (order.has_missing_materials) list.push("missing_materials");
  if (order.has_status_conflict) list.push("status_conflict");
  if (order.has_returned_correction) list.push("returned_correction");
  return list;
}

export const meta: MetaFunction = () => {
  return [
    { title: "工艺变更单列表 - 制造工厂批量导入校验系统" },
    { name: "description", content: "制造工厂批量导入后校验工艺变更单系统" },
  ];
};

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "";
  const keyword = url.searchParams.get("keyword") || "";
  const page = parseInt(url.searchParams.get("page") || "1", 10);
  const pageSize = parseInt(url.searchParams.get("pageSize") || "20", 10);

  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (keyword) params.set("keyword", keyword);
  params.set("page", page.toString());
  params.set("page_size", pageSize.toString());

  const res = await fetch(`${SERVER_API_BASE}/orders?${params.toString()}`, {
    headers: { "Content-Type": "application/json" },
  });
  const data: PaginatedResponse<ProcessChangeOrder> = await res.json();

  return json({ data, status, keyword, page, pageSize });
}

export default function Index() {
  const { data, status, keyword, page, pageSize } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchKeyword, setSearchKeyword] = useState(keyword);

  const totalPages = Math.ceil(data.total / pageSize);

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newParams = new URLSearchParams(searchParams);
    if (e.target.value) {
      newParams.set("status", e.target.value);
    } else {
      newParams.delete("status");
    }
    newParams.set("page", "1");
    setSearchParams(newParams);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const newParams = new URLSearchParams(searchParams);
    if (searchKeyword) {
      newParams.set("keyword", searchKeyword);
    } else {
      newParams.delete("keyword");
    }
    newParams.set("page", "1");
    setSearchParams(newParams);
  };

  const handlePageChange = (p: number) => {
    const newParams = new URLSearchParams(searchParams);
    newParams.set("page", p.toString());
    setSearchParams(newParams);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                制造工厂-批量导入后校验工艺变更单系统
              </h1>
              <p className="text-sm text-gray-500 mt-1">
                从工艺变更进入队列开始，追踪工艺变更单的列表刷新
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/batches" className="btn-secondary">
                批次管理
              </Link>
              <button className="btn-primary">
                批量导入
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="card p-4 mb-6">
          <div className="flex flex-wrap gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                状态筛选
              </label>
              <select
                value={status}
                onChange={handleStatusChange}
                className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="">全部状态</option>
                <option value="pending_review">待审核</option>
                <option value="review_passed">审核通过</option>
                <option value="synced">已同步</option>
              </select>
            </div>

            <div className="flex-1 min-w-64">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                搜索
              </label>
              <form onSubmit={handleSearch} className="flex gap-2">
                <input
                  type="text"
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  placeholder="搜索单号、产品名称、产品编码..."
                  className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-primary-500 focus:border-primary-500"
                />
                <button type="submit" className="btn-primary">
                  搜索
                </button>
              </form>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-6">
          <div className="card p-4">
            <div className="text-sm text-gray-500">总数</div>
            <div className="text-2xl font-bold text-gray-900 mt-1">{data.total}</div>
          </div>
          <div className="card p-4">
            <div className="text-sm text-gray-500">待审核</div>
            <div className="text-2xl font-bold text-yellow-600 mt-1">
              {data.list.filter((o) => o.status === "pending_review").length}
            </div>
          </div>
          <div className="card p-4">
            <div className="text-sm text-gray-500">已同步</div>
            <div className="text-2xl font-bold text-blue-600 mt-1">
              {data.list.filter((o) => o.status === "synced").length}
            </div>
          </div>
          <div className="card p-4">
            <div className="text-sm text-gray-500">异常</div>
            <div className="text-2xl font-bold text-red-600 mt-1">
              {data.list.filter(
                (o) => getAbnormals(o).length > 0
              ).length}
            </div>
          </div>
        </div>

        <div className="card overflow-hidden">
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
                    变更类型
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    状态
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    申请人
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    截止日期
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    异常标记
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {data.list.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {order.order_no}
                      </div>
                      <div className="text-xs text-gray-500">
                        来源：{order.import_source}
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{order.product_name}</div>
                      <div className="text-xs text-gray-500">{order.product_code}</div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.change_type}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span
                        className={`badge ${STATUS_COLORS[order.status] || "bg-gray-100 text-gray-800"}`}
                      >
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.applicant}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.due_time
                        ? new Date(order.due_time).toLocaleDateString("zh-CN")
                        : "-"}
                      {order.is_overdue && (
                        <span className="ml-2 text-red-600 text-xs font-medium">
                          已逾期
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="flex gap-1 flex-wrap">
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
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
              <div className="text-sm text-gray-700">
                共 {data.total} 条，第 {page} / {totalPages} 页
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page <= 1}
                  className="btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  上一页
                </button>
                <button
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page >= totalPages}
                  className="btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  下一页
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
