import { useState, useEffect, useTransition } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Filter, Calendar, User, FileText, AlertTriangle, Hash, Clock } from 'lucide-react';
import { complaintAPI } from '../services/api';
import StatusBadge from '../components/StatusBadge';

const statusTabs = [
  { key: '', label: '全部' },
  { key: 'pending_correction', label: '待补正' },
  { key: 'under_review', label: '复核中' },
  { key: 'pending_archive', label: '待归档' },
  { key: 'completed', label: '办结' },
];

export default function ComplaintList() {
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('');
  const [searchText, setSearchText] = useState('');
  const [, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      try {
        setLoading(true);
        const params = {};
        if (activeTab) params.status = activeTab;
        if (searchText.trim()) params.search = searchText.trim();
        const response = await complaintAPI.getList(params);
        if (!cancelled) {
          startTransition(() => {
            const data = response.data.data || response.data || [];
            setComplaints(data);
          });
        }
      } catch (error) {
        if (!cancelled) {
          console.error('加载客诉列表失败:', error);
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
  }, [activeTab, searchText]);

  const checkOverdue = (item) => {
    if (!item || item.status === 'completed') return false;
    return item.isOverdue === true;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN');
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FileText className="text-primary-600" size={28} />
            客诉整改单列表
          </h1>
          <button
            onClick={() => navigate('/import')}
            className="btn-primary flex items-center gap-2"
          >
            <Plus size={18} />
            批量导入
          </button>
        </div>

        <div className="card p-6 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 border-b border-gray-200">
              {statusTabs.map((tab) => (
                <button
                  key={tab.key || 'all'}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-4 py-2 text-sm transition-colors ${
                    activeTab === tab.key
                      ? 'tab-active'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="搜索客诉编号、产品型号..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="input-field pl-10 w-72"
              />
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
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      客诉编号
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      产品型号
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      批次
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      客诉类型
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      状态
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      处理人
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      到期日
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      创建时间
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {complaints.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-12 text-center text-gray-500">
                        暂无数据
                      </td>
                    </tr>
                  ) : (
                    complaints.map((item) => {
                      const isOverdue = checkOverdue(item);
                      return (
                        <tr
                          key={item.id}
                          onClick={() => navigate(`/complaints/${item.id}`)}
                          className={`cursor-pointer transition-all hover:bg-gray-50 ${
                            isOverdue ? 'overdue' : ''
                          }`}
                        >
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="font-medium text-primary-600">
                              {item.complaintNo || item.id}
                            </div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-gray-700">
                            {item.productModel || '-'}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-gray-700">
                            <div className="flex items-center gap-1">
                              <Hash size={14} className="text-gray-400" />
                              {item.batchNo || '-'}
                            </div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-gray-700">
                            {item.complaintType || '-'}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <StatusBadge status={item.status} />
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-gray-700">
                            <div className="flex items-center gap-1">
                              <User size={14} className="text-gray-400" />
                              {item.currentHandler || '-'}
                            </div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <Calendar size={14} className={`${isOverdue ? 'text-red-500' : 'text-gray-400'}`} />
                              <span className={isOverdue ? 'text-red-600 font-medium' : 'text-gray-700'}>
                                {formatDate(item.dueDate)}
                              </span>
                              {isOverdue && (
                                <AlertTriangle size={14} className="text-red-500" />
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-gray-500 text-sm">
                            <div className="flex items-center gap-1">
                              <Clock size={14} className="text-gray-400" />
                              {formatDate(item.createdAt)}
                            </div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <button className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                              查看详情
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-4 text-sm text-gray-500 flex items-center gap-2">
          <Filter size={14} />
          共 {complaints.length} 条记录
          {complaints.some(c => checkOverdue(c)) && (
            <span className="text-red-500 flex items-center gap-1 ml-4">
              <AlertTriangle size={14} />
              存在逾期未处理的客诉单
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
