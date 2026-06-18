// 批量导入列表 island：上传 Excel、历史记录、模板下载
import { useEffect, useState } from "preact/hooks";
import {
  apiRequest,
  BatchImport,
  IMPORT_STATUS_COLORS,
} from "../utils/api.ts";
import AppLayout from "./AppLayout.tsx";
import ProtectedRoute from "./ProtectedRoute.tsx";

export default function ImportListIsland() {
  const [imports, setImports] = useState<BatchImport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState<BatchImport | null>(null);

  useEffect(() => {
    fetchList();
  }, []);

  const fetchList = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await apiRequest<BatchImport[]>("/api/imports/");
      setImports(res.data);
    } catch (err: any) {
      setError(err.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadError("");
    setUploadSuccess(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiRequest<any>("/api/imports/batch", {
        method: "POST",
        body: formData as any,
      });
      setUploadSuccess(res.data);
      fetchList();
    } catch (err: any) {
      setUploadError(err.message || "上传失败");
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <span>📥</span>
            批量导入
          </h1>
          <p className="text-gray-500 mt-1">批量导入退货入库单，查看审计结果</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6">
            {error}
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h2 className="font-semibold text-gray-900 flex items-center gap-2">
                <span>📤</span>
                上传 Excel 文件
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                支持 .xlsx 格式，列：退货入库单号、客户名称、产品名称、产品SKU、数量、退货原因、单据类型
              </p>
            </div>
            <label className="cursor-pointer">
              <input
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={handleFileUpload}
                disabled={uploading}
              />
              <span
                className={`inline-flex items-center px-5 py-2.5 rounded-lg font-medium text-sm transition ${
                  uploading
                    ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                    : "bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white shadow-sm"
                }`}
              >
                {uploading ? "上传中..." : "选择文件上传"}
              </span>
            </label>
          </div>

          {uploadError && (
            <div className="mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {uploadError}
            </div>
          )}
          {uploadSuccess && (
            <div className="mt-4 bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-green-800">✓ 导入完成</div>
                  <div className="text-sm text-green-700 mt-1">
                    批次号 {uploadSuccess.batch_no} · 成功 {uploadSuccess.success_count} / 失败 {uploadSuccess.failed_count} / 共 {uploadSuccess.total_count}
                  </div>
                </div>
                <a
                  href={`/imports/${uploadSuccess.id}`}
                  className="text-green-700 hover:text-green-900 font-medium text-sm"
                >
                  查看审计详情 →
                </a>
              </div>
            </div>
          )}

          <div className="mt-5 border-t border-gray-100 pt-5">
            <h3 className="text-sm font-medium text-gray-700 mb-2">📋 Excel 模板格式预览：</h3>
            <div className="overflow-x-auto">
              <table className="text-xs w-full border border-gray-200 rounded">
                <thead className="bg-gray-100">
                  <tr>
                    {[
                      "退货入库单号",
                      "客户名称",
                      "产品名称",
                      "产品SKU",
                      "数量",
                      "退货原因",
                      "单据类型",
                    ].map((h) => (
                      <th
                        key={h}
                        className="px-3 py-2 text-left font-medium text-gray-700 border-r border-gray-200"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="text-gray-600">
                    <td className="px-3 py-2 border-r border-gray-100 font-mono">RT20260601001</td>
                    <td className="px-3 py-2 border-r border-gray-100">北京电商客户A</td>
                    <td className="px-3 py-2 border-r border-gray-100">智能保温杯</td>
                    <td className="px-3 py-2 border-r border-gray-100 font-mono">SKU-BW-001</td>
                    <td className="px-3 py-2 border-r border-gray-100">10</td>
                    <td className="px-3 py-2 border-r border-gray-100">外观瑕疵</td>
                    <td className="px-3 py-2">正常</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-5 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">历史导入记录</h2>
          </div>
          {loading ? (
            <div className="py-16 text-center text-gray-500">加载中...</div>
          ) : imports.length === 0 ? (
            <div className="py-16 text-center text-gray-500">暂无导入记录</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      批次号
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      文件名
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-40">
                      导入状态
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-32">
                      成功/失败/总数
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-32">
                      导入人
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-24">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {imports.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50 transition">
                      <td className="px-4 py-3">
                        <span className="font-mono text-sm font-medium text-gray-900">
                          {item.batch_no}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">{item.file_name}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            IMPORT_STATUS_COLORS[item.status] ||
                            "bg-gray-100 text-gray-700 border-gray-300"
                          }`}
                        >
                          {item.status === "success"
                            ? "✓ 全部成功"
                            : item.status === "partial"
                            ? "部分成功"
                            : item.status === "failed"
                            ? "全部失败"
                            : item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <span className="text-green-600 font-medium">{item.success_count}</span>
                        <span className="text-gray-400"> / </span>
                        <span className="text-red-600 font-medium">{item.failed_count}</span>
                        <span className="text-gray-400"> / </span>
                        <span className="text-gray-700">{item.total_count}</span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">
                        {item.imported_by_name}
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={`/imports/${item.id}`}
                          className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                        >
                          详情 →
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}
