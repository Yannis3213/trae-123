import { useState, useEffect } from "react";
import { useNavigate, useOutletContext } from "@remix-run/react";
import { get, post, put } from "~/utils/api";
import { formatDate, formatDateTime, getStatusColor, getStatusName } from "~/utils/helpers";
import { Status, EvidenceType } from "~/utils/constants";
import type { VisitorAppointment, PaginationResponse, BatchProcessResponse, Attachment } from "~/utils/types";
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
  { value: Status.PENDING_REGISTRAR_REVIEW, label: "待登记员审核" },
  { value: Status.PENDING_SUPERVISOR_REVIEW, label: "待主管审核" },
  { value: Status.REVIEWER_REVIEW, label: "审批员审核中" },
];

const VERIFICATION_STATUS_OPTIONS = [
  { value: "PENDING", label: "待核验" },
  { value: "VERIFYING", label: "核验中" },
  { value: "VERIFIED", label: "已核验" },
  { value: "EXCEPTION", label: "异常" },
];

const FILTER_FIELDS: FilterField[] = [
  { key: "status", label: "状态", type: "select", options: STATUS_OPTIONS },
  { key: "verification_status", label: "核验状态", type: "select", options: VERIFICATION_STATUS_OPTIONS },
  { key: "visitor_name", label: "访客姓名", type: "text", placeholder: "请输入访客姓名" },
  { key: "visitor_phone", label: "访客电话", type: "text", placeholder: "请输入访客电话" },
  { key: "host_department", label: "被访部门", type: "text", placeholder: "请输入被访部门" },
  { key: "visit_date", label: "访问日期范围", type: "daterange" },
  { key: "appointment_no", label: "预约单号", type: "text", placeholder: "请输入预约单号" },
  { key: "batch_no", label: "批次号", type: "text", placeholder: "请输入批次号" },
];

const VERIFICATION_STATUSES = [
  Status.PENDING_REGISTRAR_REVIEW,
  Status.PENDING_SUPERVISOR_REVIEW,
  Status.REVIEWER_REVIEW,
];

