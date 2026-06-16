import { useState } from "preact/hooks";
import { apiUpload } from "../utils/api.ts";
import { BatchImportResult } from "../utils/types.ts";

interface BatchImportFormProps {
  onSuccess: (result: BatchImportResult) => void;
}

export default function BatchImportForm({ onSuccess }: BatchImportFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("批量导入");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!file) {
      setError("请选择要上传的文件");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("source", source);

      const response = await apiUpload<BatchImportResult>(
        "/replenishment-orders/batch-import",
        formData
      );

      if (response.code === 0 && response.data) {
        onSuccess(response.data);
        setFile(null);
        setSource("批量导入");
      } else {
        setError(response.message || "导入失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="bg-white rounded-lg shadow-sm p-6 mb-6">
      <h3 class="text-lg font-semibold text-gray-900 mb-4">📤 批量导入补货计划单</h3>
      
      {error && (
        <div class="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">
              数据来源
            </label>
            <input
              type="text"
              value={source}
              onInput={(e) => setSource((e.target as HTMLInputElement).value)}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="请输入数据来源"
            />
          </div>
          <div class="md:col-span-2">
            <label class="block text-sm font-medium text-gray-700 mb-1">
              选择文件 (.csv, .xlsx)
            </label>
            <div class="flex gap-3">
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={(e) => {
                  const files = (e.target as HTMLInputElement).files;
                  if (files && files.length > 0) {
                    setFile(files[0]);
                  }
                }}
                class="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:text-sm file:font-medium file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
              />
              <button
                type="submit"
                disabled={loading || !file}
                class="px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "导入中..." : "开始导入"}
              </button>
            </div>
            {file && (
              <p class="mt-1 text-sm text-gray-500">
                已选择: {file.name} ({(file.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>
        </div>

        <div class="text-sm text-gray-500 bg-blue-50 p-3 rounded-lg">
          <p class="font-medium text-blue-700 mb-1">📋 导入模板字段说明：</p>
          <p>必填字段：补货计划单号、来源、海外仓、SKU、商品名称、数量、单价</p>
          <p>可选字段：批次号、统一报关单号、币种、原产国、HS编码、单重、单体体积、备注、仓库编码、仓库名称、预计到货日期、物流商、运输方式、保险金额、报关单号、报关行、报关类型、随附单证</p>
        </div>
      </form>
    </div>
  );
}
