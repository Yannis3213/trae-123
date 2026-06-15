import { createLazyFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { batchApi, receivablesApi } from "~/lib/api";
import { useAuthStore } from "~/lib/store";
import { useState, useEffect } from "react";
import type { BatchImportItem } from "~/lib/types";

function BatchResults() {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isClient, setIsClient] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importJson, setImportJson] = useState("");
  const [fileName, setFileName] = useState("");

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !user) {
      navigate({ to: "/login" });
    }
  }, [user, isClient, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ["batchResults", { page, pageSize }],
    queryFn: () =>
      batchApi.results({
        page,
        page_size: pageSize,
      }),
    enabled: isClient && !!user,
  });

  const importMutation = useMutation({
    mutationFn: (data: { items: BatchImportItem[]; file_name: string }) =>
      batchApi.import(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batchResults"] });
      queryClient.invalidateQueries({ queryKey: ["receivables"] });
      queryClient.invalidateQueries({ queryKey: ["statistics"] });
      setShowImportModal(false);
      setImportJson("");
    },
  });

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const totalPages = Math.ceil((data?.total || 0) / pageSize);

  const canImport = user?.role === "registrar";

  const handleImport = () => {
    try {
      const items = JSON.parse(importJson);
      if (!Array.isArray(items)) {
        alert("请输入有效的JSON数组");
        return;
      }
      importMutation.mutate({
        items,
        file_name: fileName || "manual_import.json",
      });
    } catch (e) {
      alert("JSON格式错误，请检查");
    }
  };

  const loadSampleData = () => {
    const sample = [
      {
        customer_name: "示例客户A有限公司",
        customer_id: "CUST-DEMO-001",
        amount: 500000,
        due_date: "2026-12-31",
        contract_no: "HT-DEMO-001",
        invoice_no: "FP-DEMO-001",
        receivable_type: "应收账款",
        business_unit: "供应链金融一部",
        remark: "示例导入数据",
      },
      {
        customer_name: "示例客户B有限公司",
        customer_id: "CUST-DEMO-002",
        amount: 0,
        due_date: "",
        contract_no: "HT-DEMO-002",
        receivable_type: "应收票据",
      },
    ];
    setImportJson(JSON.stringify(sample, null, 2));
    setFileName("demo_import.json");
  };

  if (!isClient || !user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-800">批量导入结果</h1>
        {canImport && (
          <button
            className="btn btn-primary"
            onClick={() => setShowImportModal(true)}
          >
            + 批量导入
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        <table className="table">
          <thead>
            <tr>
              <th>批次号</th>
              <th>文件名</th>
              <th>操作人</th>
              <th>导入时间</th>
              <th>总数</th>
              <th>成功</th>
              <th>失败</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((batch) => (
              <tr key={batch.id}>
                <td className="font-mono">{batch.batch_no}</td>
                <td>{batch.file_name}</td>
                <td>{batch.operator_name}</td>
                <td>{formatDate(batch.created_at)}</td>
                <td>{batch.total_count}</td>
                <td className="text-green-600 font-medium">
                  {batch.success_count}
                </td>
                <td className="text-red-600 font-medium">
                  {batch.fail_count}
                </td>
                <td>
                  <button
                    className="text-primary-600 hover:text-primary-800 text-sm"
                    onClick={() =>
                      navigate({
                        to: "/batch/$id",
                        params: { id: batch.id },
                      })
                    }
                  >
                    查看详情
                  </button>
                </td>
              </tr>
            ))}
            {isLoading && (
              <tr>
                <td colSpan={8} className="text-center py-8 text-gray-400">
                  加载中...
                </td>
              </tr>
            )}
            {!isLoading && (!data || data.items.length === 0) && (
              <tr>
                <td colSpan={8} className="text-center py-8 text-gray-400">
                  暂无批量导入记录
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="flex justify-between items-center p-4 border-t border-gray-200">
          <div className="text-sm text-gray-500">
            共 {data?.total || 0} 条，第 {page} / {totalPages || 1} 页
          </div>
          <div className="flex space-x-2">
            <button
              className="btn btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              上一页
            </button>
            <button
              className="btn btn-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              下一页
            </button>
          </div>
        </div>
      </div>

      {showImportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="card p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-semibold mb-4">批量导入应收确权单</h2>

            <div className="mb-4">
              <label className="label">文件名</label>
              <input
                type="text"
                className="input"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="请输入文件名"
              />
            </div>

            <div className="mb-4">
              <div className="flex justify-between items-center mb-1">
                <label className="label mb-0">导入数据 (JSON格式)</label>
                <button
                  className="text-sm text-primary-600 hover:text-primary-700"
                  onClick={loadSampleData}
                  type="button"
                >
                  加载示例数据
                </button>
              </div>
              <textarea
                className="input font-mono text-sm"
                rows={12}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder='[{"customer_name": "客户名称", "amount": 100000, "due_date": "2026-12-31", ...}]'
              />
              <p className="text-xs text-gray-500 mt-1">
                支持字段：customer_name, customer_id, amount, due_date,
                contract_no, invoice_no, receivable_type, business_unit,
                remark
              </p>
            </div>

            <div className="flex justify-end space-x-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowImportModal(false)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleImport}
                disabled={importMutation.isPending}
              >
                {importMutation.isPending ? "导入中..." : "确认导入"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const Route = createLazyFileRoute('/batch')({
  component: BatchResults,
})
