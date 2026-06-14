import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Filter, ArrowRight, Clock } from 'lucide-react';
import useStore from '../store/useStore';
import StatusBadge from '../components/StatusBadge';
import BatchResultModal from '../components/BatchResultModal';
import type { RecordStatus, BatchResult, WarningGroup } from '../../shared/types';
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

function getDeadlineStyle(deadline: string, warningGroup?: WarningGroup) {
  if (warningGroup === '逾期') return 'text-red-600 font-semibold';
  if (warningGroup === '临期') return 'text-[#E65100] font-semibold';
  return 'text-gray-600';
}

function formatDeadline(deadline: string, warningGroup?: WarningGroup, remainingHours?: number) {
  if (warningGroup === '逾期') {
    const h = Math.abs(remainingHours ?? 0);
    const d = Math.floor(h / 24);
    const hr = Math.floor(h % 24);
    return d > 0 ? `逾期 ${d}天${hr}小时` : `逾期 ${hr}小时`;
  }
  if (warningGroup === '临期') {
    const h = remainingHours ?? 0;
    const d = Math.floor(h / 24);
    const hr = Math.floor(h % 24);
    return d > 0 ? `剩余 ${d}天${hr}小时` : `剩余 ${hr}小时`;
  }
  return new Date(deadline).toLocaleDateString('zh-CN');
}

function getWarningBadgeStyle(group?: WarningGroup) {
  switch (group) {
    case '逾期':
      return 'bg-red-100 text-red-700 border-red-200';
    case '临期':
      return 'bg-[#FFF3E0] text-[#E65100] border-[#FFCC80]';
    default:
      return 'bg-[#E8F5E9] text-[#1B5E20] border-[#C8E6C9]';
  }
}

function formatRemainingHours(remainingHours?: number, group?: WarningGroup) {
  if (remainingHours === undefined || remainingHours === null) return '-';
  const h = remainingHours;
  if (group === '逾期') {
    const absH = Math.abs(h);
    return `已逾期${absH.toFixed(1)}小时`;
  }
  return `剩${h.toFixed(1)}小时`;
}

