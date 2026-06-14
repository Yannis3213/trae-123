import { useState, useEffect } from "react";
import { useNavigate, useOutletContext } from "@remix-run/react";
import { get, post, put } from "~/utils/api";
import { formatDate, formatDateTime, getStatusName } from "~/utils/helpers";
import { Status, ReceptionConfirmStatus, DepartureArchiveStatus } from "~/utils/constants";
import type { VisitorAppointment, PaginationResponse, BatchProcessResponse } from "~/utils/types";
import { FilterBar, type FilterField } from "~/components/FilterBar";
import { DataTable, type Column } from "~/components/DataTable";
import { BatchOperationBar, type BatchAction } from "~/components/BatchOperationBar";
import { StatusBadge } from "~/components/StatusBadge";
import { ConfirmModal } from "~/components/ConfirmModal";

interface OutletContext {
  activeMenu: string;
  currentRole: string;
  stats: { total: number; pending: number; completed: number; exception: number };
}

const STATUS_OPTIONS = [
  { value: Status.REVIEWER_REVIEW, label: "待最终复核" },
  { value: Status.PENDING_RECEPTION, label: "已通过" },
  { value: Status.RECEPTION_CONFIRMED, label: "接待已确认" },
];

const RECEPTION_STATUS_OPTIONS = [
  { value: ReceptionConfirmStatus.PENDING, label: "待确认" },
  { value: ReceptionConfirmStatus.CONFIRMED, label: "已确认" },
  { value: ReceptionConfirmStatus.CANCELLED, label: "已取消" },
];

const DEPARTURE_STATUS_OPTIONS = [
  { value: DepartureArchiveStatus.PENDING, label: "待归档" },
  { value: DepartureArchiveStatus.DEPARTURE_CONFIRMED, label: "已确认离场" },
  { value: DepartureArchiveStatus.ARCHIVED, label: "已归档" },
];

const FILTER_FIELDS: FilterField[] = [
  { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS },
  { key: "reception_confirm_status", label: "接待状态", type: "select", options: RECEPTION_STATUS_OPTIONS },
  { key: "departure_archive_status", label: "离场状态", type: "select", options: DEPARTURE_STATUS_OPTIONS },
  { key: "visitor_name", label: "访客姓名", type: "text", placeholder: "请输入访客姓名" },
  { key: "visitor_phone", label: "访客电话", type: "text", placeholder: "请输入访客电话" },
  { key: "host_department", label: "被访部门", type: "text", placeholder: "请输入被访部门" },
  { key: "visit_date", label: "访问日期范围", type: "daterange" },
  { key: "appointment_no", label: "预约单号", type: "text", placeholder: "请输入预约单号" },
  { key: "batch_no", label: "批次号", type: "text", placeholder: "请输入批次号" },
];

const REVIEW_STATUSES = [
  Status.REVIEWER_REVIEW,
  Status.PENDING_RECEPTION,
  Status.RECEPTION_CONFIRMED,
];

