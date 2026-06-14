import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Filter, ArrowRight } from 'lucide-react';
import useStore from '../store/useStore';
import StatusBadge from '../components/StatusBadge';
import BatchResultModal from '../components/BatchResultModal';
import type { RecordStatus, BatchResult } from '../../shared/types';
import { ROLE_MAP } from '../../shared/types';

const STATUS_TABS: { label: string; value: string }[] = [
  { label: '全部', value: '' },
  { label: '待提交', value: '待提交' },
  { label: '审核中', value: '审核中' },
  { label: '已退回', value: '已退回' },
  { label: '重新提交', value: '重新提交' },
  { label: '复核中', value: '复核中' },
  { label: '已归档', value: '已归档' },
];

const MODULE_OPTIONS = [
  { label: '全部模块', value: '' },
  { label: '损耗登记', value: '损耗登记' },
  { label: '盘点复核', value: '盘点复核' },
  { label: '损耗记录登记', value: '损耗记录登记' },
];

function getDeadlineStyle(deadline: string) {
  const now = Date.now();
  const dl = new Date(deadline).getTime();
  const diff = dl - now;
  const hours = diff / (1000 * 60 * 60);
  if (hours < 0) return 'text-red-600 font-semibold';
  if (hours < 48) return 'text-warning-600 font-semibold';
  return 'text-gray-600';
}

function formatDeadline(deadline: string) {
  const now = Date.now();
  const dl = new Date(deadline).getTime();
  const diff = dl - now;
  const hours = Math.abs(diff / (1000 * 60 * 60));
  const d = Math.floor(hours / 24);
  const h = Math.floor(hours % 24);

  if (diff < 0) return `逾期 ${d}天${h}小时`;
  if (diff < 48 * 60 * 60 * 1000) return `剩余 ${d}天${h}小时`;
  return new Date(deadline).toLocaleDateString('zh-CN');
}

