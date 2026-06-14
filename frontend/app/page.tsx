'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import MainLayout from '@/components/MainLayout';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import {
  InspectionOrder,
  StatisticsResponse,
  OrderListResponse,
  BatchActionRequest,
  BatchActionResponse,
  BatchResultItem,
  BatchActionItem,
  STATUS_MAP,
} from '@/types';

export default function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<InspectionOrder[]>([]);
  const [statistics, setStatistics] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchAction, setBatchAction] = useState<string>('');
  const [batchRemark, setBatchRemark] = useState<string>('');
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchResultItem[]>([]);
  const [showResultModal, setShowResultModal] = useState(false);
  const [error, setError] = useState<string>('');
  const [currentGroup, setCurrentGroup] = useState<string>('all');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, ordersRes] = await Promise.all([
        api.get<StatisticsResponse>('/orders/statistics'),
        api.get<OrderListResponse>('/orders', { params: { status: selectedStatus, page_size: 100 } }),
      ]);
      setStatistics(statsRes.data);
      setOrders(ordersRes.data.list);
    } catch (err: any) {
      setError(err.response?.data?.message || '加载数据失败');
    } finally {
      setLoading(false);
    }
  }, [selectedStatus]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const getStatusBadgeClass = (status: string) => {
    return `status-badge status-${status}`;
  };

  const getFilteredOrders = () => {
    if (currentGroup === 'to_confirm') {
      return orders.filter(o => o.status === 'pending_confirm');
    } else if (currentGroup === 'abnormal') {
      return orders.filter(o => o.status === 'rectifying' || o.exception_count > 0);
    } else if (currentGroup === 'rechecked') {
      return orders.filter(o => o.status === 'confirmed' || o.status === 'closed');
    }
    return orders;
  };

  const filteredOrders = getFilteredOrders();

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(filteredOrders.map(o => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds(prev => [...prev, id]);
    } else {
      setSelectedIds(prev => prev.filter(i => i !== id));
    }
  };

  const handleBatchAction = async () => {
    if (!batchAction || selectedIds.length === 0) return;

    try {
      const items: BatchActionItem[] = selectedIds.map((id) => {
        const order = orders.find((o) => o.id === id);
        return { id, version: order?.version || 1 };
      });

      const req: BatchActionRequest = {
        items,
        action: batchAction,
        remark: batchRemark,
      };

      const res = await api.post<BatchActionResponse>('/orders/batch-action', req);
      setBatchResult(res.data.results);
      setShowResultModal(true);
      setShowBatchModal(false);
      setSelectedIds([]);
      setBatchAction('');
      setBatchRemark('');
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.message || '批量操作失败');
    }
  };

  const getAvailableActions = () => {
    const actions: { value: string; label: string }[] = [];
    if (!user) return actions;

    const selectedOrders = orders.filter(o => selectedIds.includes(o.id));
    const allSameStatus = selectedOrders.length > 0 && 
      selectedOrders.every(o => o.status === selectedOrders[0].status);

    if (!allSameStatus) return actions;

    const status = selectedOrders[0]?.status;

    if (user.role === 'registrar') {
      if (status === 'draft' || status === 'rejected') {
        actions.push({ value: 'submit', label: '提交审核' });
      }
      if (status === 'rejected') {
        actions.push({ value: 're_submit', label: '重新提交' });
      }
      if (status === 'rectifying') {
        actions.push({ value: 'rectify_complete', label: '整改完成' });
      }
    } else if (user.role === 'supervisor') {
      if (status === 'pending_review') {
        actions.push({ value: 'approve', label: '审核通过' });
        actions.push({ value: 'reject', label: '退回补正' });
        actions.push({ value: 'find_exception', label: '发现异常' });
      }
    } else if (user.role === 'reviewer') {
      if (status === 'pending_confirm') {
        actions.push({ value: 'confirm', label: '确认归档' });
        actions.push({ value: 'reject', label: '退回补正' });
      }
      if (status === 'confirmed') {
        actions.push({ value: 'archive', label: '归档' });
      }
    }

    return actions;
  };

  const availableActions = getAvailableActions();

  if (loading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {error && (
          <div className="alert alert-error" onClick={() => setError('')}>
            {error}
          </div>
        )}

        {/* 统计卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div 
            className={`card cursor-pointer transition-all ${currentGroup === 'to_confirm' ? 'ring-2 ring-primary-500' : ''}`}
            onClick={() => setCurrentGroup(currentGroup === 'to_confirm' ? 'all' : 'to_confirm')}
          >
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <span className="text-3xl">⏳</span>
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">待确认</dt>
                    <dd className="text-2xl font-semibold text-blue-600">{statistics?.to_confirm || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>

          <div 
            className={`card cursor-pointer transition-all ${currentGroup === 'abnormal' ? 'ring-2 ring-primary-500' : ''}`}
            onClick={() => setCurrentGroup(currentGroup === 'abnormal' ? 'all' : 'abnormal')}
          >
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <span className="text-3xl">⚠️</span>
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">异常</dt>
                    <dd className="text-2xl font-semibold text-orange-600">{statistics?.abnormal || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>

          <div 
            className={`card cursor-pointer transition-all ${currentGroup === 'rechecked' ? 'ring-2 ring-primary-500' : ''}`}
            onClick={() => setCurrentGroup(currentGroup === 'rechecked' ? 'all' : 'rechecked')}
          >
            <div className="card-body">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <span className="text-3xl">✅</span>
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 truncate">已复查</dt>
                    <dd className="text-2xl font-semibold text-green-600">{statistics?.rechecked || 0}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 工具栏 */}
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              线路巡检单列表
              {currentGroup !== 'all' && (
                <span className="ml-2 text-sm font-normal text-gray-500">
                  （{currentGroup === 'to_confirm' ? '待确认' : currentGroup === 'abnormal' ? '异常' : '已复查'}）
                </span>
              )}
            </h2>
            <div className="flex items-center space-x-4">
              <select
                className="select w-40"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
              >
                <option value="">全部状态</option>
                {Object.entries(STATUS_MAP).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>

              {user?.role === 'registrar' && (
                <Link href="/orders/create" className="btn btn-primary">
                  + 新建巡检单
                </Link>
              )}

              {selectedIds.length > 0 && availableActions.length > 0 && (
                <button
                  className="btn btn-warning"
                  onClick={() => setShowBatchModal(true)}
                >
                  批量处理 ({selectedIds.length})
                </button>
              )}
            </div>
          </div>

          <div className="card-body p-0">
            {filteredOrders.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                暂无数据
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-12">
                      <input
                        type="checkbox"
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                        checked={selectedIds.length === filteredOrders.length && filteredOrders.length > 0}
                        onChange={handleSelectAll}
                      />
                    </th>
                    <th>单据编号</th>
                    <th>线路名称</th>
                    <th>巡检日期</th>
                    <th>巡检员</th>
                    <th>状态</th>
                    <th>当前处理人</th>
                    <th>到期日期</th>
                    <th>巡检材料</th>
                    <th>异常数</th>
                    <th>整改证据</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <input
                          type="checkbox"
                          className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                          checked={selectedIds.includes(order.id)}
                          onChange={(e) => handleSelectOne(order.id, e.target.checked)}
                        />
                      </td>
                      <td className="font-mono text-sm">{order.order_no}</td>
                      <td>{order.line_name}</td>
                      <td>{order.inspection_date}</td>
                      <td>{order.inspector}</td>
                      <td>
                        <span className={getStatusBadgeClass(order.status)}>
                          {STATUS_MAP[order.status]}
                        </span>
                      </td>
                      <td>{order.current_handler}</td>
                      <td>{order.due_date}</td>
                      <td className="text-center">
                        <span className={`font-medium ${order.inspection_material_count > 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {order.inspection_material_count}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`font-medium ${order.exception_count > 0 ? 'text-orange-600' : 'text-gray-600'}`}>
                          {order.exception_count}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`font-medium ${order.rectification_evidence_count >= order.exception_count * 2 ? 'text-green-600' : order.exception_count > 0 ? 'text-red-600' : 'text-gray-600'}`}>
                          {order.rectification_evidence_count}
                        </span>
                      </td>
                      <td>
                        <Link
                          href={`/orders/${order.id}`}
                          className="text-primary-600 hover:text-primary-900 font-medium"
                        >
                          查看/办理
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* 批量处理弹窗 */}
      {showBatchModal && (
        <div className="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="text-lg font-semibold">批量处理</h3>
              <p className="text-sm text-gray-500 mt-1">
                已选择 {selectedIds.length} 条单据
              </p>
            </div>
            <div className="card-body space-y-4">
              <div>
                <label className="label">选择操作</label>
                <select
                  className="select"
                  value={batchAction}
                  onChange={(e) => setBatchAction(e.target.value)}
                >
                  <option value="">请选择操作</option>
                  {availableActions.map((action) => (
                    <option key={action.value} value={action.value}>
                      {action.label}
                    </option>
                  ))}
                </select>
              </div>

              {(batchAction === 'reject' || batchAction === 'find_exception') && (
                <div>
                  <label className="label">备注说明</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={batchRemark}
                    onChange={(e) => setBatchRemark(e.target.value)}
                    placeholder="请输入备注说明"
                  />
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4">
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowBatchModal(false)}
                >
                  取消
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleBatchAction}
                  disabled={!batchAction}
                >
                  确认处理
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 批量处理结果弹窗 */}
      {showResultModal && (
        <div className="modal-overlay" onClick={() => setShowResultModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="text-lg font-semibold">批量处理结果</h3>
              <p className="text-sm text-gray-500 mt-1">
                成功 {batchResult.filter(r => r.success).length} 条，失败 {batchResult.filter(r => !r.success).length} 条
              </p>
            </div>
            <div className="card-body">
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {batchResult.map((result) => (
                  <div
                    key={result.id}
                    className={`p-3 rounded-md ${result.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono">单据ID: {result.id}</span>
                      <span className={result.success ? 'text-green-600' : 'text-red-600'}>
                        {result.success ? '✓ 成功' : '✗ 失败'}
                      </span>
                    </div>
                    {!result.success && (
                      <div className="mt-1 text-sm text-red-600">
                        {result.code && <span className="font-mono mr-2">[{result.code}]</span>}
                        {result.message}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex justify-end mt-4">
                <button
                  className="btn btn-primary"
                  onClick={() => setShowResultModal(false)}
                >
                  确定
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
