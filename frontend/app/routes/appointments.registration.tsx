import { useState, useEffect, useRef } from "react";
import { useNavigate, useOutletContext } from "@remix-run/react";
import { get, post, put, handleApiError } from "~/utils/api";
import { formatDate, getStatusColor, getStatusName } from "~/utils/helpers";
import { Status, Action } from "~/utils/constants";
import type { VisitorAppointment, PaginatedResponse, BatchProcessResponse } from "~/utils/types";
import { FilterBar, type FilterField } from "~/components/FilterBar";
import { DataTable, type Column } from "~/components/DataTable";
import { BatchOperationBar, type BatchAction } from "~/components/BatchOperationBar";
import { StatusBadge } from "~/components/StatusBadge";
import { ConfirmModal } from "~/components/ConfirmModal";
import { batchImport, batchProcess, processAppointment } from "~/utils/api";

interface OutletContext {
  activeMenu: string;
  currentRole: string;
  stats: { total: number; pending: number; completed: number; exception: number };
}

type FormData = Partial<VisitorAppointment>;

const STATUS_OPTIONS = [
  { value: Status.DRAFT, label: "草稿" },
  { value: Status.RETURNED_FOR_CORRECTION, label: "退回补正" },
  { value: Status.PENDING_REVIEW, label: "待审核" },
];

const FILTER_FIELDS: FilterField[] = [
  { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS },
  { key: "visitor_name", label: "访客姓名", type: "text", placeholder: "请输入访客姓名" },
  { key: "visitor_phone", label: "访客电话", type: "text", placeholder: "请输入访客电话" },
  { key: "host_department", label: "被访部门", type: "text", placeholder: "请输入被访部门" },
  { key: "visit_date", label: "访问日期范围", type: "daterange" },
  { key: "appointment_no", label: "预约单号", type: "text", placeholder: "请输入预约单号" },
  { key: "batch_no", label: "批次号", type: "text", placeholder: "请输入批次号" },
];

