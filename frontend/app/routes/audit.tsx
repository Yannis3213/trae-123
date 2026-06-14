import { useState, useEffect } from 'react';
import { useNavigate } from '@remix-run/react';
import { Search, FileText, Filter, Download, Eye, Clock, User, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { useAuth } from '~/utils/hooks/useAuth';
import { get, handleApiError, getLedger } from '~/utils/api';
import { formatDateTime, getStatusName, getStatusColor, maskPhone, maskIdCard } from '~/utils/helpers';
import { Status } from '~/utils/constants';
import type { VisitorLedger, PaginatedResponse } from '~/utils/types';
import { DataTable, type Column } from '~/components/DataTable';
import { FilterBar, type FilterField } from '~/components/FilterBar';
import { StatusBadge } from '~/components/StatusBadge';

export default function AuditRecordsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [records, setRecords] = useState<VisitorLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ show: boolean; type: "success" | "error"; message: string }>({
    show: false,
    type: "success",
    message: "",
  });

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ show: true, type, message });
    setTimeout(() => setToast({ show: false, type: "success", message: "" }), 3000);
  };

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page,
        page_size: pageSize,
        ...filters,
      };
      const response = await getLedger(params);
      setRecords(response.items as VisitorLedger[] || []);
      setTotal(response.total || 0);
    } catch (error: any) {
      showToast("error", handleApiError(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [page, filters]);

  const handleSearch = (newFilters: Record<string, string>) => {
    setFilters(newFilters);
    setPage(1);
  };

  const handleReset = () => {
    setFilters({});
    setPage(1);
  };

  const handlePageChange = (newPage: number, newPageSize: number) => {
    setPage(newPage);
  };

  const handleViewDetail = (id: number) => {
    navigate(`/appointments/${id}`);
  };

  const handleExport = async () => {
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
      window.open(`http://localhost:8006/api/v1/ledger/export?${params}`, '_blank');
      showToast("success", "导出任务已提交");
    } catch (error: any) {
      showToast("error", handleApiError(error));
    }
  };

  const filterConfig: FilterField[] = [
    { key: 'visitor_name', label: '访客姓名', type: 'text', placeholder: '请输入访客姓名' },
    { key: 'visitor_phone', label: '访客电话', type: 'text', placeholder: '请输入访客电话' },
    { key: 'host_department', label: '被访部门', type: 'text', placeholder: '请输入被访部门' },
    { key: 'final_status', label: '最终状态', type: 'select', options: [
      { value: Status.DRAFT, label: '草稿' },
      { value: Status.PENDING_REVIEW, label: '待审核' },
      { value: Status.UNDER_REVIEW, label: '审核中' },
      { value: Status.PENDING_FINAL_REVIEW, label: '待复核' },
      { value: Status.APPROVED, label: '审核通过' },
      { value: Status.REJECTED, label: '已拒绝' },
      { value: Status.RETURNED_FOR_CORRECTION, label: '退回补正' },
      { value: Status.RECEPTION_CONFIRMED, label: '接待确认' },
      { value: Status.DEPARTURE_ARCHIVED, label: '离场归档' },
      { value: Status.OVERDUE, label: '已超期' },
      { value: Status.CANCELLED, label: '已取消' }
    ]},
    { key: 'visit_date_start', label: '访问日期开始', type: 'date' },
    { key: 'visit_date_end', label: '访问日期结束', type: 'date' },
    { key: 'batch_no', label: '批次号', type: 'text', placeholder: '请输入批次号' },
    { key: 'appointment_no', label: '预约单号', type: 'text', placeholder: '请输入预约单号' },
    { key: 'import_source', label: '来源', type: 'text', placeholder: '请输入来源' }
  ];

  const columns: Column<VisitorLedger>[] = [
    {
      key: 'appointment_no',
      title: '预约单号',
      dataIndex: 'appointment_no',
      render: (text: any) => (
        <span className="font-mono text-sm text-primary-600">{text.appointment_no}</span>
      )
    },
    {
      key: 'batch_no',
      title: '批次号',
      dataIndex: 'batch_no',
      render: (r: any) => r.batch_no ? (
        <span className="font-mono text-sm text-gray-500">{r.batch_no}</span>
      ) : <span className="text-gray-300">-</span>
    },
    {
      key: 'visitor_name',
      title: '访客姓名',
      dataIndex: 'visitor_name',
    },
    {
      key: 'visitor_phone',
      title: '访客电话',
      dataIndex: 'visitor_phone',
      render: (r: any) => maskPhone(r.visitor_phone)
    },
    {
      key: 'host_department',
      title: '被访部门',
      dataIndex: 'host_department',
    },
    {
      key: 'visit_date',
      title: '访问日期',
      dataIndex: 'visit_date',
    },
    {
      key: 'final_status',
      title: '最终状态',
      dataIndex: 'final_status',
      render: (r: any) => <StatusBadge status={r.final_status} />
    },
    {
      key: 'processing_result',
      title: '处理结果',
      dataIndex: 'processing_result',
      render: (r: any) => r.processing_result || '-'
    },
    {
      key: 'reception_confirm_status',
      title: '接待状态',
      dataIndex: 'reception_confirm_status',
      render: (r: any) => {
        if (r.reception_confirm_status === 'CONFIRMED') {
          return (
            <span className="inline-flex items-center px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
              <CheckCircle className="w-3 h-3 mr-1" />
              已确认
            </span>
          );
        }
        return (
          <span className="inline-flex items-center px-2 py-1 text-xs font-medium rounded-full bg-yellow-100 text-yellow-800">
            <Clock className="w-3 h-3 mr-1" />
            待确认
          </span>
        );
      }
    },
    {
      key: 'departure_archive_status',
      title: '离场状态',
      dataIndex: 'departure_archive_status',
      render: (r: any) => {
        if (r.departure_archive_status === 'ARCHIVED') {
          return (
            <span className="inline-flex items-center px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
              <CheckCircle className="w-3 h-3 mr-1" />
              已归档
            </span>
          );
        }
        return (
          <span className="inline-flex items-center px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-800">
            <Clock className="w-3 h-3 mr-1" />
            待归档
          </span>
        );
      }
    },
    {
      key: 'import_source',
      title: '来源',
      dataIndex: 'import_source',
      render: (r: any) => r.import_source || '手动录入'
    },
    {
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at',
      render: (r: any) => formatDateTime(r.created_at)
    },
    {
      key: 'action',
      title: '操作',
      render: (r: any) => (
        <button
          onClick={() => handleViewDetail(r.appointment_id)}
          className="text-primary-600 hover:text-primary-700 text-sm font-medium flex items-center"
        >
          <Eye className="w-4 h-4 mr-1" />
          详情
        </button>
      )
    }
  ];

  const getStatistics = () => {
    const stats = {
      total: total,
      confirmed: records.filter(r => r.reception_confirm_status === 'CONFIRMED').length,
      archived: records.filter(r => r.departure_archive_status === 'ARCHIVED').length,
      exceptions: records.filter(r =>
        r.final_status === 'REJECTED' ||
        r.final_status === 'OVERDUE' ||
        r.final_status === 'RETURNED_FOR_CORRECTION'
      ).length
    };
    return stats;
  };

  const stats = getStatistics();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">审计记录台账</h1>
          <p className="text-sm text-gray-500 mt-1">沉淀所有访客预约的处理结果，支持追溯和审计</p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={handleExport}
            className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-lg shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
          >
            <Download className="w-4 h-4 mr-2" />
            导出Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center">
            <div className="p-2 rounded-lg bg-blue-100">
              <FileText className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">总记录数</p>
              <p className="text-2xl font-bold text-gray-900">{total}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center">
            <div className="p-2 rounded-lg bg-green-100">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">已接待</p>
              <p className="text-2xl font-bold text-gray-900">{stats.confirmed}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center">
            <div className="p-2 rounded-lg bg-purple-100">
              <FileText className="h-6 w-6 text-purple-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">已归档</p>
              <p className="text-2xl font-bold text-gray-900">{stats.archived}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center">
            <div className="p-2 rounded-lg bg-red-100">
              <AlertTriangle className="h-6 w-6 text-red-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">异常记录</p>
              <p className="text-2xl font-bold text-gray-900">{stats.exceptions}</p>
            </div>
          </div>
        </div>
      </div>

      <FilterBar
        fields={filterConfig}
        onFilter={handleSearch}
        onReset={handleReset}
      />

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <DataTable
          columns={columns}
          data={records}
          loading={loading}
          rowKey="id"
          emptyText="暂无审计记录"
          pagination={{
            current: page,
            pageSize: pageSize,
            total: total,
            onChange: handlePageChange
          }}
        />
      </div>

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
