import { createLazyFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { receivablesApi } from "~/lib/api";
import { useAuthStore, usePermissionStore, useReceivableFilterStore, useReceivableSelectionStore } from "~/lib/store";
import ReceivableFilter from "~/components/ReceivableFilter";
import ReceivableTable from "~/components/ReceivableTable";
import BatchActionBar from "~/components/BatchActionBar";

function ReceivablesRegistration() {
  const user = useAuthStore((state) => state.user);
  const { permissions, fetchPermissions } = usePermissionStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isClient, setIsClient] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const { status, keyword, receivable_type, customer_name } = useReceivableFilterStore();
  const { clearSelection } = useReceivableSelectionStore();

  useEffect(() => {
    if (isClient && user && !permissions) {
      fetchPermissions();
    }
  }, [isClient, user, permissions, fetchPermissions]);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !user) {
      navigate({ to: "/login" });
    }
  }, [user, isClient, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ["receivables", { page, pageSize, status, keyword, receivable_type, customer_name }],
    queryFn: () =>
      receivablesApi.list({
        page,
        page_size: pageSize,
        status: status || undefined,
        keyword: keyword || undefined,
        receivable_type: receivable_type || undefined,
        customer_name: customer_name || undefined,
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

  useEffect(() => {
    clearSelection();
  }, [page, status, keyword, receivable_type, customer_name, clearSelection]);

  const totalPages = Math.ceil((data?.total || 0) / pageSize);
  const canCreate = permissions?.can_create ?? false;

  const handleSearch = () => {
    setPage(1);
  };

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      customer_name: formData.get("customer_name") as string,
      amount: parseFloat(formData.get("amount") as string),
      due_date: formData.get("due_date") as string,
      customer_id: (formData.get("customer_id") as string) || undefined,
      contract_no: (formData.get("contract_no") as string) || undefined,
      invoice_no: (formData.get("invoice_no") as string) || undefined,
      receivable_type: (formData.get("receivable_type") as string) || undefined,
      business_unit: (formData.get("business_unit") as string) || undefined,
      remark: (formData.get("remark") as string) || undefined,
    };
    createMutation.mutate(data);
  };

  if (!isClient || !user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">应收确权单</h1>
          <p className="text-sm text-gray-500 mt-1">确权登记流程视图</p>
        </div>
        {canCreate && (
          <button
            className="btn btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            + 新建应收确权单
          </button>
        )}
      </div>

      <div className="card border-b-0 rounded-b-none">
        <nav className="flex space-x-1">
          <Link
            to="/receivables"
            className="px-4 py-3 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
          >
            应收账款
          </Link>
          <Link
            to="/receivables/registration"
            className="px-4 py-3 text-sm font-medium border-b-2 border-primary-600 text-primary-600"
          >
            确权登记
          </Link>
          <Link
            to="/receivables/verification"
            className="px-4 py-3 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
          >
            回款核销
          </Link>
        </nav>
      </div>

      <ReceivableFilter viewType="registration" onSearch={handleSearch} />

      <BatchActionBar viewType="registration" />

      <ReceivableTable
        items={data?.items || []}
        loading={isLoading}
        viewType="registration"
      />

      <div className="flex justify-between items-center p-4 card">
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

export const Route = createLazyFileRoute('/receivables/registration')({
  component: ReceivablesRegistration,
})
