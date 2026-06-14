import { useState, useEffect } from 'react';
import { 
  Search, 
  Filter, 
  Calendar, 
  User, 
  CheckSquare,
  Square,
  Play,
  CheckCircle,
  XCircle,
  AlertTriangle
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuthStore, canSubmit, canVerify, canReview, canReject } from '../store/authStore';
import { StatusBadge, PriorityBadge, formatDateShort, getDeadlineStatus } from './StatusBadge';
import type { DishOrder, OrderStatus, Priority, BatchProcessResult, BatchResultItem } from '../types';
import { STATUS_LABELS, PRIORITY_LABELS, ROLE_LABELS } from '../types';

interface FilterState {
  status: OrderStatus | '';
  priority: Priority | '';
  handlerId: string;
  creatorId: string;
  deadlineFrom: string;
  deadlineTo: string;
  keyword: string;
}

export default function OrderList() {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState<DishOrder[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<FilterState>({
    status: '',
    priority: '',
    handlerId: '',
    creatorId: '',
    deadlineFrom: '',
    deadlineTo: '',
    keyword: '',
  });
  const [loading, setLoading] = useState(true);
  const [batchResult, setBatchResult] = useState<BatchProcessResult | null>(null);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState<'SUBMIT' | 'VERIFY' | 'REVIEW' | 'REJECT'>('VERIFY');
  const [batchRemark, setBatchRemark] = useState('');
  const [processing, setProcessing] = useState(false);
  const [deadlineQuickFilter, setDeadlineQuickFilter] = useState<string>('');

  const setDeadlineQuick = (type: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);

    if (type === deadlineQuickFilter) {
      setDeadlineQuickFilter('');
      setFilters(prev => ({ ...prev, deadlineFrom: '', deadlineTo: '' }));
      return;
    }

    setDeadlineQuickFilter(type);
    
    if (type === 'expired') {
      setFilters(prev => ({
        ...prev,
        deadlineFrom: '',
        deadlineTo: today.toISOString().split('T')[0],
      }));
    } else if (type === 'today') {
      setFilters(prev => ({
        ...prev,
        deadlineFrom: today.toISOString().split('T')[0],
        deadlineTo: tomorrow.toISOString().split('T')[0],
      }));
    } else if (type === 'week') {
      setFilters(prev => ({
        ...prev,
        deadlineFrom: today.toISOString().split('T')[0],
        deadlineTo: nextWeek.toISOString().split('T')[0],
      }));
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get('status') as OrderStatus;
    if (statusParam) {
      setFilters(prev => ({ ...prev, status: statusParam }));
    }
    loadOrders();
  }, []);

  useEffect(() => {
    loadOrders();
  }, [filters]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const response = await apiClient.getOrders({
        status: filters.status || undefined,
        priority: filters.priority || undefined,
        handlerId: filters.handlerId || undefined,
        creatorId: filters.creatorId || undefined,
        deadlineFrom: filters.deadlineFrom || undefined,
        deadlineTo: filters.deadlineTo || undefined,
        keyword: filters.keyword || undefined,
      });
      if (response.success && response.data) {
        setOrders(response.data);
      }
    } catch (error) {
      console.error('Load orders error:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === orders.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(orders.map(o => o.id)));
    }
  };

  const handleBatchProcess = async () => {
    if (selectedIds.size === 0) return;
    if (batchAction === 'REJECT' && !batchRemark) {
      alert('退回操作必须填写原因');
      return;
    }

    setProcessing(true);
    try {
      const response = await apiClient.batchProcess({
        ids: Array.from(selectedIds),
        action: batchAction,
        remark: batchRemark,
      });

      if (response.success && response.data) {
        setBatchResult(response.data);
        setShowBatchModal(true);
        loadOrders();
        setSelectedIds(new Set());
      }
    } catch (error) {
      console.error('Batch process error:', error);
    } finally {
      setProcessing(false);
    }
  };

  const getAvailableActions = () => {
    const actions: { value: string; label: string; icon: any }[] = [];
    if (canSubmit(user?.role)) {
      actions.push({ value: 'SUBMIT', label: '批量提交', icon: Play });
    }
    if (canVerify(user?.role)) {
      actions.push({ value: 'VERIFY', label: '批量核验', icon: CheckCircle });
    }
    if (canReview(user?.role)) {
      actions.push({ value: 'REVIEW', label: '批量复核', icon: CheckCircle });
    }
    if (canReject(user?.role)) {
      actions.push({ value: 'REJECT', label: '批量退回', icon: XCircle });
    }
    return actions;
  };

  const availableActions = getAvailableActions();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-pulse text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center gap-4 mb-4">
          <Filter size={20} className="text-gray-500" />
          <h3 className="font-semibold text-gray-800">筛选条件</h3>
        </div>
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <span className="text-sm text-gray-500">截止时间：</span>
          <button
            onClick={() => setDeadlineQuick('expired')}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
              deadlineQuickFilter === 'expired'
                ? 'bg-red-100 text-red-700 border border-red-300'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            已逾期
          </button>
          <button
            onClick={() => setDeadlineQuick('today')}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
              deadlineQuickFilter === 'today'
                ? 'bg-orange-100 text-orange-700 border border-orange-300'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            今日到期
          </button>
          <button
            onClick={() => setDeadlineQuick('week')}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
              deadlineQuickFilter === 'week'
                ? 'bg-blue-100 text-blue-700 border border-blue-300'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            本周到期
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">状态</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value as OrderStatus | '' }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部状态</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">优先级</label>
            <select
              value={filters.priority}
              onChange={(e) => setFilters(prev => ({ ...prev, priority: e.target.value as Priority | '' }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部优先级</option>
              {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">责任人</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                value={filters.handlerId}
                onChange={(e) => setFilters(prev => ({ ...prev, handlerId: e.target.value }))}
                placeholder="输入处理人ID"
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">关键词</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                value={filters.keyword}
                onChange={(e) => setFilters(prev => ({ ...prev, keyword: e.target.value }))}
                placeholder="搜索单号/标题/菜品名"
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">截止日期从</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="date"
                value={filters.deadlineFrom}
                onChange={(e) => setFilters(prev => ({ ...prev, deadlineFrom: e.target.value }))}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">截止日期至</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="date"
                value={filters.deadlineTo}
                onChange={(e) => setFilters(prev => ({ ...prev, deadlineTo: e.target.value }))}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">创建人ID</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                value={filters.creatorId}
                onChange={(e) => setFilters(prev => ({ ...prev, creatorId: e.target.value }))}
                placeholder="输入创建人ID"
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div className="flex items-end">
            <button
              onClick={() => setFilters({
                status: '', priority: '', handlerId: '', creatorId: '',
                deadlineFrom: '', deadlineTo: '', keyword: '',
              })}
              className="w-full px-4 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors"
            >
              重置筛选
            </button>
          </div>
        </div>
      </div>

      {availableActions.length > 0 && selectedIds.size > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="text-blue-700">已选择 <strong>{selectedIds.size}</strong> 条单据</span>
            <select
              value={batchAction}
              onChange={(e) => setBatchAction(e.target.value as any)}
              className="px-3 py-2 border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {availableActions.map(action => (
                <option key={action.value} value={action.value}>{action.label}</option>
              ))}
            </select>
            {batchAction === 'REJECT' && (
              <input
                type="text"
                value={batchRemark}
                onChange={(e) => setBatchRemark(e.target.value)}
                placeholder="请填写退回原因"
                className="flex-1 max-w-xs px-3 py-2 border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBatchProcess}
              disabled={processing}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {processing ? '处理中...' : '执行批量操作'}
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors"
            >
              取消选择
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">
                  <button 
                    onClick={toggleSelectAll}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    {selectedIds.size === orders.length && orders.length > 0 ? (
                      <CheckSquare size={20} className="text-blue-500" />
                    ) : (
                      <Square size={20} />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">单据编号</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">标题</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">状态</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">优先级</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">菜品</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">创建人</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">当前处理人</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">截止时间</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-gray-500">
                    暂无数据
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const deadlineStatus = getDeadlineStatus(order.deadline || '');
                  return (
                    <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-4">
                        <button 
                          onClick={() => toggleSelect(order.id)}
                          className="text-gray-400 hover:text-gray-600"
                        >
                          {selectedIds.has(order.id) ? (
                            <CheckSquare size={20} className="text-blue-500" />
                          ) : (
                            <Square size={20} />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-mono text-sm text-gray-600">{order.order_no}</span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-medium text-gray-800">{order.title}</div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {order.dish_category && (
                            <span className="text-xs text-gray-500">{order.dish_category}</span>
                          )}
                          {order.import_batch_id && (
                            <span className="text-xs px-1.5 py-0.5 rounded-full bg-purple-50 text-purple-600 border border-purple-200 font-mono">
                              · 导入
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-4">
                        <PriorityBadge priority={order.priority} />
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-gray-700">{order.dish_name || '-'}</span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-gray-600">{order.creator_name}</span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-gray-600">{order.current_handler_name}</span>
                      </td>
                      <td className="px-4 py-4">
                        <div className={`font-medium ${
                          deadlineStatus.status === 'expired' ? 'text-red-600' :
                          deadlineStatus.status === 'warning' ? 'text-orange-600' :
                          'text-gray-600'
                        }`}>
                          {formatDateShort(order.deadline || '')}
                          {deadlineStatus.status === 'expired' && (
                            <span className="ml-1 text-xs">(已逾期{Math.abs(deadlineStatus.daysLeft)}天)</span>
                          )}
                          {deadlineStatus.status === 'warning' && deadlineStatus.daysLeft >= 0 && (
                            <span className="ml-1 text-xs">(剩余{deadlineStatus.daysLeft}天)</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <a
                          href={`/orders/${order.id}`}
                          className="text-blue-600 hover:text-blue-700 font-medium"
                        >
                          查看
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showBatchModal && batchResult && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[80vh] overflow-hidden">
            <div className="p-6 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-800">批量处理结果</h3>
            </div>
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              <div className="mb-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="flex items-center gap-2 text-green-600">
                    <CheckCircle size={20} />
                    <span>成功：{batchResult.success.length} 条</span>
                  </div>
                  <div className="flex items-center gap-2 text-red-600">
                    <XCircle size={20} />
                    <span>失败：{batchResult.failed.length} 条</span>
                  </div>
                </div>
              </div>

              {batchResult.success.length > 0 && (
                <div className="mb-6">
                  <h4 className="font-medium text-gray-800 mb-3">成功列表</h4>
                  <div className="space-y-2">
                    {batchResult.success.map((item: BatchResultItem) => (
                      <div key={item.id} className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
                        <div>
                          <span className="font-mono text-sm text-gray-600">{item.orderNo}</span>
                          <span className="text-green-700 ml-2">{item.message}</span>
                        </div>
                        <CheckCircle size={18} className="text-green-500" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {batchResult.failed.length > 0 && (
                <div>
                  <h4 className="font-medium text-gray-800 mb-3">失败列表（可点击右侧图标进入单据详情处理）</h4>
                  <div className="space-y-2">
                    {batchResult.failed.map((item: BatchResultItem) => (
                      <div key={item.id} className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm text-gray-600">{item.orderNo}</span>
                            <AlertTriangle size={14} className="text-red-500" />
                          </div>
                          <div className="text-xs text-red-700 mt-1 break-words">{item.message}</div>
                        </div>
                        <button
                          onClick={() => window.location.href = `/orders/${item.id}`}
                          disabled={!item.id || item.id.length < 10}
                          className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-100 hover:bg-red-200 rounded-lg transition-colors flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                          title="查看单据详情"
                        >
                          详情 →
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowBatchModal(false);
                  setBatchResult(null);
                  setBatchRemark('');
                }}
                className="px-4 py-2 bg-[#1e3a5f] text-white rounded-lg hover:bg-[#2d5a87] transition-colors"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
