import { useState, useEffect } from 'react';
import { useNavigate } from '@remix-run/react';
import { Search, FileText, Filter, Download, Eye, Clock, User, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { useAuth } from '~/utils/hooks/useAuth';
import { api } from '~/utils/api';
import { formatDateTime, getStatusName, getStatusColor, maskPhone, maskIdCard } from '~/utils/helpers';
import type { VisitorLedger, PaginationResponse } from '~/utils/types';
import DataTable from '~/components/DataTable';
import FilterBar from '~/components/FilterBar';
import StatusBadge from '~/components/StatusBadge';

export default function AuditRecordsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [records, setRecords] = useState<VisitorLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({
    visitor_name: '',
    visitor_phone: '',
    host_department: '',
    final_status: '',
    visit_date_start: '',
    visit_date_end: '',
    batch_no: '',
    appointment_no: '',
    reception_confirm_status: '',
    departure_archive_status: '',
    import_source: ''
  });

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        page_size: pageSize.toString(),
        ...Object.fromEntries(Object.entries(filters).filter(([_, v]) => v !== ''))
      });
      const response = await api.get<PaginationResponse<VisitorLedger>>(`/ledger?${params}`);
      setRecords(response.data.items);
      setTotal(response.data.total);
    } catch (error) {
      console.error('获取审计记录失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [page, filters]);

  const handleSearch = (newFilters: typeof filters) => {
    setFilters(newFilters);
    setPage(1);
  };

  const handleReset = () => {
    setFilters({
      visitor_name: '',
      visitor_phone: '',
      host_department: '',
      final_status: '',
      visit_date_start: '',
      visit_date_end: '',
      batch_no: '',
      appointment_no: '',
      reception_confirm_status: '',
      departure_archive_status: '',
      import_source: ''
    });
    setPage(1);
  };

  const handleViewDetail = (id: number) => {
    navigate(`/appointments/${id}`);
  };

  const handleExport = async () => {
    try {
      const params = new URLSearchParams({
        ...Object.fromEntries(Object.entries(filters).filter(([_, v]) => v !== ''))
      });
      window.open(`http://localhost:8006/api/v1/ledger/export?${params}`, '_blank');
    } catch (error) {
      console.error('导出失败:', error);
    }
  };

  const filterConfig = [
    { key: 'visitor_name', label: '访客姓名', type: 'text', placeholder: '请输入访客姓名' },
    { key: 'visitor_phone', label: '访客电话', type: 'text', placeholder: '请输入访客电话' },
    { key: 'host_department', label: '被访部门', type: 'text', placeholder: '请输入被访部门' },
    { key: 'final_status', label: '最终状态', type: 'select', options: [
      { value: 'DRAFT', label: '草稿' },
      { value: 'PENDING_REVIEW', label: '待审核' },
      { value: 'UNDER_REVIEW', label: '审核中' },
      { value: 'PENDING_FINAL_REVIEW', label: '待复核' },
      { value: 'APPROVED', label: '审核通过' },
      { value: 'REJECTED', label: '已拒绝' },
      { value: 'RETURNED_FOR_CORRECTION', label: '退回补正' },
      { value: 'RECEPTION_CONFIRMED', label: '接待确认' },
      { value: 'DEPARTURE_ARCHIVED', label: '离场归档' },
      { value: 'OVERDUE', label: '已超期' },
      { value: 'CANCELLED', label: '已取消' }
    ]},
    { key: 'visit_date_start', label: '访问日期开始', type: 'date' },
    { key: 'visit_date_end', label: '访问日期结束', type: 'date' },
    { key: 'batch_no', label: '批次号', type: 'text', placeholder: '请输入批次号' },
    { key: 'appointment_no', label: '预约单号', type: 'text', placeholder: '请输入预约单号' },
    { key: 'reception_confirm_status', label: '接待状态', type: 'select', options: [
      { value: 'PENDING', label: '待确认' },
      { value: 'CONFIRMED', label: '已确认' }
    ]},
    { key: 'departure_archive_status', label: '离场状态', type: 'select', options: [
      { value: 'PENDING', label: '待归档' },
      { value: 'ARCHIVED', label: '已归档' }
    ]},
    { key: 'import_source', label: '来源', type: 'text', placeholder: '请输入来源' }
  ];

  const columns = [
    {
      key: 'appointment_no',
      title: '预约单号',
      dataIndex: 'appointment_no',
      width: 180,
      render: (text: string) => (
        <span className="font-mono text-sm text-primary-600">{text}</span>
      )
    },
    {
      key: 'batch_no',
      title: '批次号',
      dataIndex: 'batch_no',
      width: 180,
      render: (text: string) => text ? (
        <span className="font-mono text-sm text-gray-500">{text}</span>
      ) : <span className="text-gray-300">-</span>
    },
    {
      key: 'visitor_name',
      title: '访客姓名',
      dataIndex: 'visitor_name',
      width: 100
    },
    {
      key: 'visitor_phone',
      title: '访客电话',
      dataIndex: 'visitor_phone',
      width: 130,
      render: (text: string) => maskPhone(text)
    },
    {
      key: 'host_department',
      title: '被访部门',
      dataIndex: 'host_department',
      width: 130
    },
    {
      key: 'visit_date',
      title: '访问日期',
      dataIndex: 'visit_date',
      width: 120
    },
    {
      key: 'final_status',
      title: '最终状态',
      dataIndex: 'final_status',
      width: 100,
      render: (status: string) => <StatusBadge status={status} />
    },
    {
      key: 'processing_result',
      title: '处理结果',
      dataIndex: 'processing_result',
      width: 100,
      render: (text: string) => text || '-'
    },
    {
      key: 'reception_confirm_status',
      title: '接待状态',
      dataIndex: 'reception_confirm_status',
      width: 100,
      render: (status: string) => {
        if (status === 'CONFIRMED') {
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
      width: 100,
      render: (status: string) => {
        if (status === 'ARCHIVED') {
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
      width: 120,
      render: (text: string) => text || '手动录入'
    },
    {
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at',
      width: 170,
      render: (text: string) => formatDateTime(text)
    },
    {
      key: 'action',
      title: '操作',
      dataIndex: 'id',
      width: 80,
      fixed: 'right' as const,
      render: (_: any, record: VisitorLedger) => (
        <button
          onClick={() => handleViewDetail(record.appointment_id)}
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
      total: records.length,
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
        filters={filters}
        config={filterConfig}
        onSearch={handleSearch}
        onReset={handleReset}
      />

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <DataTable
          columns={columns}
          dataSource={records}
          loading={loading}
          rowKey="id"
          pagination={{
            current: page,
            pageSize: pageSize,
            total: total,
            onChange: setPage
          }}
          scroll={{ x: 1600 }}
        />
      </div>
    </div>
  );
}
