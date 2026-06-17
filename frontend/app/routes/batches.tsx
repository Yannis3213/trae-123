import {
  type LoaderFunctionArgs,
  type MetaFunction,
  json,
} from "@remix-run/node";
import { useLoaderData, Link } from "@remix-run/react";
import { API_BASE, SERVER_API_BASE } from "~/types";
import type { Batch } from "~/types";

export const meta: MetaFunction = () => {
  return [
    { title: "批次管理 - 制造工厂批量导入校验系统" },
  ];
};

export async function loader() {
  const res = await fetch(`${SERVER_API_BASE}/batches`, {
    headers: { "Content-Type": "application/json" },
  });
  const batches: Batch[] = await res.json();
  return json({ batches });
}

const BATCH_STATUS_COLORS: Record<string, string> = {
  completed: "bg-green-100 text-green-800",
  processing: "bg-blue-100 text-blue-800",
  failed: "bg-red-100 text-red-800",
};

const BATCH_STATUS_LABELS: Record<string, string> = {
  completed: "已完成",
  processing: "处理中",
  failed: "失败",
};

export default function BatchesPage() {
  const { batches } = useLoaderData<typeof loader>();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link to="/" className="text-gray-500 hover:text-gray-700">
                ← 返回列表
              </Link>
              <div>
                <h1 className="text-xl font-bold text-gray-900">批次管理</h1>
                <p className="text-sm text-gray-500">
                  查看批量导入的批次信息和处理结果
                </p>
              </div>
            </div>
            <button className="btn-primary">新建批量导入</button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    批次号
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    导入来源
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    导入时间
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作人
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    总数
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    成功
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    失败
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    状态
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {batches.map((batch) => (
                  <tr key={batch.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {batch.batch_no}
                      </div>
                      {batch.remark && (
                        <div className="text-xs text-gray-500">{batch.remark}</div>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {batch.import_source}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(batch.import_time).toLocaleString("zh-CN")}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      {batch.operator}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900 text-center">
                      {batch.total_count}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-green-600 text-center font-medium">
                      {batch.success_count}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-red-600 text-center font-medium">
                      {batch.fail_count}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span
                        className={`badge ${BATCH_STATUS_COLORS[batch.status] || "bg-gray-100 text-gray-800"}`}
                      >
                        {BATCH_STATUS_LABELS[batch.status] || batch.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right text-sm">
                      <Link
                        to={`/batch/${batch.id}`}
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
        </div>
      </main>
    </div>
  );
}