export default function AppointmentsVerification() {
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
  const [showEvidenceModal, setShowEvidenceModal] = useState(false);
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
      params.append("statuses", VERIFICATION_STATUSES.join(","));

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

  const handleViewEvidence = (record: VisitorAppointment) => {
    setCurrentRecord(record);
    setShowEvidenceModal(true);
  };

  const handlePass = (record: VisitorAppointment) => {
    setConfirmModal({
      isOpen: true,
      title: "确认通过",
      message: "确认审核通过该预约记录吗？",
      type: "warning",
      onConfirm: async () => {
        try {
          const response = await put<BatchProcessResponse>(`/appointments/${record.id}/pass`);
          if (response.code === 0) {
            showToast("success", "审核通过成功");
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

  const submitReject = async () => {
    if (!currentRecord || !rejectReason.trim()) {
      showToast("error", "请填写原因");
      return;
    }

    const endpoint = rejectType === "reject" ? "reject" : "return";
    try {
      const response = await put<BatchProcessResponse>(`/appointments/${currentRecord.id}/${endpoint}`, {
        reason: rejectReason,
      });
      if (response.code === 0) {
        showToast("success", rejectType === "reject" ? "已拒绝" : "已退回补正");
        setShowRejectModal(false);
        fetchData();
      } else {
        showToast("error", response.message || "操作失败");
      }
    } catch (error) {
      showToast("error", "网络错误，请稍后重试");
    }
  };

  const handleBatchPass = async (ids: string[]) => {
    setConfirmModal({
      isOpen: true,
      title: "确认批量通过",
      message: `确认审核通过选中的 ${ids.length} 条记录吗？`,
      type: "warning",
      onConfirm: async () => {
        try {
          const response = await post<BatchProcessResponse>("/appointments/batch-pass", { ids: ids.map(Number) });
          if (response.code === 0) {
            showToast("success", `批量通过成功：成功 ${response.data.success_count} 条，失败 ${response.data.failed_count} 条`);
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

    const endpoint = rejectType === "reject" ? "batch-reject" : "batch-return";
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

  const getStatusBadgeType = (status: string): "pending" | "approved" | "rejected" | "checking" => {
    switch (status) {
      case Status.PENDING_REGISTRAR_REVIEW:
      case Status.PENDING_SUPERVISOR_REVIEW:
        return "pending";
      case Status.REVIEWER_REVIEW:
        return "checking";
      default:
        return "pending";
    }
  };

  const getEvidenceTypeFiltered = (attachments: Attachment[], types: string[]) => {
    return attachments.filter((a) => types.includes(a.evidence_type));
  };

  const downloadAttachment = async (attachment: Attachment) => {
    try {
      const response = await get(`/attachments/${attachment.id}/download`);
      if (response.code === 0) {
        window.open(response.data as string, "_blank");
      }
    } catch (error) {
      showToast("error", "下载失败");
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
      render: (r) => (
        <div className="flex items-center gap-2">
          <StatusBadge status={getStatusBadgeType(r.status)} size="sm" />
          {r.is_overdue && (
            <span className="text-xs text-red-600 font-medium bg-red-50 px-1.5 py-0.5 rounded">
              已超期
            </span>
          )}
        </div>
      ),
    },
    { key: "current_handler_role_name", title: "当前处理人", dataIndex: "current_handler_role_name" },
    {
      key: "deadline",
      title: "截止时间",
      render: (r) => (
        <span className={r.is_overdue ? "text-red-600 font-medium" : ""}>
          {formatDateTime(r.deadline)}
        </span>
      ),
    },
    {
      key: "actions",
      title: "操作",
      width: "280px",
      render: (record) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => handleViewEvidence(record)}
            className="text-blue-600 hover:text-blue-700 text-sm font-medium"
          >
            查看材料
          </button>
          <span className="text-gray-300">|</span>
          <button
            onClick={() => handlePass(record)}
            className="text-green-600 hover:text-green-700 text-sm font-medium"
          >
            通过
          </button>
          <span className="text-gray-300">|</span>
          <button
            onClick={() => handleReturn(record)}
            className="text-yellow-600 hover:text-yellow-700 text-sm font-medium"
          >
            退回补正
          </button>
          <span className="text-gray-300">|</span>
          <button
            onClick={() => handleReject(record)}
            className="text-red-600 hover:text-red-700 text-sm font-medium"
          >
            拒绝
          </button>
        </div>
      ),
    },
  ];

  const batchActions: BatchAction[] = [
    { key: "pass", label: "批量通过", variant: "primary", onClick: handleBatchPass },
    { key: "return", label: "批量退回", variant: "secondary", onClick: handleBatchReturn },
    { key: "reject", label: "批量拒绝", variant: "danger", onClick: handleBatchReject },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">
            超期记录将以 <span className="text-red-600 font-medium">红色</span> 标记
          </span>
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

      {showEvidenceModal && currentRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowEvidenceModal(false)}></div>
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-hidden">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">证据材料查看</h3>
              <button
                onClick={() => setShowEvidenceModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              <div className="space-y-6">
                <div>
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">身份证</h4>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {getEvidenceTypeFiltered(currentRecord.attachments || [], [EvidenceType.ID_CARD]).map((att) => (
                      <div
                        key={att.id}
                        className="border border-gray-200 rounded-lg p-3 hover:border-primary-300 transition-colors cursor-pointer"
                        onClick={() => downloadAttachment(att)}
                      >
                        <div className="aspect-video bg-gray-100 rounded-lg mb-2 flex items-center justify-center">
                          <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </div>
                        <p className="text-sm text-gray-700 truncate">{att.file_name}</p>
                        <p className="text-xs text-gray-500">点击下载</p>
                      </div>
                    ))}
                    {getEvidenceTypeFiltered(currentRecord.attachments || [], [EvidenceType.ID_CARD]).length === 0 && (
                      <p className="text-sm text-gray-500">暂无身份证材料</p>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">访客登记表</h4>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {getEvidenceTypeFiltered(currentRecord.attachments || [], [EvidenceType.VISIT_FORM]).map((att) => (
                      <div
                        key={att.id}
                        className="border border-gray-200 rounded-lg p-3 hover:border-primary-300 transition-colors cursor-pointer"
                        onClick={() => downloadAttachment(att)}
                      >
                        <div className="aspect-video bg-gray-100 rounded-lg mb-2 flex items-center justify-center">
                          <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                        <p className="text-sm text-gray-700 truncate">{att.file_name}</p>
                        <p className="text-xs text-gray-500">点击下载</p>
                      </div>
                    ))}
                    {getEvidenceTypeFiltered(currentRecord.attachments || [], [EvidenceType.VISIT_FORM]).length === 0 && (
                      <p className="text-sm text-gray-500">暂无访客登记表</p>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">审批单</h4>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {getEvidenceTypeFiltered(currentRecord.attachments || [], [EvidenceType.OTHER]).map((att) => (
                      <div
                        key={att.id}
                        className="border border-gray-200 rounded-lg p-3 hover:border-primary-300 transition-colors cursor-pointer"
                        onClick={() => downloadAttachment(att)}
                      >
                        <div className="aspect-video bg-gray-100 rounded-lg mb-2 flex items-center justify-center">
                          <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                          </svg>
                        </div>
                        <p className="text-sm text-gray-700 truncate">{att.file_name}</p>
                        <p className="text-xs text-gray-500">点击下载</p>
                      </div>
                    ))}
                    {getEvidenceTypeFiltered(currentRecord.attachments || [], [EvidenceType.OTHER]).length === 0 && (
                      <p className="text-sm text-gray-500">暂无审批单材料</p>
                    )}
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
                {rejectType === "reject" ? "拒绝申请" : "退回补正"}
              </h3>
            </div>
            <div className="p-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {rejectType === "reject" ? "拒绝原因" : "补正说明"} *
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="input-field text-sm"
                  rows={4}
                  placeholder={`请输入${rejectType === "reject" ? "拒绝" : "退回补正"}原因...`}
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
