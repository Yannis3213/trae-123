import { useState, useEffect, useMemo, useTransition } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Search, History, User, Clock, FileText,
  CheckCircle, XCircle, AlertCircle, Send, Archive,
  RefreshCw, Filter
} from 'lucide-react';
import { complaintAPI } from '../services/api';

export default function AuditTrail() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [searchId, setSearchId] = useState('');
  const [searchedLogs, setSearchedLogs] = useState(null);
  const [allLogs, setAllLogs] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [, startTransition] = useTransition();

  const fetchAllLogs = async () => {
    try {
      setLoading(true);
      const listRes = await complaintAPI.getList();
      const complaints = listRes.data.data || listRes.data || [];
      
      const allLogsPromises = complaints.map(async (complaint) => {
        try {
          const logsRes = await complaintAPI.getAuditLogs(complaint.id);
          const logs = logsRes.data.data || logsRes.data || [];
          return logs.map(log => ({
            ...log,
            complaint_id: complaint.id,
            complaintNo: complaint.complaintNo || complaint.complaint_no || complaint.id,
          }));
        } catch (err) {
          console.error(`加载客诉 ${complaint.id} 日志失败:`, err);
          return [];
        }
      });
      
      const results = await Promise.all(allLogsPromises);
      const flattened = results.flat();
      flattened.sort((a, b) => new Date(b.createdAt || b.created_at) - new Date(a.createdAt || a.created_at));
      startTransition(() => {
        setAllLogs(flattened);
        setSearchedLogs(null);
      });
    } catch (error) {
      console.error('加载审计日志失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchId.trim()) {
      fetchAllLogs();
      return;
    }
    try {
      setLoading(true);
      const logsRes = await complaintAPI.getAuditLogs(searchId.trim());
      let logs = logsRes.data.data || logsRes.data || [];
      logs = logs.map(log => ({
        ...log,
        complaint_id: searchId.trim(),
        complaint_no: searchId.trim(),
      }));
      startTransition(() => {
        setSearchedLogs(logs);
        setAllLogs([]);
      });
    } catch (error) {
      console.error('查询审计日志失败:', error);
      alert('查询失败: ' + (error.response?.data?.detail || error.message));
      setSearchedLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadAllLogs = async () => {
      try {
        setLoading(true);
        const listRes = await complaintAPI.getList();
        const complaints = listRes.data.data || listRes.data || [];
        
        const allLogsPromises = complaints.map(async (complaint) => {
          try {
            const logsRes = await complaintAPI.getAuditLogs(complaint.id);
            const logs = logsRes.data.data || logsRes.data || [];
            return logs.map(log => ({
              ...log,
              complaint_id: complaint.id,
              complaintNo: complaint.complaintNo || complaint.complaint_no || complaint.id,
            }));
          } catch (err) {
            console.error(`加载客诉 ${complaint.id} 日志失败:`, err);
            return [];
          }
        });
        
        const results = await Promise.all(allLogsPromises);
        const flattened = results.flat();
        flattened.sort((a, b) => new Date(b.createdAt || b.created_at) - new Date(a.createdAt || a.created_at));
        if (!cancelled) {
          startTransition(() => {
            setAllLogs(flattened);
            setSearchedLogs(null);
          });
        }
      } catch (error) {
        if (!cancelled) {
          console.error('加载审计日志失败:', error);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadAllLogs();

    return () => {
      cancelled = true;
    };
  }, []);

  const auditLogs = useMemo(() => {
    if (searchedLogs !== null) {
      return searchedLogs;
    }
    if (activeFilter === 'all') {
      return allLogs;
    }
    return allLogs.filter(log => log.action === activeFilter);
  }, [searchedLogs, allLogs, activeFilter]);

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN');
  };

  const getActionLabel = (action) => {
    const labels = {
      create: '创建',
      update: '更新',
      submit: '提交审核',
      approve: '审核通过',
      reject: '退回补正',
      archive: '归档办结',
    };
    return labels[action] || action;
  };

  const getActionIcon = (action) => {
    const icons = {
      create: FileText,
      update: RefreshCw,
      submit: Send,
      approve: CheckCircle,
      reject: XCircle,
      archive: Archive,
    };
    return icons[action] || History;
  };

  const getActionColor = (action) => {
    const colors = {
      create: 'bg-blue-500',
      update: 'bg-gray-500',
      submit: 'bg-yellow-500',
      approve: 'bg-green-500',
      reject: 'bg-red-500',
      archive: 'bg-purple-500',
    };
    return colors[action] || 'bg-gray-400';
  };

  const getActionBgColor = (action) => {
    const colors = {
      create: 'bg-blue-100 text-blue-800',
      update: 'bg-gray-100 text-gray-800',
      submit: 'bg-yellow-100 text-yellow-800',
      approve: 'bg-green-100 text-green-800',
      reject: 'bg-red-100 text-red-800',
      archive: 'bg-purple-100 text-purple-800',
    };
    return colors[action] || 'bg-gray-100 text-gray-800';
  };

  const actionFilters = [
    { key: 'all', label: '全部' },
    { key: 'create', label: '创建' },
    { key: 'update', label: '更新' },
    { key: 'submit', label: '提交审核' },
    { key: 'approve', label: '审核通过' },
    { key: 'reject', label: '退回补正' },
    { key: 'archive', label: '归档办结' },
  ];

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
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
              <History className="text-primary-600" size={28} />
              审计轨迹
            </h1>
          </div>
        </div>

        <div className="card p-6 mb-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[300px]">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="输入客诉ID查询特定客诉的审计轨迹..."
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                onKeyPress={handleKeyPress}
                className="input-field pl-10"
              />
            </div>
            <button
              onClick={handleSearch}
              disabled={loading}
              className="btn-primary flex items-center gap-2"
            >
              {loading ? (
                <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
              ) : (
                <Search size={16} />
              )}
              查询
            </button>
            <button
              onClick={() => {
                setSearchId('');
                fetchAllLogs();
              }}
              className="btn-secondary flex items-center gap-2"
            >
              <RefreshCw size={16} />
              显示全部
            </button>
          </div>

          {!searchId && (
            <div className="mt-4 pt-4 border-t border-gray-200">
              <div className="flex items-center gap-2 mb-2">
                <Filter size={16} className="text-gray-500" />
                <span className="text-sm font-medium text-gray-600">操作类型筛选:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {actionFilters.map((filter) => (
                  <button
                    key={filter.key}
                    onClick={() => setActiveFilter(filter.key)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      activeFilter === filter.key
                        ? 'bg-primary-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="card p-6">
          {loading ? (
            <div className="p-12 text-center text-gray-500">
              <div className="animate-spin w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full mx-auto mb-4"></div>
              加载中...
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-12 text-center text-gray-500">
              <AlertCircle size={48} className="mx-auto text-gray-300 mb-4" />
              <p className="text-lg font-medium text-gray-600 mb-1">暂无审计记录</p>
              <p className="text-sm text-gray-400">
                {searchId ? '未找到该客诉的审计记录' : '系统中暂无任何操作记录'}
              </p>
            </div>
          ) : (
            <div className="relative">
              {auditLogs.map((log, index) => {
                const ActionIcon = getActionIcon(log.action);
                return (
                  <div key={log.id || index} className="flex gap-4 pb-8 relative animate-slideIn" style={{ animationDelay: `${index * 0.05}s` }}>
                    {index < auditLogs.length - 1 && (
                      <div className="timeline-line absolute left-[7px] top-8 bottom-0" />
                    )}
                    <div className="flex-shrink-0 z-10">
                      <div className={`w-4 h-4 rounded-full ${getActionColor(log.action)} border-2 border-white shadow`} />
                    </div>
                    <div className="flex-1 min-w-0 pb-2">
                      <div className="flex flex-wrap items-center gap-3 mb-2">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getActionBgColor(log.action)}`}>
                          <ActionIcon size={12} className="mr-1" />
                          {getActionLabel(log.action)}
                        </span>
                        {log.complaintNo && (
                          <button
                            onClick={() => navigate(`/complaints/${log.complaint_id}`)}
                            className="text-sm text-primary-600 hover:text-primary-800 font-medium flex items-center gap-1"
                          >
                            <FileText size={14} />
                            {log.complaintNo}
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500 mb-2">
                        <span className="flex items-center gap-1">
                          <User size={14} />
                          <span className="font-medium text-gray-700">{log.operator || '系统'}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock size={14} />
                          {formatDateTime(log.createdAt || log.created_at)}
                        </span>
                      </div>
                      {log.remark && (
                        <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-600 border border-gray-100">
                          <span className="font-medium text-gray-700">备注: </span>
                          {log.remark}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {!loading && auditLogs.length > 0 && (
          <div className="mt-4 text-sm text-gray-500 flex items-center gap-2">
            <History size={14} />
            共 {auditLogs.length} 条操作记录
          </div>
        )}
      </div>
    </div>
  );
}
