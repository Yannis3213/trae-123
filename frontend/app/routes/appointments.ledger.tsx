import { useState, useEffect } from "react";
import { useOutletContext, useNavigate } from "@remix-run/react";
import { get, handleApiError, getLedger } from "~/utils/api";
import { formatDate, formatDateTime, getStatusName, maskIdCard, maskPhone } from "~/utils/helpers";
import { Status, ReceptionConfirmStatus, DepartureArchiveStatus } from "~/utils/constants";
import type { VisitorAppointment, PaginatedResponse } from "~/utils/types";
import { FilterBar, type FilterField } from "~/components/FilterBar";
import { DataTable, type Column } from "~/components/DataTable";
import { StatusBadge } from "~/components/StatusBadge";
import { Eye } from "lucide-react";

interface OutletContext {
  activeMenu: string;
  currentRole: string;
  stats: { total: number; pending: number; completed: number; exception: number };
}

const FILTER_FIELDS: FilterField[] = [
  { key: "visitor_name", label: "访客姓名", type: "text", placeholder: "请输入访客姓名" },
  { key: "visitor_phone", label: "访客电话", type: "text", placeholder: "请输入访客电话" },
  { key: "visitor_id_card", label: "身份证号", type: "text", placeholder: "请输入身份证号" },
  { key: "host_department", label: "被访部门", type: "text", placeholder: "请输入被访部门" },
  { key: "visit_date", label: "访问日期范围", type: "daterange" },
  { key: "appointment_no", label: "预约单号", type: "text", placeholder: "请输入预约单号" },
  { key: "batch_no", label: "批次号", type: "text", placeholder: "请输入批次号" },
  { key: "reception_confirm_status", label: "接待状态", type: "select", options: [
    { value: ReceptionConfirmStatus.PENDING, label: "待确认" },
    { value: ReceptionConfirmStatus.CONFIRMED, label: "已确认" },
    { value: ReceptionConfirmStatus.CANCELLED, label: "已取消" },
  ]},
  { key: "departure_archive_status", label: "离场状态", type: "select", options: [
    { value: DepartureArchiveStatus.PENDING, label: "待归档" },
    { value: DepartureArchiveStatus.DEPARTURE_CONFIRMED, label: "已确认离场" },
    { value: DepartureArchiveStatus.ARCHIVED, label: "已归档" },
  ]},
];

const LEDGER_STATUSES = [
  Status.RECEPTION_CONFIRMED,
  Status.DEPARTURE_ARCHIVED,
  Status.APPROVED,
  Status.REJECTED,
  Status.CANCELLED,
  Status.OVERDUE,
  Status.RETURNED_FOR_CORRECTION,
];

export default function Ledger() {
  const navigate = useNavigate();
  const outletContext = useOutletContext<OutletContext>();

  const [data, setData] = useState<VisitorAppointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [exporting, setExporting] = useState(false);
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
        statuses: LEDGER_STATUSES.join(","),
        ...filters,
      };

      const response = await getLedger(params);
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

  const handleViewDetail = (record: VisitorAppointment) => {
    navigate(`/appointments/${record.id}`);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      params.append("statuses", LEDGER_STATUSES.join(","));

      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });

      window.open(`http://localhost:8006/api/v1/ledger/export?${params.toString()}`, "_blank");
      showToast("success", "导出任务已提交");
    } catch (error: any) {
      showToast("error", handleApiError(error));
    } finally {
      setExporting(false);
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

  const getFinalStatusBadge = (status: string) => {
    switch (status) {
      case Status.DEPARTURE_ARCHIVED:
        return <StatusBadge status="archived" size="sm" />;
      case Status.RECEPTION_CONFIRMED:
      case Status.APPROVED:
        return <StatusBadge status="completed" size="sm" />;
      case Status.REJECTED:
        return <StatusBadge status="rejected" size="sm" />;
      case Status.RETURNED_FOR_CORRECTION:
        return <StatusBadge status="warning" size="sm" />;
      case Status.CANCELLED:
        return <StatusBadge status="cancelled" size="sm" />;
      case Status.OVERDUE:
        return <StatusBadge status="exception" size="sm" />;
      default:
        return <StatusBadge status="pending" size="sm" />;
    }
  };

  const columns: Column<VisitorAppointment>[] = [
    { key: "appointment_no", title: "预约单号", dataIndex: "appointment_no" },
    { key: "batch_no", title: "批次号", dataIndex: "batch_no" },
    { key: "visitor_name", title: "访客姓名", dataIndex: "visitor_name" },
    { key: "visitor_phone", title: "访客电话", render: (r) => maskPhone(r.visitor_phone) },
    { key: "visitor_id_card", title: "身份证号", render: (r) => maskIdCard(r.visitor_id_card) },
    { key: "visitor_company", title: "来源", dataIndex: "visitor_company" },
    { key: "host_department", title: "被访部门", dataIndex: "host_department" },
    { key: "host_name", title: "被访人", dataIndex: "host_name" },
    { key: "visit_date", title: "访问日期", render: (r) => formatDate(r.visit_date) },
    {
      key: "status",
      title: "最终状态",
      render: (r) => getFinalStatusBadge(r.status),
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
    { key: "version", title: "版本号", render: (r) => `v${r.version}` },
    { key: "created_at", title: "创建时间", render: (r) => formatDateTime(r.created_at) },
    {
      key: "difference",
      title: "差异",
      render: (r) => {
        const hasException = (r.exception_reasons || []).length > 0;
        if (hasException) {
          return (
            <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
              存在异常
            </span>
          );
        }
        return <span className="text-xs text-gray-400">无差异</span>;
      },
    },
    {
      key: "action",
      title: "操作",
      render: (r) => (
        <button
          onClick={() => handleViewDetail(r)}
          className="text-primary-600 hover:text-primary-700 text-sm font-medium flex items-center"
        >
          <Eye className="w-4 h-4 mr-1" />
          详情
        </button>
      ),
    },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">沉淀所有访客预约的处理结果，支持追溯接待确认、离场归档的核验状态</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            className="btn-primary text-sm flex items-center gap-2"
            disabled={exporting}
          >
            {exporting ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                导出中...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                导出Excel
              </>
            )}
          </button>
        </div>
      </div>

      <FilterBar fields={FILTER_FIELDS} onFilter={handleFilter} onReset={handleReset} />

      <DataTable
        columns={columns}
        data={data}
        loading={loading}
        rowKey="id"
        emptyText="暂无台账数据"
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          total: pagination.total,
          onChange: handlePageChange,
        }}
      />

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