export default function AppointmentsRegistration() {
  const navigate = useNavigate();
  const outletContext = useOutletContext<OutletContext>();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [data, setData] = useState<VisitorAppointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [showFormModal, setShowFormModal] = useState(false);
  const [formData, setFormData] = useState<FormData>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: "danger" | "warning" | "info";
    onConfirm: () => void;
  } | null>(null);
  const [toast, setToast] = useState<{ show: boolean; type: "success" | "error"; message: string }>({
    show: false,
    type: "success",
    message: "",
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page: pagination.current,
        page_size: pagination.pageSize,
        ...filters,
      };

      const response = await get<PaginatedResponse>("/appointments", { params });

      setData(response.items as VisitorAppointment[] || []);
      setPagination((prev) => ({ ...prev, total: response.total || 0 }));
    } catch (error: any) {
      showToast("error", handleApiError(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [pagination.current, pagination.pageSize, filters]);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ show: true, type, message });
    setTimeout(() => setToast({ show: false, type: "success", message: "" }), 3000);
  };

  const handleFilter = (newFilters: Record<string, string>) => {
    setFilters(newFilters);
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const handleReset = () => {
    setFilters({});
    setPagination((prev) => ({ ...prev, current: 1 }));
  };

  const handlePageChange = (page: number, pageSize: number) => {
    setPagination((prev) => ({ ...prev, current: page, pageSize }));
  };

  const handleRowClick = (record: VisitorAppointment) => {
    navigate(`/appointments/${record.id}`);
  };

  const handleAdd = () => {
    setEditingId(null);
    setFormData({});
    setShowFormModal(true);
  };

  const handleEdit = (record: VisitorAppointment) => {
    if (record.status !== Status.DRAFT && record.status !== Status.RETURNED_FOR_CORRECTION) {
      showToast("error", "仅草稿或退回补正状态可编辑");
      return;
    }
    setEditingId(record.id);
    setFormData(record);
    setShowFormModal(true);
  };

  const handleSubmit = async (record: VisitorAppointment) => {
    if (!record) return;

    setConfirmModal({
      isOpen: true,
      title: "确认提交审核",
      message: "提交后将进入审核流程，确认要提交吗？",
      type: "warning",
      onConfirm: async () => {
        try {
          await processAppointment(record.id, {
            target_status: Status.PENDING_REVIEW,
            operation: Action.SUBMIT,
            version: record.version,
          });
          showToast("success", "提交成功");
          fetchData();
        } catch (error: any) {
          showToast("error", handleApiError(error));
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editingId) {
        await put<any>(`/appointments/${editingId}`, formData);
        showToast("success", "更新成功");
        setShowFormModal(false);
        fetchData();
      } else {
        await post<any>("/appointments", formData);
        showToast("success", "创建成功");
        setShowFormModal(false);
        fetchData();
      }
    } catch (error: any) {
      showToast("error", handleApiError(error));
    } finally {
      setLoading(false);
    }
  };

  const handleImport = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("import_source", "批量导入");

    setLoading(true);
    try {
      const response = await batchImport(formData);
      if (response.success) {
        showToast("success", `导入成功：成功 ${response.success_count} 条，失败 ${response.failed_count} 条`);
        fetchData();
      } else {
        showToast("error", response.message || "导入失败");
      }
    } catch (error: any) {
      showToast("error", handleApiError(error));
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleBatchSubmit = async (ids: string[]) => {
    setConfirmModal({
      isOpen: true,
      title: "确认批量提交",
      message: `确认将选中的 ${ids.length} 条记录提交审核吗？`,
      type: "warning",
      onConfirm: async () => {
        try {
          const response = await batchProcess({
            appointment_ids: ids.map(Number),
            target_status: Status.PENDING_REVIEW,
            operation: Action.SUBMIT,
          });
          showToast(
            "success",
            `批量处理完成：成功 ${response.success_count} 条，失败 ${response.failed_count} 条`
          );
          setSelectedIds([]);
          fetchData();
        } catch (error: any) {
          showToast("error", handleApiError(error));
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const columns: Column<VisitorAppointment>[] = [
    { key: "appointment_no", title: "预约单号", dataIndex: "appointment_no" },
    { key: "batch_no", title: "批次号", dataIndex: "batch_no" },
    { key: "visitor_name", title: "访客姓名", dataIndex: "visitor_name" },
    { key: "visitor_phone", title: "访客电话", dataIndex: "visitor_phone" },
    { key: "host_department", title: "被访部门", dataIndex: "host_department" },
    { key: "host_name", title: "被访人", dataIndex: "host_name" },
    { key: "visit_date", title: "访问日期", render: (r) => formatDate(r.visit_date) },
    {
      key: "status",
      title: "状态",
      render: (r) => <StatusBadge status={r.status} size="sm" />,
    },
    {
      key: "actions",
      title: "操作",
      width: "200px",
      render: (record) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {[Status.DRAFT, Status.RETURNED_FOR_CORRECTION].includes(record.status as Status) && (
            <>
              <button
                onClick={() => handleEdit(record)}
                className="text-primary-600 hover:text-primary-700 text-sm font-medium"
              >
                编辑
              </button>
              <span className="text-gray-300">|</span>
              <button
                onClick={() => handleSubmit(record)}
                className="text-green-600 hover:text-green-700 text-sm font-medium"
              >
                提交审核
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const batchActions: BatchAction[] = [
    { key: "submit", label: "批量提交", variant: "primary", onClick: handleBatchSubmit },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <button onClick={handleAdd} className="btn-primary text-sm">
            + 新增预约
          </button>
          <button onClick={handleImport} className="btn-secondary text-sm">
            📥 批量导入
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>

      <FilterBar fields={FILTER_FIELDS} onFilter={handleFilter} onReset={handleReset} />

      <BatchOperationBar
        selectedCount={selectedIds.length}
        totalCount={pagination.total}
        selectedIds={selectedIds}
        actions={batchActions}
        onClear={() => setSelectedIds([])}
      />

      <DataTable
        columns={columns}
        data={data}
        loading={loading}
        rowKey="id"
        selectable
        selectedKeys={selectedIds}
        onSelectionChange={setSelectedIds}
        onRowClick={handleRowClick}
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          total: pagination.total,
          onChange: handlePageChange,
        }}
      />

      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowFormModal(false)}></div>
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                {editingId ? "编辑预约" : "新增预约"}
              </h3>
            </div>
            <form onSubmit={handleFormSubmit} className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="space-y-6">
                <div>
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">访客信息</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访客姓名 *</label>
                      <input
                        type="text"
                        value={formData.visitor_name || ""}
                        onChange={(e) => setFormData({ ...formData, visitor_name: e.target.value })}
                        className="input-field text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访客电话 *</label>
                      <input
                        type="tel"
                        value={formData.visitor_phone || ""}
                        onChange={(e) => setFormData({ ...formData, visitor_phone: e.target.value })}
                        className="input-field text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">身份证号</label>
                      <input
                        type="text"
                        value={formData.visitor_id_card || ""}
                        onChange={(e) => setFormData({ ...formData, visitor_id_card: e.target.value })}
                        className="input-field text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访客单位</label>
                      <input
                        type="text"
                        value={formData.visitor_company || ""}
                        onChange={(e) => setFormData({ ...formData, visitor_company: e.target.value })}
                        className="input-field text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">被访人信息</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">被访部门 *</label>
                      <input
                        type="text"
                        value={formData.host_department || ""}
                        onChange={(e) => setFormData({ ...formData, host_department: e.target.value })}
                        className="input-field text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">被访人 *</label>
                      <input
                        type="text"
                        value={formData.host_name || ""}
                        onChange={(e) => setFormData({ ...formData, host_name: e.target.value })}
                        className="input-field text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">被访人电话</label>
                      <input
                        type="tel"
                        value={formData.host_phone || ""}
                        onChange={(e) => setFormData({ ...formData, host_phone: e.target.value })}
                        className="input-field text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">访问信息</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访问日期 *</label>
                      <input
                        type="date"
                        value={formData.visit_date || ""}
                        onChange={(e) => setFormData({ ...formData, visit_date: e.target.value })}
                        className="input-field text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访问开始时间 *</label>
                      <input
                        type="time"
                        value={formData.visit_start_time || ""}
                        onChange={(e) => setFormData({ ...formData, visit_start_time: e.target.value })}
                        className="input-field text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访问结束时间 *</label>
                      <input
                        type="time"
                        value={formData.visit_end_time || ""}
                        onChange={(e) => setFormData({ ...formData, visit_end_time: e.target.value })}
                        className="input-field text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访问人数</label>
                      <input
                        type="number"
                        value={formData.visitor_count || 1}
                        onChange={(e) => setFormData({ ...formData, visitor_count: parseInt(e.target.value) })}
                        className="input-field text-sm"
                        min="1"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">访问区域</label>
                      <input
                        type="text"
                        value={formData.visit_area || ""}
                        onChange={(e) => setFormData({ ...formData, visit_area: e.target.value })}
                        className="input-field text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">访问事由 *</label>
                      <textarea
                        value={formData.visit_reason || ""}
                        onChange={(e) => setFormData({ ...formData, visit_reason: e.target.value })}
                        className="input-field text-sm"
                        rows={3}
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>
            </form>
            <div className="flex gap-3 px-6 py-4 bg-gray-50 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="flex-1 btn-secondary text-sm"
              >
                取消
              </button>
              <button
                type="submit"
                onClick={handleFormSubmit}
                className="flex-1 btn-primary text-sm"
                disabled={loading}
              >
                {loading ? "保存中..." : "保存"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmModal && (
        <ConfirmModal
          isOpen={confirmModal.isOpen}
          title={confirmModal.title}
          message={confirmModal.message}
          type={confirmModal.type}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal(null)}
        />
      )}

      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${
            toast.type === "success" ? "bg-green-500 text-white" : "bg-red-500 text-white"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