export default function RecordsPage() {
  const {
    records,
    filters,
    selectedIds,
    stats,
    loading,
    user,
    fetchRecords,
    fetchStats,
    toggleSelectId,
    clearSelectedIds,
    setFilters,
    batchProcess,
  } = useStore();

  const [keyword, setKeyword] = useState(filters.keyword || '');
  const [moduleFilter, setModuleFilter] = useState(filters.module || '');
  const [batchResults, setBatchResults] = useState<BatchResult[] | null>(null);

  useEffect(() => {
    fetchRecords();
    fetchStats();
  }, []);

  useEffect(() => {
    fetchRecords();
  }, [filters]);

  const handleStatusTab = (status: string) => {
    setFilters({ ...filters, status: status || undefined });
  };

  const handleSearch = () => {
    setFilters({ ...filters, keyword: keyword || undefined });
  };

  const handleModuleChange = (value: string) => {
    setModuleFilter(value);
    setFilters({ ...filters, module: value || undefined });
  };

  const handleBatchAction = async (action: string) => {
    if (selectedIds.length === 0) return;
    try {
      const results = await batchProcess(selectedIds, action);
      setBatchResults(results);
    } catch {
      // error handled in store
    }
  };

  const userRole = user ? ROLE_MAP[user.username] || user.role : '';

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    records.forEach((r) => {
      counts[r.status] = (counts[r.status] || 0) + 1;
    });
    return counts;
  }, [records]);

  const batchActions = useMemo(() => {
    const actions: { label: string; action: string; color: string }[] = [];
    if (userRole === '损耗登记员') {
      actions.push({ label: '批量提交', action: 'submit', color: 'bg-primary-600 hover:bg-primary-700' });
    }
    if (userRole === '损耗审核主管') {
      actions.push({ label: '批量审核', action: 'approve', color: 'bg-primary-600 hover:bg-primary-700' });
      actions.push({ label: '批量退回', action: 'reject', color: 'bg-warning-600 hover:bg-warning-700' });
    }
    if (userRole === '生鲜超市复核负责人') {
      actions.push({ label: '批量归档', action: 'archive', color: 'bg-primary-600 hover:bg-primary-700' });
      actions.push({ label: '批量退回', action: 'reject', color: 'bg-warning-600 hover:bg-warning-700' });
    }
    return actions;
  }, [userRole]);

  const allSelected = records.length > 0 && records.every((r) => selectedIds.includes(r.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      clearSelectedIds();
    } else {
      const ids = records.map((r) => r.id);
      useStore.setState({ selectedIds: ids });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 flex-wrap">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => handleStatusTab(tab.value)}
            className={`px-4 py-2 text-sm rounded-lg transition-colors ${
              (filters.status || '') === tab.value
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            {tab.label}
            {tab.value && statusCounts[tab.value] !== undefined && (
              <span className="ml-1.5 text-xs opacity-80">({statusCounts[tab.value]})</span>
            )}
          </button>
        ))}
      </div>

      {stats && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {STATUS_TABS.filter((t) => t.value).map((tab) => (
            <div key={tab.value} className="bg-white rounded-lg border border-gray-200 p-3 text-center">
              <div className="text-2xl font-bold text-primary-700">{stats[tab.value] || 0}</div>
              <div className="text-xs text-gray-500 mt-1">{tab.label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="搜索商品名称或编号..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
        </div>
        <button
          onClick={handleSearch}
          className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700 transition-colors"
        >
          搜索
        </button>
        <div className="relative">
          <Filter size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <select
            value={moduleFilter}
            onChange={(e) => handleModuleChange(e.target.value)}
            className="pl-9 pr-8 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 appearance-none bg-white cursor-pointer"
          >
            {MODULE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                </th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">编号</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">商品名称</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">损耗数量</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">损耗金额</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">异常原因</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">状态</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">业务模块</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">当前处理人</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">截止时间</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && records.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-gray-400">
                    加载中...
                  </td>
                </tr>
              )}
              {!loading && records.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-gray-400">
                    暂无记录
                  </td>
                </tr>
              )}
              {records.map((record) => (
                <tr key={record.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(record.id)}
                      onChange={() => toggleSelectId(record.id)}
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-mono text-xs">{record.recordNo}</td>
                  <td className="px-4 py-3 text-gray-800 font-medium">{record.productName}</td>
                  <td className="px-4 py-3 text-gray-700">{record.lossQuantity}</td>
                  <td className="px-4 py-3 text-gray-700">¥{record.lossAmount.toFixed(2)}</td>
                  <td className="px-4 py-3 text-gray-600 max-w-[200px] truncate">{record.lossReason}</td>
                  <td className="px-4 py-3"><StatusBadge status={record.status} /></td>
                  <td className="px-4 py-3 text-gray-600">{record.businessModule}</td>
                  <td className="px-4 py-3 text-gray-600">{record.currentHandler}</td>
                  <td className={`px-4 py-3 ${getDeadlineStyle(record.deadline)}`}>
                    {formatDeadline(record.deadline)}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/records/${record.id}`}
                      className="inline-flex items-center gap-1 text-primary-600 hover:text-primary-700 text-sm"
                    >
                      查看详情 <ArrowRight size={14} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white rounded-lg shadow-xl border border-gray-200 px-6 py-3 flex items-center gap-4 z-40">
          <span className="text-sm text-gray-600">
            已选择 <strong className="text-primary-700">{selectedIds.length}</strong> 条记录
          </span>
          <button
            onClick={clearSelectedIds}
            className="text-sm text-gray-400 hover:text-gray-600"
          >
            取消选择
          </button>
          <div className="w-px h-6 bg-gray-200" />
          {batchActions.map((ba) => (
            <button
              key={ba.action}
              onClick={() => handleBatchAction(ba.action)}
              className={`px-4 py-1.5 text-sm text-white rounded-lg transition-colors ${ba.color}`}
            >
              {ba.label}
            </button>
          ))}
        </div>
      )}

      {batchResults && (
        <BatchResultModal
          results={batchResults}
          onClose={() => setBatchResults(null)}
        />
      )}
    </div>
  );
}