export default function AppointmentsReview() {
  const navigate = useNavigate();
  const outletContext = useOutletContext<OutletContext>();

  const [data, setData] = useState<VisitorAppointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: "danger" | "warning" | "info";
    onConfirm: () => void;
  } | null>(null);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<VisitorAppointment | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectType, setRejectType] = useState<"reject" | "return">("reject");
  const [toast, setToast] = useState<{ show: boolean; type: "success" | "error"; message: string }>({
    show: false,
    type: "success",
    message: "",
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append("page", String(pagination.current));
      params.append("page_size", String(pagination.pageSize));
      params.append("statuses", REVIEW_STATUSES.join(","));

      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });

      const response = await get<PaginationResponse<VisitorAppointment>>(
        `/appointments?${params.toString()}`
      );

      if (response.code === 0) {
        setData(response.data.items);
        setPagination((prev) => ({ ...prev, total: response.data.total }));
      } else {
        showToast("error", response.message || "获取数据失败");
      }
    } catch (error) {
      showToast("error", "网络错误，请稍后重试");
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

  const handleViewLedger = (record: VisitorAppointment) => {
    setCurrentRecord(record);
    setShowLedgerModal(true);
  };

  const handleReviewPass = (record: VisitorAppointment) => {
    setConfirmModal({
      isOpen: true,
      title: "确认复核通过",
      message: "确认复核通过该预约记录吗？",
      type: "warning",
      onConfirm: async () => {
        try {
          const response = await put<BatchProcessResponse>(`/appointments/${record.id}/final-pass`);
          if (response.code === 0) {
            showToast("success", "复核通过成功");
            fetchData();
          } else {
            showToast("error", response.message || "操作失败");
          }
        } catch (error) {
          showToast("error", "网络错误，请稍后重试");
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const handleReject = (record: VisitorAppointment) => {
    setCurrentRecord(record);
    setRejectType("reject");
    setRejectReason("");
    setShowRejectModal(true);
  };

  const handleReturn = (record: VisitorAppointment) => {
    setCurrentRecord(record);
    setRejectType("return");
    setRejectReason("");
    setShowRejectModal(true);
  };

  const handleReceptionConfirm = (record: VisitorAppointment) => {
    setConfirmModal({
      isOpen: true,
      title: "确认接待",
      message: "确认该访客已到达并完成接待吗？",
      type: "warning",
      onConfirm: async () => {
        try {
          const response = await put<BatchProcessResponse>(`/appointments/${record.id}/reception-confirm`);
          if (response.code === 0) {
            showToast("success", "接待确认成功");
            fetchData();
          } else {
            showToast("error", response.message || "操作失败");
          }
        } catch (error) {
          showToast("error", "网络错误，请稍后重试");
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const handleDepartureArchive = (record: VisitorAppointment) => {
    setConfirmModal({
      isOpen: true,
      title: "确认离场归档",
      message: "确认该访客已离场并完成归档吗？",
      type: "warning",
      onConfirm: async () => {
        try {
          const response = await put<BatchProcessResponse>(`/appointments/${record.id}/departure-archive`);
          if (response.code === 0) {
            showToast("success", "离场归档成功");
            fetchData();
          } else {
            showToast("error", response.message || "操作失败");
          }
        } catch (error) {
          showToast("error", "网络错误，请稍后重试");
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const submitReject = async () => {
    if (!currentRecord || !rejectReason.trim()) {
      showToast("error", "请填写原因");
      return;
    }

    const endpoint = rejectType === "reject" ? "final-reject" : "final-return";
    try {
      const response = await put<BatchProcessResponse>(`/appointments/${currentRecord.id}/${endpoint}`, {
        reason: rejectReason,
      });
      if (response.code === 0) {
        showToast("success", rejectType === "reject" ? "已拒绝" : "已退回");
        setShowRejectModal(false);
        fetchData();
      } else {
        showToast("error", response.message || "操作失败");
      }
    } catch (error) {
      showToast("error", "网络错误，请稍后重试");
    }
  };

  const handleBatchReviewPass = async (ids: string[]) => {
    setConfirmModal({
      isOpen: true,
      title: "确认批量复核通过",
      message: `确认复核通过选中的 ${ids.length} 条记录吗？`,
      type: "warning",
      onConfirm: async () => {
        try {
          const response = await post<BatchProcessResponse>("/appointments/batch-final-pass", { ids: ids.map(Number) });
          if (response.code === 0) {
            showToast("success", `批量复核通过成功：成功 ${response.data.success_count} 条，失败 ${response.data.failed_count} 条`);
            setSelectedIds([]);
            fetchData();
          } else {
            showToast("error", response.message || "操作失败");
          }
        } catch (error) {
          showToast("error", "网络错误，请稍后重试");
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const handleBatchReject = async (ids: string[]) => {
    setCurrentRecord(null);
    setSelectedIds(ids);
    setRejectType("reject");
    setRejectReason("");
    setShowRejectModal(true);
  };

  const handleBatchReturn = async (ids: string[]) => {
    setCurrentRecord(null);
    setSelectedIds(ids);
    setRejectType("return");
    setRejectReason("");
    setShowRejectModal(true);
  };

  const submitBatchReject = async () => {
    if (!rejectReason.trim()) {
      showToast("error", "请填写原因");
      return;
    }

    const endpoint = rejectType === "reject" ? "batch-final-reject" : "batch-final-return";
    try {
      const response = await post<BatchProcessResponse>(`/appointments/${endpoint}`, {
        ids: selectedIds.map(Number),
        reason: rejectReason,
      });
      if (response.code === 0) {
        showToast("success", `批量${rejectType === "reject" ? "拒绝" : "退回"}成功：成功 ${response.data.success_count} 条，失败 ${response.data.failed_count} 条`);
        setShowRejectModal(false);
        setSelectedIds([]);
        fetchData();
      } else {
        showToast("error", response.message || "操作失败");
      }
    } catch (error) {
      showToast("error", "网络错误，请稍后重试");
    }
  };

  const getStatusBadgeType = (status: string): "pending" | "approved" | "rejected" | "checking" | "completed" => {
    switch (status) {
      case Status.REVIEWER_REVIEW:
        return "checking";
      case Status.PENDING_RECEPTION:
        return "approved";
      case Status.RECEPTION_CONFIRMED:
        return "completed";
      default:
        return "pending";
    }
  };

  const getReceptionStatusBadge = (status: string) => {
    switch (status) {
      case ReceptionConfirmStatus.CONFIRMED:
        return <StatusBadge status="completed" size="sm" />;
      case ReceptionConfirmStatus.CANCELLED:
        return <StatusBadge status="cancelled" size="sm" />;
      default:
        return <StatusBadge status="pending" size="sm" />;
    }
  };

  const getDepartureStatusBadge = (status: string) => {
    switch (status) {
      case DepartureArchiveStatus.ARCHIVED:
        return <StatusBadge status="archived" size="sm" />;
      case DepartureArchiveStatus.DEPARTURE_CONFIRMED:
        return <StatusBadge status="completed" size="sm" />;
      default:
        return <StatusBadge status="pending" size="sm" />;
    }
  };

  const columns: Column<VisitorAppointment>[] = [
    { key: "appointment_no", title: "预约单号", dataIndex: "appointment_no" },
    { key: "visitor_name", title: "访客姓名", dataIndex: "visitor_name" },
    { key: "host_department", title: "被访部门", dataIndex: "host_department" },
    { key: "visit_date", title: "访问日期", render: (r) => formatDate(r.visit_date) },
    {
      key: "status",
      title: "状态",
      render: (r) => <StatusBadge status={getStatusBadgeType(r.status)} size="sm" />,
    },
    {
      key: "reception_confirm_status",
      title: "接待状态",
      render: (r) => getReceptionStatusBadge(r.reception_confirm_status),
    },
    {
      key: "departure_archive_status",
      title: "离场状态",
      render: (r) => getDepartureStatusBadge(r.departure_archive_status),
    },
    {
      key: "actions",
      title: "操作",
      width: "360px",
      render: (record) => (
        <div className="flex items-center gap-2 flex-wrap" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => handleViewLedger(record)}
            className="text-blue-600 hover:text-blue-700 text-sm font-medium"
          >
            台账
          </button>

          {record.status === Status.REVIEWER_REVIEW && (
            <>
              <span className="text-gray-300">|</span>
              <button
                onClick={() => handleReviewPass(record)}
                className="text-green-600 hover:text-green-700 text-sm font-medium"
              >
                复核通过
              </button>
              <span className="text-gray-300">|</span>
              <button
                onClick={() => handleReturn(record)}
                className="text-yellow-600 hover:text-yellow-700 text-sm font-medium"
              >
                退回
              </button>
              <span className="text-gray-300">|</span>
              <button
                onClick={() => handleReject(record)}
                className="text-red-600 hover:text-red-700 text-sm font-medium"
              >
                拒绝
              </button>
            </>
          )}

          {record.status === Status.PENDING_RECEPTION && (
            <>
              <span className="text-gray-300">|</span>
              <button
                onClick={() => handleReceptionConfirm(record)}
                className="text-green-600 hover:text-green-700 text-sm font-medium"
              >
                接待确认
              </button>
            </>
          )}

          {record.status === Status.RECEPTION_CONFIRMED && (
            <>
              <span className="text-gray-300">|</span>
              <button
                onClick={() => handleDepartureArchive(record)}
                className="text-purple-600 hover:text-purple-700 text-sm font-medium"
              >
                离场归档
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const batchActions: BatchAction[] = [
    { key: "review-pass", label: "批量复核通过", variant: "primary", onClick: handleBatchReviewPass },
    { key: "return", label: "批量退回", variant: "secondary", onClick: handleBatchReturn },
    { key: "reject", label: "批量拒绝", variant: "danger", onClick: handleBatchReject },
  ];

  return (
    <div>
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

      {showLedgerModal && currentRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowLedgerModal(false)}></div>
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-3xl mx-4 max-h-[90vh] overflow-hidden">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">台账详情</h3>
              <button
                onClick={() => setShowLedgerModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500 mb-1">预约单号</p>
                    <p className="text-sm font-medium text-gray-900">{currentRecord.appointment_no}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500 mb-1">批次号</p>
                    <p className="text-sm font-medium text-gray-900">{currentRecord.batch_no || "-"}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500 mb-1">访客姓名</p>
                    <p className="text-sm font-medium text-gray-900">{currentRecord.visitor_name}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500 mb-1">身份证号</p>
                    <p className="text-sm font-medium text-gray-900">{currentRecord.visitor_id_card}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500 mb-1">当前状态</p>
                    <p className="text-sm font-medium text-gray-900">{getStatusName(currentRecord.status)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500 mb-1">版本号</p>
                    <p className="text-sm font-medium text-gray-900">v{currentRecord.version}</p>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">处理记录</h4>
                  <div className="space-y-3">
                    {[...(currentRecord.processing_records || [])].reverse().map((record) => (
                      <div key={record.id} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div className="w-3 h-3 bg-primary-500 rounded-full"></div>
                          <div className="w-0.5 flex-1 bg-gray-200"></div>
                        </div>
                        <div className="flex-1 pb-4">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-medium text-gray-900">{record.operator_name}</span>
                            <span className="text-xs text-gray-500">({record.operator_role_name})</span>
                            <span className="text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full">
                              {record.action_name}
                            </span>
                          </div>
                          <p className="text-sm text-gray-600">{record.remark || "-"}</p>
                          <p className="text-xs text-gray-400 mt-1">{formatDateTime(record.created_at)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowRejectModal(false)}></div>
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                {rejectType === "reject" ? "拒绝申请" : "退回申请"}
              </h3>
            </div>
            <div className="p-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {rejectType === "reject" ? "拒绝原因" : "退回说明"} *
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="input-field text-sm"
                  rows={4}
                  placeholder={`请输入${rejectType === "reject" ? "拒绝" : "退回"}原因...`}
                />
              </div>
            </div>
            <div className="flex gap-3 px-6 py-4 bg-gray-50 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="flex-1 btn-secondary text-sm"
              >
                取消
              </button>
              <button
                type="button"
                onClick={currentRecord ? submitReject : submitBatchReject}
                className={`flex-1 text-sm font-medium py-2 px-4 rounded-lg transition-colors ${
                  rejectType === "reject"
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-yellow-600 hover:bg-yellow-700 text-white"
                }`}
              >
                确认{rejectType === "reject" ? "拒绝" : "退回"}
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