export default function RecordsPage() {
  const {
    records,
    myRecordsCount,
    filters,
    selectedIds,
    stats,
    loading,
    user,
    refreshAll,
    toggleSelectId,
    clearSelectedIds,
    setFilters,
    batchProcess,
    selectAllMyActionable,
    batchResults,
    showBatchModal,
    setBatchResults,
  } = useStore();

  const [keyword, setKeyword] = useState(filters.keyword || '');
  const [moduleFilter, setModuleFilter] = useState(filters.module || '');
  const queue = filters.queue || 'all';

  useEffect(() => {
    refreshAll();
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

  const handleQueueChange = (q: string) => {
    setFilters({ ...filters, queue: q });
  };

  const handleBatchAction = async (action: string) => {
    if (selectedIds.length === 0) return;
    try {
      await batchProcess(action);
    } catch {
    }
  };

  const userRole = user ? ROLE_MAP[user.username] || user.role : '';
  const username = user?.username || '';

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    records.forEach((r) => {
      counts[r.status] = (counts[r.status] || 0) + 1;
    });
    return counts;
  }, [records]);

  const statusCountsForStats = useMemo(() => {
    if (!stats) return {};
    if (queue === 'mine' && stats.myByStatus) {
      return stats.myByStatus;
    }
    return stats.byStatus || stats;
  }, [stats, queue]);

  const selectedStatuses = useMemo(() => {
    const s = new Set<string>();
    selectedIds.forEach((id) => {
      const r = records.find((x) => x.id === id);
      if (r) s.add(r.status);
    });
    return Array.from(s);
  }, [selectedIds, records]);

  const batchActions = useMemo(() => {
    const actions: { label: string; action: string; color: string; disabled?: boolean }[] = [];
    if (username === 'clerk01' || userRole === '损耗登记员') {
      const canSubmit = selectedStatuses.length > 0 && selectedStatuses.every((s) => s === '待提交' || s === '重新提交');
      const canResubmit = selectedStatuses.length > 0 && selectedStatuses.every((s) => s === '已退回');
      actions.push({
        label: '批量提交',
        action: 'submit',
        color: 'bg-primary-600 hover:bg-primary-700',
        disabled: !canSubmit,
      });
      actions.push({
        label: '批量重新提交',
        action: 'resubmit',
        color: 'bg-primary-600 hover:bg-primary-700',
        disabled: !canResubmit,
      });
    }
    if (username === 'supervisor01' || userRole === '损耗审核主管') {
      const canApprove = selectedStatuses.length > 0 && selectedStatuses.every((s) => s === '审核中');
      actions.push({
        label: '批量审核通过',
        action: 'approve',
        color: 'bg-primary-600 hover:bg-primary-700',
        disabled: !canApprove,
      });
      actions.push({
        label: '批量退回',
        action: 'reject',
        color: 'bg-[#E65100] hover:bg-[#BF360C]',
        disabled: !canApprove,
      });
    }
    if (username === 'reviewer01' || userRole === '生鲜超市复核负责人') {
      const canArchive = selectedStatuses.length > 0 && selectedStatuses.every((s) => s === '复核中');
      actions.push({
        label: '批量归档',
        action: 'archive',
        color: 'bg-primary-600 hover:bg-primary-700',
        disabled: !canArchive,
      });
      actions.push({
        label: '批量退回',
        action: 'reject',
        color: 'bg-[#E65100] hover:bg-[#BF360C]',
        disabled: !canArchive,
      });
    }
    return actions;
  }, [username, userRole, selectedStatuses]);

  const myActionableRecords = records.filter((r) => r.isMyTask && r.canAct && !r.isOverdue);
  const allMyActionableSelected =
    myActionableRecords.length > 0 && myActionableRecords.every((r) => selectedIds.includes(r.id));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 flex-wrap">
        <div className="inline-flex bg-white rounded-lg border border-gray-200 overflow-hidden">
          <button
            onClick={() => handleQueueChange('all')}
            className={`px-4 py-2 text-sm transition-colors ${
              queue === 'all' || queue === undefined
                ? 'bg-primary-600 text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            全部待办
          </button>
          <button
            onClick={() => handleQueueChange('mine')}
            className={`px-4 py-2 text-sm transition-colors border-l border-gray-200 ${
              queue === 'mine'
                ? 'bg-primary-600 text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            我待办 ({myRecordsCount})
          </button>
        </div>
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
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="text-3xl font-bold text-[#1B5E20]">{stats.myPending || 0}</div>
            <div className="text-sm text-gray-500 mt-1">我待办数</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="text-3xl font-bold text-red-600">
              {queue === 'mine' ? (stats.myOverdue || 0) : (stats.overdueCount || 0)}
            </div>
            <div className="text-sm text-gray-500 mt-1">{queue === 'mine' ? '我的逾期' : '逾期数'}</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="text-3xl font-bold text-primary-700">{records.length}</div>
            <div className="text-sm text-gray-500 mt-1">{queue === 'mine' ? '我的总数' : '总数'}</div>
          </div>
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {STATUS_TABS.filter((t) => t.value).map((tab) => (
            <div key={tab.value} className="bg-white rounded-lg border border-gray-200 p-3 text-center">
              <div className="text-2xl font-bold text-primary-700">{statusCountsForStats[tab.value] || 0}</div>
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
                <th className="px-4 py-3 text-left w-10">
                  <input
                    type="checkbox"
                    checked={allMyActionableSelected}
                    onChange={() => {
                      if (allMyActionableSelected) {
                        clearSelectedIds();
                      } else {
                        selectAllMyActionable();
                      }
                    }}
                    className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                </th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">编号</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">商品名称</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">损耗数量</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">损耗金额</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">异常原因</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">归属</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">状态</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">业务模块</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">时限</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">截止时间</th>
                <th className="px-4 py-3 text-left text-gray-500 font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && records.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-12 text-center text-gray-400">
                    加载中...
                  </td>
                </tr>
              )}
              {!loading && records.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-12 text-center text-gray-400">
                    暂无记录
                  </td>
                </tr>
              )}
              {records.map((record) => {
                const canSelect = record.isMyTask === true && record.canAct === true && record.isOverdue !== true;
                return (
                  <tr key={record.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={canSelect ? selectedIds.includes(record.id) : false}
                        disabled={!canSelect}
                        onChange={() => toggleSelectId(record.id, canSelect)}
                        className={`rounded border-gray-300 text-primary-600 focus:ring-primary-500 ${
                          !canSelect ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                      />
                    </td>
                    <td className="px-4 py-3 text-gray-700 font-mono text-xs">{record.recordNo}</td>
                    <td className="px-4 py-3 text-gray-800 font-medium">{record.productName}</td>
                    <td className="px-4 py-3 text-gray-700">{record.lossQuantity}</td>
                    <td className="px-4 py-3 text-gray-700">¥{record.lossAmount.toFixed(2)}</td>
                    <td className="px-4 py-3 text-gray-600 max-w-[200px] truncate">{record.lossReason}</td>
                    <td className="px-4 py-3">
                      {record.isMyTask ? (
                        <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-[#E8F5E9] text-[#1B5E20] border border-[#C8E6C9]">
                          我的待办
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200">
                          待办：{record.currentHandler}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={record.status} /></td>
                    <td className="px-4 py-3 text-gray-600">{record.businessModule}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border ${getWarningBadgeStyle(record.warningGroup)}`}>
                          <Clock size={12} />
                          {record.warningGroup || '正常'}
                        </span>
                        <span className={`text-xs ${
                          record.warningGroup === '逾期'
                            ? 'text-red-600'
                            : record.warningGroup === '临期'
                            ? 'text-[#E65100]'
                            : 'text-gray-500'
                        }`}>
                          {formatRemainingHours(record.remainingHours, record.warningGroup)}
                        </span>
                      </div>
                    </td>
                    <td className={`px-4 py-3 ${getDeadlineStyle(record.deadline, record.warningGroup)}`}>
                      {formatDeadline(record.deadline, record.warningGroup, record.remainingHours)}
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
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white rounded-lg shadow-xl border border-gray-200 px-6 py-3 flex items-center gap-4 z-40 flex-wrap">
          <span className="text-sm text-gray-600">
            已选择 <strong className="text-primary-700">{selectedIds.length}</strong> 条
          </span>
          <button
            onClick={selectAllMyActionable}
            className="px-3 py-1.5 text-sm border border-primary-200 text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 transition-colors"
          >
            一键选择我的可办理
          </button>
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
              disabled={ba.disabled}
              className={`px-4 py-1.5 text-sm text-white rounded-lg transition-colors ${ba.color} ${
                ba.disabled ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              {ba.label}
            </button>
          ))}
        </div>
      )}

      {showBatchModal && batchResults && (
        <BatchResultModal
          results={batchResults}
          onClose={() => setBatchResults(null, false)}
        />
      )}
    </div>
  );
}
