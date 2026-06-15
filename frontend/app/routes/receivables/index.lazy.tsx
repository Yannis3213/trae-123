import { createLazyFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { receivablesApi } from "~/lib/api";
import { useAuthStore, usePermissionStore, useReceivableFilterStore, useReceivableSelectionStore } from "~/lib/store";
import ReceivableFilter from "~/components/ReceivableFilter";
import ReceivableTable from "~/components/ReceivableTable";
import BatchActionBar from "~/components/BatchActionBar";

function ReceivablesIndex() {
  const user = useAuthStore((state) => state.user);
  const { permissions, fetchPermissions } = usePermissionStore();
  const navigate = useNavigate();
  const [isClient, setIsClient] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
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

  useEffect(() => {
    clearSelection();
  }, [page, status, keyword, receivable_type, customer_name, clearSelection]);

  const totalPages = Math.ceil((data?.total || 0) / pageSize);
  const canCreate = permissions?.can_create ?? false;

  const handleSearch = () => {
    setPage(1);
  };

  if (!isClient || !user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">应收确权单</h1>
          <p className="text-sm text-gray-500 mt-1">应收账款管理视图</p>
        </div>
        {canCreate && (
          <button
            className="btn btn-primary"
            onClick={() => navigate({ to: "/receivables/registration" })}
          >
            + 新建应收确权单
          </button>
        )}
      </div>

      <div className="card border-b-0 rounded-b-none">
        <nav className="flex space-x-1">
          <Link
            to="/receivables"
            className="px-4 py-3 text-sm font-medium border-b-2 border-primary-600 text-primary-600"
          >
            应收账款
          </Link>
          <Link
            to="/receivables/registration"
            className="px-4 py-3 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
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

      <ReceivableFilter viewType="receivable" onSearch={handleSearch} />

      <BatchActionBar viewType="receivable" />

      <ReceivableTable
        items={data?.items || []}
        loading={isLoading}
        viewType="receivable"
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
    </div>
  );
}

export const Route = createLazyFileRoute('/receivables/')({
  component: ReceivablesIndex,
})
