import { useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { receivablesApi } from "~/lib/api";
import { useAuthStore } from "~/lib/store";
import { STATUS_DISPLAY, ReceivableStatus, UserRole } from "~/lib/types";
import { useState, useEffect } from "react";

export default function ReceivablesList() {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isClient, setIsClient] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [status, setStatus] = useState("");
  const [keyword, setKeyword] = useState("");
  const [receivableType, setReceivableType] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !user) {
      navigate({ to: "/login" });
    }
  }, [user, isClient, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ["receivables", { page, pageSize, status, keyword, receivableType }],
    queryFn: () =>
      receivablesApi.list({
        page,
        page_size: pageSize,
        status: status || undefined,
        keyword: keyword || undefined,
        receivable_type: receivableType || undefined,
      }),
    enabled: isClient && !!user,
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => receivablesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["receivables"] });
      queryClient.invalidateQueries({ queryKey: ["statistics"] });
      setShowCreateModal(false);
    },
  });

  const getStatusBadgeClass = (s: string) => {
    switch (s) {
      case "pending_correction":
        return "badge badge-pending";
      case "under_review":
        return "badge badge-review";
      case "completed":
        return "badge badge-completed";
      default:
        return "badge";
    }
  };

  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat("zh-CN", {
      style: "currency",
      currency: "CNY",
    }).format(amount);
  };

  const totalPages = Math.ceil((data?.total || 0) / pageSize);

  const userRole = user?.role as UserRole;

  const canCreate = userRole === "registrar";

  const statusOptions = (() => {
    const options: { value: string; label: string }[] = [
      { value: "", label: "全部状态" },
    ];
    if (userRole === "registrar" || userRole === "auditor") {
      options.push({ value: "pending_correction", label: "待补正" });
    }
    if (userRole === "auditor" || userRole === "reviewer") {
      options.push({ value: "under_review", label: "复核中" });
    }
    if (userRole === "reviewer") {
      options.push({ value: "completed", label: "办结" });
    }
    return options;
  })();

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      customer_name: formData.get("customer_name") as string,
      amount: parseFloat(formData.get("amount") as string),
      due_date: formData.get("due_date") as string,
      customer_id: formData.get("customer_id") as string || undefined,
      contract_no: formData.get("contract_no") as string || undefined,
      invoice_no: formData.get("invoice_no") as string || undefined,
      receivable_type: formData.get("receivable_type") as string || undefined,
      business_unit: formData.get("business_unit") as string || undefined,
      remark: formData.get("remark") as string || undefined,
    };
    createMutation.mutate(data);
  };

  if (!isClient || !user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-800">应收确权单</h1>
        {canCreate && (
          <button
            className="btn btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            + 新建应收确权单
          </button>
        )}
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="label">状态</label>
            <select
              className="input"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">关键字搜索</label>
            <input
              type="text"
              className="input"
              placeholder="单号/客户名称"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setPage(1);
                }
              }}
            />
          </div>

          <div>
            <label className="label">应收类型</label>
            <select
              className="input"
              value={receivableType}
              onChange={(e) => {
                setReceivableType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部类型</option>
              <option value="应收账款">应收账款</option>
              <option value="应收票据">应收票据</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              className="btn btn-primary"
              onClick={() => setPage(1)}
            >
              搜索
            </button>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="table">
          <thead>
            <tr>
              <th>确权单号</th>
              <th>客户名称</th>
              <th>金额</th>
              <th>类型</th>
              <th>到期日</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((item) => (
              <tr key={item.id}>
                <td className="font-mono">{item.receivable_no}</td>
                <td>{item.customer_name}</td>
                <td className="font-medium">{formatAmount(item.amount)}</td>
                <td>{item.receivable_type}</td>
                <td>{item.due_date}</td>
                <td>
                  <span className={getStatusBadgeClass(item.status)}>
                    {STATUS_DISPLAY[item.status as keyof typeof STATUS_DISPLAY]}
                  </span>
                </td>
                <td>{item.current_handler}</td>
                <td>
                  <button
                    className="text-primary-600 hover:text-primary-800 text-sm"
                    onClick={() =>
                      navigate({
                        to: "/receivables/$id",
                        params: { id: item.id },
                      })
                    }
                  >
                    查看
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
                  暂无数据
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

      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="card p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-semibold mb-4">新建应收确权单</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="label">客户名称 *</label>
                <input type="text" name="customer_name" className="input" required />
              </div>
              <div>
                <label className="label">客户编号</label>
                <input type="text" name="customer_id" className="input" />
              </div>
              <div>
                <label className="label">金额 *</label>
                <input type="number" name="amount" step="0.01" className="input" required />
              </div>
              <div>
                <label className="label">到期日期 *</label>
                <input type="date" name="due_date" className="input" required />
              </div>
              <div>
                <label className="label">合同编号</label>
                <input type="text" name="contract_no" className="input" />
              </div>
              <div>
                <label className="label">发票编号</label>
                <input type="text" name="invoice_no" className="input" />
              </div>
              <div>
                <label className="label">应收类型</label>
                <select name="receivable_type" className="input">
                  <option value="应收账款">应收账款</option>
                  <option value="应收票据">应收票据</option>
                </select>
              </div>
              <div>
                <label className="label">业务部门</label>
                <input type="text" name="business_unit" className="input" defaultValue="供应链金融部" />
              </div>
              <div>
                <label className="label">备注</label>
                <textarea name="remark" className="input" rows={3}></textarea>
              </div>
              <div className="flex justify-end space-x-2 pt-4">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "创建中..." : "创建"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
