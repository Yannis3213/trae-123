// 导入审计详情 island（逐行结果，失败行/成功行跳转入口）
import { useEffect, useState } from "preact/hooks";
import {
  apiRequest,
  BatchImportFull,
  IMPORT_STATUS_COLORS,
} from "../utils/api.ts";
import AppLayout from "./AppLayout.tsx";
import ProtectedRoute from "./ProtectedRoute.tsx";

interface Props {
  importId: string;
}

export default function ImportDetailIsland({ importId }: Props) {
  const [data, setData] = useState<BatchImportFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "success" | "failed">("all");

  useEffect(() => {
    fetchData();
  }, [importId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await apiRequest<BatchImportFull>(`/api/imports/${importId}`);
      setData(res.data);
    } catch (err: any) {
      setError(err.message || "加载失败");
    } finally {
      setLoading(false);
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

  if (error || !data) {
    return (
      <ProtectedRoute>
        <AppLayout>
          <div className="flex items-center justify-center py-24">
            <div className="text-center">
              <div className="text-red-500 text-lg mb-4">❌ 加载失败</div>
              <p className="text-gray-500 mb-6">{error}</p>
              <a href="/imports" className="text-blue-600 hover:text-blue-800">
                ← 返回批量导入列表
              </a>
            </div>
          </div>
        </AppLayout>
      </ProtectedRoute>
    );
  }

  const filtered = data.details.filter((d) => {
    if (filter === "success") return d.success;
    if (filter === "failed") return !d.success;
    return true;
  });

  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="mb-6">
          <a href="/imports" className="text-sm text-gray-500 hover:text-gray-700">
            ← 返回批量导入列表
          </a>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-6">
          <div className="p-6 border-b border-gray-100">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h1 className="text-xl font-bold text-gray-900 flex items-center gap-3">
                  <span>📋</span>
                  <span className="font-mono">{data.batch_no}</span>
                </h1>
                <p className="text-sm text-gray-500 mt-1">
                  文件名：{data.file_name} · 导入人：{data.imported_by_name} ·{" "}
                  {new Date(data.imported_at).toLocaleString("zh-CN")}
                </p>
              </div>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${IMPORT_STATUS_COLORS[data.status] ||
                  "bg-gray-100 text-gray-700 border-gray-300"}`}
              >
                {data.status === "success"
                  ? "✓ 全部成功"
                  : data.status === "partial"
                  ? "部分成功"
                  : data.status === "failed"
                  ? "全部失败"
                  : data.status}
              </span>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-4 text-white">
              <div className="text-sm opacity-90">总计</div>
              <div className="text-2xl font-bold mt-1">{data.total_count}</div>
            </div>
            <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-4 text-white">
              <div className="text-sm opacity-90">成功</div>
              <div className="text-2xl font-bold mt-1">{data.success_count}</div>
            </div>
            <div className="bg-gradient-to-br from-red-500 to-red-600 rounded-xl p-4 text-white">
              <div className="text-sm opacity-90">失败</div>
              <div className="text-2xl font-bold mt-1">{data.failed_count}</div>
            </div>
            <div className="bg-gradient-to-br from-amber-500 to-amber-600 rounded-xl p-4 text-white">
              <div className="text-sm opacity-90">成功率</div>
              <div className="text-2xl font-bold mt-1">
                {data.total_count > 0
                  ? Math.round((data.success_count / data.total_count) * 100)
                  : 0}%
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="p-4 border-b border-gray-100 flex items-center gap-2">
            <span className="text-sm font-medium text-gray-700">筛选：</span>
            {[
              { v: "all", label: "全部" },
              { v: "success", label: "成功" },
              { v: "failed", label: "失败" },
            ].map((f) => (
              <button
                key={f.v}
                onClick={() => setFilter(f.v as any)}
                className={`px-3 py-1 rounded-lg text-sm font-medium transition ${
                  filter === f.v
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {f.label}
              </button>
            ))}
            <span className="ml-auto text-sm text-gray-500">
              共 {filtered.length} 条
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-20">
                    行号
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    退货入库单号
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-24">
                    状态
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    失败原因
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-44">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-gray-500">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  filtered.map((d) => (
                    <tr key={d.id} className="hover:bg-gray-50 transition">
                      <td className="px-4 py-3 text-sm text-gray-600 font-mono">
                        第 {d.row_number} 行
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-sm font-medium text-gray-900">
                          {d.order_no || (
                            <span className="text-red-500">（空）</span>
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {d.success ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 border border-green-300">
                            ✓ 成功
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 border border-red-300">
                            ✗ 失败
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {d.error_message ? (
                          <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg">
                            {d.error_message}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <a
                            href={`/imports/details/${d.id}`}
                            className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900 font-medium"
                          >
                            <span>🔍</span>
                            行详情
                          </a>
                          {d.order_id && (
                            <a
                              href={`/complaints/${d.order_id}`}
                              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 font-medium"
                            >
                              <span>📄</span>
                              单据详情
                            </a>
                          )}
                          {d.corrected_by_name && !d.success && (
                            <span className="text-xs text-emerald-600 font-medium mt-1">
                              ✓ 已补正
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}
