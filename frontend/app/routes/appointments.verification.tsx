import { useState, useEffect } from "react";
import { useNavigate, useOutletContext } from "@remix-run/react";
import { get, handleApiError } from "~/utils/api";
import { formatDate, formatDateTime, getEvidenceTypeName } from "~/utils/helpers";
import { Status, Action, EvidenceType } from "~/utils/constants";
import type { VisitorAppointment, PaginatedResponse, Attachment } from "~/utils/types";
import { FilterBar, type FilterField } from "~/components/FilterBar";
import { DataTable, type Column } from "~/components/DataTable";
import { BatchOperationBar, type BatchAction } from "~/components/BatchOperationBar";
import { StatusBadge } from "~/components/StatusBadge";
import { ConfirmModal } from "~/components/ConfirmModal";
import { batchProcess, processAppointment } from "~/utils/api";

interface OutletContext {
  activeMenu: string;
  currentRole: string;
  stats: { total: number; pending: number; completed: number; exception: number };
}

const STATUS_OPTIONS = [
  { value: Status.PENDING_REVIEW, label: "待审核" },
  { value: Status.UNDER_REVIEW, label: "审核中" },
  { value: Status.PENDING_FINAL_REVIEW, label: "待复核" },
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
  const [isBatchOperation, setIsBatchOperation] = useState(false);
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

  const handleViewEvidence = (record: VisitorAppointment) => {
    setCurrentRecord(record);
    setShowEvidenceModal(true);
  };

  const handlePass = (record: VisitorAppointment) => {
    setConfirmModal({
      isOpen: true,
      title: "确认审核通过",
      message: "确认审核通过该预约记录吗？",
      type: "warning",
      onConfirm: async () => {
        try {
          let target_status = Status.PENDING_FINAL_REVIEW;
          let operation = Action.APPROVE;

          if (record.status === Status.PENDING_REVIEW) {
            target_status = Status.UNDER_REVIEW;
            operation = Action.REVIEW;
          } else if (record.status === Status.UNDER_REVIEW) {
            target_status = Status.PENDING_FINAL_REVIEW;
            operation = Action.APPROVE;
          }

          await processAppointment(record.id, {
            target_status,
            operation,
            version: record.version,
          });
          showToast("success", "审核通过成功");
          fetchData();
        } catch (error: any) {
          showToast("error", handleApiError(error));
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const handleReject = (record: VisitorAppointment) => {
    setCurrentRecord(record);
    setIsBatchOperation(false);
    setRejectType("reject");
    setRejectReason("");
    setShowRejectModal(true);
  };

  const handleReturn = (record: VisitorAppointment) => {
    setCurrentRecord(record);
    setIsBatchOperation(false);
    setRejectType("return");
    setRejectReason("");
    setShowRejectModal(true);
  };

  const submitReject = async () => {
    if (!currentRecord || !rejectReason.trim()) {
      showToast("error", "请填写原因");
      return;
    }

    const target_status = rejectType === "reject" ? Status.REJECTED : Status.RETURNED_FOR_CORRECTION;
    const operation = rejectType === "reject" ? Action.REJECT : Action.RETURN;

    try {
      await processAppointment(currentRecord.id, {
        target_status,
        operation,
        version: currentRecord.version,
        remark: rejectReason,
      });
      showToast("success", rejectType === "reject" ? "已拒绝" : "已退回补正");
      setShowRejectModal(false);
      fetchData();
    } catch (error: any) {
      showToast("error", handleApiError(error));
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
          const response = await batchProcess({
            appointment_ids: ids.map(Number),
            target_status: Status.PENDING_FINAL_REVIEW,
            operation: Action.BATCH_REVIEW,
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

  const handleBatchReject = async (ids: string[]) => {
    setCurrentRecord(null);
    setSelectedIds(ids);
    setIsBatchOperation(true);
    setRejectType("reject");
    setRejectReason("");
    setShowRejectModal(true);
  };

  const handleBatchReturn = async (ids: string[]) => {
    setCurrentRecord(null);
    setSelectedIds(ids);
    setIsBatchOperation(true);
    setRejectType("return");
    setRejectReason("");
    setShowRejectModal(true);
  };

  const submitBatchReject = async () => {
    if (!rejectReason.trim()) {
      showToast("error", "请填写原因");
      return;
    }

    const target_status = rejectType === "reject" ? Status.REJECTED : Status.RETURNED_FOR_CORRECTION;
    const operation = rejectType === "reject" ? Action.REJECT : Action.RETURN;

    try {
      const response = await batchProcess({
        appointment_ids: selectedIds.map(Number),
        target_status,
        operation,
        remark: rejectReason,
      });
      showToast(
        "success",
        `批量${rejectType === "reject" ? "拒绝" : "退回"}完成：成功 ${response.success_count} 条，失败 ${response.failed_count} 条`
      );
      setShowRejectModal(false);
      setSelectedIds([]);
      fetchData();
    } catch (error: any) {
      showToast("error", handleApiError(error));
    }
  };

  const getEvidenceTypeFiltered = (attachments: Attachment[], types: string[]) => {
    return attachments.filter((a) => types.includes(a.evidence_type));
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
          <StatusBadge status={r.status} size="sm" />
          {r.is_overdue && (
            <span className="text-xs text-red-600 font-medium bg-red-50 px-1.5 py-0.5 rounded">
              已超期
            </span>
          )}
        </div>
      ),
    },
    {
      key: "current_handler_role",
      title: "当前处理人",
      render: (r) => r.current_handler_role_name || "-",
    },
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
          {[Status.PENDING_REVIEW, Status.UNDER_REVIEW].includes(record.status as Status) && (
            <>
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
            </>
          )}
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
                {[
                  { type: EvidenceType.ID_CARD, title: "身份证" },
                  { type: EvidenceType.VISITOR_FORM, title: "访客登记表" },
                  { type: EvidenceType.APPROVAL_LETTER, title: "来访审批单" },
                ].map(({ type, title }) => (
                  <div key={type}>
                    <h4 className="text-sm font-semibold text-gray-900 mb-3">{title}</h4>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      {getEvidenceTypeFiltered(currentRecord.attachments || [], [type]).map((att) => (
                        <div
                          key={att.id}
                          className="border border-gray-200 rounded-lg p-3 hover:border-primary-300 transition-colors"
                        >
                          <div className="aspect-video bg-gray-100 rounded-lg mb-2 flex items-center justify-center">
                            <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <p className="text-sm text-gray-700 truncate">{att.file_name}</p>
                          <p className="text-xs text-gray-500">{getEvidenceTypeName(att.evidence_type)}</p>
                        </div>
                      ))}
                      {getEvidenceTypeFiltered(currentRecord.attachments || [], [type]).length === 0 && (
                        <p className="text-sm text-gray-500">暂无{title}材料</p>
                      )}
                    </div>
                  </div>
                ))}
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
                onClick={isBatchOperation ? submitBatchReject : submitReject}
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
