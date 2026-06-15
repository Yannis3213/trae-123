import { createLazyFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { batchApi } from "~/lib/api";
import { useAuthStore } from "~/lib/store";
import { useState, useEffect } from "react";

function BatchDetail() {
  const { id } = useParams({ from: "/batch/$id" });
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const [isClient, setIsClient] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !user) {
      navigate({ to: "/login" });
    }
  }, [user, isClient, navigate]);

  const { data: batchInfo } = useQuery({
    queryKey: ["batchInfo", id],
    queryFn: async () => {
      const results = await batchApi.results({ page: 1, page_size: 100 });
      return results.items.find((item) => item.id === id);
    },
    enabled: isClient && !!user && !!id,
  });

  const { data: items, isLoading } = useQuery({
    queryKey: ["batchDetail", id, page, pageSize, statusFilter],
    queryFn: () =>
      batchApi.detail(id, {
        page,
        page_size: pageSize,
        status: statusFilter || undefined,
      }),
    enabled: isClient && !!user && !!id,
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

  const getStatusBadgeClass = (s: string) => {
    switch (s) {
      case "success":
        return "badge badge-completed";
      case "fail":
        return "badge badge-pending";
      default:
        return "badge";
    }
  };

  const totalPages = Math.ceil((items?.total || 0) / pageSize);

  if (!isClient || !user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <button
          className="text-gray-500 hover:text-gray-700"
          onClick={() => navigate({ to: "/batch" })}
        >
          ← 返回列表
        </button>
        <h1 className="text-2xl font-bold text-gray-800">
          批次详情 - {batchInfo?.batch_no || id}
        </h1>
      </div>

      {batchInfo && (
        <div className="card p-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <div className="text-gray-500 text-sm">文件名</div>
              <div className="text-gray-700 font-medium mt-1">
                {batchInfo.file_name}
              </div>
            </div>
            <div>
              <div className="text-gray-500 text-sm">操作人</div>
              <div className="text-gray-700 font-medium mt-1">
                {batchInfo.operator_name}
              </div>
            </div>
            <div>
              <div className="text-gray-500 text-sm">导入时间</div>
              <div className="text-gray-700 font-medium mt-1">
                {formatDate(batchInfo.created_at)}
              </div>
            </div>
            <div>
              <div className="text-gray-500 text-sm">导入统计</div>
              <div className="mt-1 flex space-x-3">
                <span className="text-green-600 font-medium">
                  成功 {batchInfo.success_count}
                </span>
                <span className="text-red-600 font-medium">
                  失败 {batchInfo.fail_count}
                </span>
                <span className="text-gray-500">
                  共 {batchInfo.total_count}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card p-4">
        <div className="flex items-center space-x-4">
          <span className="text-sm text-gray-600">筛选：</span>
          <button
            className={`btn ${
              statusFilter === "" ? "btn-primary" : "btn-secondary"
            }`}
            onClick={() => {
              setStatusFilter("");
              setPage(1);
            }}
          >
            全部
          </button>
          <button
            className={`btn ${
              statusFilter === "success" ? "btn-primary" : "btn-secondary"
            }`}
            onClick={() => {
              setStatusFilter("success");
              setPage(1);
            }}
          >
            成功
          </button>
          <button
            className={`btn ${
              statusFilter === "fail" ? "btn-primary" : "btn-secondary"
            }`}
            onClick={() => {
              setStatusFilter("fail");
              setPage(1);
            }}
          >
            失败
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="table">
          <thead>
            <tr>
              <th>行号</th>
              <th>状态</th>
              <th>原始数据</th>
              <th>错误信息</th>
              <th>生成单号</th>
            </tr>
          </thead>
          <tbody>
            {items?.items.map((item) => (
              <tr
                key={item.id}
                className={item.receivable_id ? "cursor-pointer hover:bg-primary-50" : ""}
                onClick={() => {
                  if (item.receivable_id) {
                    navigate({
                      to: "/receivables/$id",
                      params: { id: item.receivable_id! },
                    });
                  }
                }}
              >
                <td>第 {item.row_index} 行</td>
                <td>
                  <span className={getStatusBadgeClass(item.status)}>
                    {item.status === "success" ? "成功" : "失败"}
                  </span>
                </td>
                <td className="max-w-md">
                  <div className="text-xs text-gray-600 truncate font-mono">
                    {item.raw_data.substring(0, 100)}...
                  </div>
                </td>
                <td className="text-red-600 text-sm">
                  {item.error_message || "-"}
                </td>
                <td>
                  {item.receivable_id ? (
                    <span className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                      查看单据 →
                    </span>
                  ) : (
                    "-"
                  )}
                </td>
              </tr>
            ))}
            {isLoading && (
              <tr>
                <td colSpan={5} className="text-center py-8 text-gray-400">
                  加载中...
                </td>
              </tr>
            )}
            {!isLoading && (!items || items.items.length === 0) && (
              <tr>
                <td colSpan={5} className="text-center py-8 text-gray-400">
                  暂无数据
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="flex justify-between items-center p-4 border-t border-gray-200">
          <div className="text-sm text-gray-500">
            共 {items?.total || 0} 条，第 {page} / {totalPages || 1} 页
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
    </div>
  );
}

export const Route = createLazyFileRoute('/batch/$id')({
  component: BatchDetail,
})
