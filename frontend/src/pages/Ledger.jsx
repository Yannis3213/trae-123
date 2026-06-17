import { useState, useEffect, useTransition } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, BookOpen, Hash, Tag, FileText, AlertTriangle,
  Clock, CheckCircle, XCircle, Filter, RefreshCw, ChevronDown, ChevronUp, User
} from 'lucide-react';
import { ledgerAPI } from '../services/api';

export default function Ledger() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [ledgerData, setLedgerData] = useState([]);
  const [expandedRows, setExpandedRows] = useState(new Set());
  const [activeFilter, setActiveFilter] = useState('all');
  const [, startTransition] = useTransition();

  const fetchData = async () => {
    try {
      setLoading(true);
      const response = await ledgerAPI.getList();
      const data = response.data.data || response.data || [];
      startTransition(() => {
        setLedgerData(data);
      });
    } catch (error) {
      console.error('加载台账数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      try {
        setLoading(true);
        const response = await ledgerAPI.getList();
        const data = response.data.data || response.data || [];
        if (!cancelled) {
          startTransition(() => {
            setLedgerData(data);
          });
        }
      } catch (error) {
        if (!cancelled) {
          console.error('加载台账数据失败:', error);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      cancelled = true;
    };
  }, []);

  const ROLE_NAME_MAP = {
    registrar: '客诉整改登记员',
    supervisor: '客诉整改审核主管',
    manager: '电子元器件工厂复核负责人',
    material: '物料员',
    quality: '品质工程师',
    production: '生产经理',
  };

  const displayValue = (val, fallback = '-') => {
    if (val === null || val === undefined || val === '') return fallback;
    return val;
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN');
  };

  const toggleRow = (id) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const getSourceTypeColor = (type) => {
    if (type && type.includes('重复')) return 'bg-yellow-100 text-yellow-800';
    if (type && type.includes('客户')) return 'bg-blue-100 text-blue-800';
    if (type && type.includes('内部')) return 'bg-purple-100 text-purple-800';
    if (type && type.includes('批量')) return 'bg-green-100 text-green-800';
    return 'bg-gray-100 text-gray-800';
  };

  const filteredData = activeFilter === 'all'
    ? ledgerData
    : activeFilter === 'duplicate'
    ? ledgerData.filter(item => item.duplicateBlocked || item.is_duplicate)
    : ledgerData.filter(item => !(item.duplicateBlocked || item.is_duplicate));

  const stats = {
    total: ledgerData.length,
    duplicate: ledgerData.filter(item => item.duplicateBlocked || item.is_duplicate).length,
    normal: ledgerData.filter(item => !(item.duplicateBlocked || item.is_duplicate)).length,
  };

  const filters = [
    { key: 'all', label: '全部', count: stats.total },
    { key: 'normal', label: '正常导入', count: stats.normal },
    { key: 'duplicate', label: '重复拦截', count: stats.duplicate },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/complaints')}
              className="btn-secondary flex items-center gap-2"
            >
              <ArrowLeft size={18} />
              返回列表
            </button>
            <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
              <BookOpen className="text-primary-600" size={28} />
              线下台账
            </h1>
          </div>
          <button
            onClick={fetchData}
            disabled={loading}
            className="btn-secondary flex items-center gap-2"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            刷新
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="card p-6 border-l-4 border-primary-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500 mb-1">总记录数</p>
                <p className="text-3xl font-bold text-primary-600">{stats.total}</p>
              </div>
              <FileText size={40} className="text-primary-500 opacity-20" />
            </div>
          </div>
          <div className="card p-6 border-l-4 border-green-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500 mb-1">正常导入</p>
                <p className="text-3xl font-bold text-green-600">{stats.normal}</p>
              </div>
              <CheckCircle size={40} className="text-green-500 opacity-20" />
            </div>
          </div>
          <div className="card p-6 border-l-4 border-yellow-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500 mb-1">重复拦截</p>
                <p className="text-3xl font-bold text-yellow-600">{stats.duplicate}</p>
              </div>
              <AlertTriangle size={40} className="text-yellow-500 opacity-20" />
            </div>
          </div>
        </div>

        <div className="card p-4 mb-6">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-gray-500" />
            <span className="text-sm font-medium text-gray-600 mr-2">筛选:</span>
            <div className="flex gap-2">
              {filters.map((filter) => (
                <button
                  key={filter.key}
                  onClick={() => setActiveFilter(filter.key)}
                  className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                    activeFilter === filter.key
                      ? 'bg-primary-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {filter.label}
                  <span className={`px-1.5 py-0.5 rounded text-xs ${
                    activeFilter === filter.key
                      ? 'bg-white bg-opacity-20'
                      : 'bg-gray-200'
                  }`}>
                    {filter.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-gray-500">
              <div className="animate-spin w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full mx-auto mb-4"></div>
              加载中...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-10">
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      批次号
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      来源类型
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      原文
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      差异
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      重复拦截
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      操作人
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      导入时间
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                        暂无数据
                      </td>
                    </tr>
                  ) : (
                    filteredData.map((item) => {
                      const isExpanded = expandedRows.has(item.id);
                      const isDuplicate = item.duplicateBlocked || item.is_duplicate || item.duplicate_blocked;
                      return (
                        <>
                          <tr
                            key={item.id}
                            className={`hover:bg-gray-50 transition-colors cursor-pointer ${
                              isDuplicate ? 'bg-yellow-50' : ''
                            }`}
                            onClick={() => toggleRow(item.id)}
                          >
                            <td className="px-4 py-4">
                              {isExpanded ? (
                                <ChevronUp size={16} className="text-gray-400" />
                              ) : (
                                <ChevronDown size={16} className="text-gray-400" />
                              )}
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <Hash size={14} className="text-primary-600" />
                                <span className="font-medium text-primary-600">
                                  {displayValue(item.batchNo, item.id)}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getSourceTypeColor(item.sourceType)}`}>
                                <Tag size={10} className="mr-1" />
                                {displayValue(item.sourceType)}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-sm text-gray-700 max-w-xs">
                              <div className="truncate" title={displayValue(item.originalText, '')}>
                                {displayValue(item.originalText)}
                              </div>
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-700 max-w-xs">
                              {item.difference ? (
                                <span className="text-orange-600 font-medium">{item.difference}</span>
                              ) : (
                                <span className="text-gray-300">-</span>
                              )}
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap">
                              {isDuplicate ? (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                                  <AlertTriangle size={10} className="mr-1" />
                                  已拦截
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                  <CheckCircle size={10} className="mr-1" />
                                  正常
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                              <div className="flex items-center gap-1">
                                <User size={12} className="text-gray-400" />
                                {displayValue(item.operator)}
                              </div>
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                              <div className="flex items-center gap-1">
                                <Clock size={14} className="text-gray-400" />
                                {formatDateTime(item.importTime)}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-gray-50">
                              <td colSpan={8} className="px-4 py-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div>
                                    <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                                      <FileText size={14} />
                                      原文内容
                                    </h4>
                                    <div className="bg-white rounded-lg p-4 border border-gray-200 text-sm text-gray-600 whitespace-pre-wrap">
                                      {displayValue(item.originalText, '无')}
                                    </div>
                                  </div>
                                  <div>
                                    <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                                      <XCircle size={14} className="text-orange-500" />
                                      差异内容
                                    </h4>
                                    <div className={`rounded-lg p-4 border text-sm whitespace-pre-wrap ${
                                      item.difference
                                        ? 'bg-orange-50 border-orange-200 text-orange-800'
                                        : 'bg-white border-gray-200 text-gray-300'
                                    }`}>
                                      {item.difference || '无差异'}
                                    </div>
                                  </div>
                                  <div>
                                    <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                                      <User size={14} className="text-blue-500" />
                                      操作人身份
                                    </h4>
                                    <div className="bg-blue-50 rounded-lg p-4 border border-blue-200 text-sm text-blue-800">
                                      {item.operator
                                        ? `${item.operator}（${ROLE_NAME_MAP[item.operatorRole] || item.operatorRole || '-'}）`
                                        : <span className="text-blue-400">未记录</span>
                                      }
                                    </div>
                                  </div>
                                  {(isDuplicate || item.duplicateReason) && (
                                    <div>
                                      {isDuplicate ? (
                                        <>
                                          <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                                            <AlertTriangle size={14} className="text-yellow-500" />
                                            重复拦截信息
                                          </h4>
                                          <div className="bg-yellow-50 rounded-lg p-4 border border-yellow-200 text-sm text-yellow-800 font-medium">
                                            {displayValue(item.duplicateReason, '该记录因客诉编号重复已被拦截')}
                                          </div>
                                        </>
                                      ) : (
                                        <>
                                          <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                                            <XCircle size={14} className="text-red-500" />
                                            失败原因
                                          </h4>
                                          <div className="bg-red-50 rounded-lg p-4 border border-red-200 text-sm text-red-700 font-medium">
                                            {displayValue(item.duplicateReason, '导入失败，请检查必填字段')}
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {!loading && filteredData.length > 0 && (
          <div className="mt-4 text-sm text-gray-500 flex items-center gap-2">
            <BookOpen size={14} />
            共 {filteredData.length} 条记录
            {activeFilter !== 'all' && ` (已筛选，总计 ${ledgerData.length} 条)`}
          </div>
        )}
      </div>
    </div>
  );
}
