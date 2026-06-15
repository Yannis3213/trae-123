import { createSignal, createEffect, type Component, Show, For } from 'solid-js';
import { useParams, useNavigate } from '@solidjs/router';
import { useAuth } from '../contexts/AuthContext';
import { ordersApi } from '../services/api';
import type { AdjustmentOrder, ExceptionType, OrderStatus, ProcessingRecord, ExceptionReason } from '../types/order';
import { OrderStatusLabels, ExceptionTypeLabels, SourceTypeLabels } from '../types/order';
import StatusBadge from '../components/StatusBadge';
import Button from '../components/Button';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import { formatDate } from '../utils/format';
import {
  canEdit, canSubmit, canResubmit, canReview, canReturn, canRecheck, canArchive
} from '../utils/permissions';
import type { AuditLog } from '../types/audit';
import type { Attachment } from '../types/attachment';
import Timeline from '../components/Timeline';
import type { TimelineItem } from '../components/Timeline';

const statusFlow: OrderStatus[] = ['draft', 'submitted', 'reviewing', 'returned', 'resubmitted', 'rechecking', 'archived'];

const OrderDetail: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [order, setOrder] = createSignal<AdjustmentOrder | null>(null);
  const [processingRecords, setProcessingRecords] = createSignal<ProcessingRecord[]>([]);
  const [auditLogs, setAuditLogs] = createSignal<AuditLog[]>([]);
  const [attachments, setAttachments] = createSignal<Attachment[]>([]);
  const [exceptionReasons, setExceptionReasons] = createSignal<ExceptionReason[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [showReturnModal, setShowReturnModal] = createSignal(false);
  const [returnReason, setReturnReason] = createSignal('');
  const [returnType, setReturnType] = createSignal<ExceptionType>('material');
  const [returnDetail, setReturnDetail] = createSignal('');
  const [submitting, setSubmitting] = createSignal(false);
  const [uploading, setUploading] = createSignal(false);

  const orderId = () => Number(params.id);

  const loadData = async () => {
    if (!orderId()) return;

    setLoading(true);
    try {
      const [orderData, recordsData, logsData, attsData, exceptionsData] = await Promise.all([
        ordersApi.get(orderId()),
        ordersApi.getProcessingRecords(orderId()),
        ordersApi.getAuditLogs(orderId()),
        ordersApi.getAttachments(orderId()),
        ordersApi.getExceptionReasons(orderId()),
      ]);
      setOrder(orderData);
      setProcessingRecords(recordsData);
      setAuditLogs(logsData);
      setAttachments(attsData);
      setExceptionReasons(exceptionsData);
    } catch (err) {
      console.error('加载订单详情失败:', err);
      alert('加载订单详情失败：' + err);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (params.id) {
      loadData();
    }
  });

  const handleSubmit = async () => {
    if (!order()) return;
    setSubmitting(true);
    try {
      await ordersApi.submit(order()!.id, order()!.version);
      await loadData();
    } catch (err) {
      alert('提交失败：' + err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmit = async () => {
    if (!order()) return;
    setSubmitting(true);
    try {
      await ordersApi.resubmit(order()!.id, order()!.version);
      await loadData();
    } catch (err) {
      alert('重新提交失败：' + err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async () => {
    if (!order()) return;
    setSubmitting(true);
    try {
      await ordersApi.review(order()!.id, order()!.version);
      await loadData();
    } catch (err) {
      alert('核验失败：' + err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async () => {
    if (!order() || !returnReason()) return;
    setSubmitting(true);
    try {
      await ordersApi.returnOrder(order()!.id, returnReason(), returnType(), order()!.version, returnDetail() || undefined);
      setShowReturnModal(false);
      setReturnReason('');
      setReturnDetail('');
      await loadData();
    } catch (err) {
      alert('退回失败：' + err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecheck = async () => {
    if (!order()) return;
    setSubmitting(true);
    try {
      await ordersApi.recheck(order()!.id, order()!.version);
      await loadData();
    } catch (err) {
      alert('复核失败：' + err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async () => {
    if (!order()) return;
    setSubmitting(true);
    try {
      await ordersApi.archive(order()!.id, order()!.version);
      await loadData();
    } catch (err) {
      alert('归档失败：' + err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = async (e: Event) => {
    const target = e.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file || !order()) return;

    setUploading(true);
    try {
      await ordersApi.uploadAttachment(order()!.id, file);
      await loadData();
    } catch (err) {
      alert('上传失败：' + err);
    } finally {
      setUploading(false);
      target.value = '';
    }
  };

  const getTimelineItems = (): TimelineItem[] => {
    const currentIndex = statusFlow.indexOf(order()?.status || 'draft');
    return statusFlow.map((status, index) => ({
      title: OrderStatusLabels[status],
      status: index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'pending' as const,
    }));
  };

  if (loading()) {
    return (
      <div class="flex items-center justify-center py-20">
        <svg class="animate-spin h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>
    );
  }

  if (!order()) {
    return <EmptyState icon="error" title="单据不存在" description="请检查单据编号是否正确" />;
  }

  const latestException = () => {
    const exceptions = exceptionReasons();
    if (exceptions.length === 0) return null;
    return exceptions[exceptions.length - 1];
  };

  const hasExceptions = () => exceptionReasons().length > 0;

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-4">
          <button
            onClick={() => navigate(-1)}
            class="p-2 rounded-lg hover:bg-gray-100 text-gray-600"
          >
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <div class="flex items-center space-x-3">
              <h1 class="text-xl font-semibold text-gray-900">{order()!.title}</h1>
              <StatusBadge status={order()!.status} size="sm" />
            </div>
            <div class="flex items-center space-x-4 mt-1">
              <span class="text-sm text-gray-500">单号：{order()!.order_no}</span>
              <span class="text-sm text-gray-500">版本：v{order()!.version}</span>
            </div>
          </div>
        </div>
        <div class="flex items-center space-x-2">
          {canEdit(order()!, user()?.role) && (
            <Button variant="secondary" onClick={() => navigate(`/orders/${order()!.id}/edit`)}>
              编辑
            </Button>
          )}
          {canSubmit(order()!, user()?.role) && (
            <Button onClick={handleSubmit} loading={submitting()}>
              提交审核
            </Button>
          )}
          {canResubmit(order()!, user()?.role) && (
            <Button onClick={handleResubmit} loading={submitting()}>
              重新提交
            </Button>
          )}
          {canReview(order()!, user()?.role) && (
            <Button onClick={handleReview} loading={submitting()}>
              核验通过
            </Button>
          )}
          {canReturn(order()!, user()?.role) && (
            <Button variant="danger" onClick={() => setShowReturnModal(true)}>
              退回
            </Button>
          )}
          {canRecheck(order()!, user()?.role) && (
            <Button onClick={handleRecheck} loading={submitting()}>
              复核通过
            </Button>
          )}
          {canArchive(order()!, user()?.role) && (
            <Button onClick={handleArchive} loading={submitting()}>
              归档
            </Button>
          )}
        </div>
      </div>

      <Show when={hasExceptions()}>
        <div class="bg-red-50 border border-red-200 rounded-lg p-4">
          <div class="flex items-start">
            <div class="flex-shrink-0">
              <svg class="h-5 w-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div class="ml-3 flex-1">
              <h3 class="text-sm font-medium text-red-800">存在异常问题</h3>
              <div class="mt-2 flex flex-wrap gap-2">
                <For each={exceptionReasons()}>
                  {(exc) => (
                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                      {ExceptionTypeLabels[exc.type]}
                    </span>
                  )}
                </For>
              </div>
            </div>
          </div>
        </div>
      </Show>

      <div class="grid grid-cols-3 gap-6">
        <div class="col-span-2 space-y-6">
          <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 class="text-lg font-medium text-gray-900 mb-4">基本信息</h3>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="text-sm text-gray-500">来源类型</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{SourceTypeLabels[order()!.source_type] || order()!.source_type}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">调整原因</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.reason}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">批次号</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.batch_no || '-'}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">线下台账</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.offline_ledger || '-'}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">创建人</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.created_by}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">当前处理人</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.current_handler || '-'}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">创建时间</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{formatDate(order()!.created_at)}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">更新时间</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{formatDate(order()!.updated_at)}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">提交时间</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.submitted_at ? formatDate(order()!.submitted_at!) : '-'}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">截止时间</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.deadline_at ? formatDate(order()!.deadline_at!) : '-'}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">核验时间</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.reviewed_at ? formatDate(order()!.reviewed_at!) : '-'}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">归档时间</label>
                <p class="mt-1 text-sm font-medium text-gray-900">{order()!.archived_at ? formatDate(order()!.archived_at!) : '-'}</p>
              </div>
              <div class="col-span-2">
                <label class="text-sm text-gray-500">调整说明</label>
                <p class="mt-1 text-sm text-gray-900">{order()!.description || '-'}</p>
              </div>
            </div>
          </div>

          <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 class="text-lg font-medium text-gray-900 mb-4">SKU 信息</h3>
            <div class="overflow-x-auto">
              <table class="min-w-full">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKU 编码</th>
                    <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">调整数量</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">调整原因</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200">
                  <tr>
                    <td class="px-4 py-3 text-sm font-medium text-gray-900">{order()!.sku}</td>
                    <td class={`px-4 py-3 text-sm font-medium text-right ${order()!.quantity > 0 ? 'text-green-600' : order()!.quantity < 0 ? 'text-red-600' : 'text-gray-900'}`}>
                      {order()!.quantity > 0 ? '+' : ''}{order()!.quantity}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-600">{order()!.reason}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <Show when={hasExceptions()}>
            <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 class="text-lg font-medium text-gray-900 mb-4">异常记录</h3>
              <div class="space-y-4">
                <For each={exceptionReasons()}>
                  {(exc) => (
                    <div class="border border-red-200 rounded-lg p-4 bg-red-50">
                      <div class="flex items-start justify-between mb-2">
                        <div class="flex items-center space-x-2">
                          <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                            {ExceptionTypeLabels[exc.type]}
                          </span>
                          <span class="text-xs text-gray-500">{exc.raised_by} · {formatDate(exc.raised_at)}</span>
                        </div>
                      </div>
                      <div class="space-y-2">
                        <div>
                          <label class="text-xs text-gray-500">原因：</label>
                          <p class="text-sm text-gray-900">{exc.reason}</p>
                        </div>
                        <Show when={exc.detail}>
                          <div>
                            <label class="text-xs text-gray-500">详情：</label>
                            <p class="text-sm text-gray-600">{exc.detail}</p>
                          </div>
                        </Show>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </div>
          </Show>

          <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-medium text-gray-900">附件/证据</h3>
              <label class={`inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md cursor-pointer transition-colors
                ${uploading() ? 'bg-gray-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 text-white'}
              `}>
                {uploading() ? '上传中...' : '上传附件'}
                <input
                  type="file"
                  class="hidden"
                  onChange={handleFileUpload}
                  disabled={uploading()}
                />
              </label>
            </div>
            <Show when={attachments().length > 0} fallback={
              <EmptyState icon="file" title="暂无附件" description="可以上传相关证明文件或凭证" />
            }>
              <div class="space-y-2">
                <For each={attachments()}>
                  {(att) => (
                    <div class="flex items-center p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                      <div class="h-10 w-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                        <svg class="h-5 w-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                        </svg>
                      </div>
                      <div class="ml-3 flex-1 min-w-0">
                        <p class="text-sm font-medium text-gray-900 truncate">{att.file_name}</p>
                        <p class="text-xs text-gray-500">{att.file_type} · {att.uploaded_by} · {formatDate(att.uploaded_at)}</p>
                      </div>
                      <a href={att.file_url} target="_blank" class="text-blue-600 hover:text-blue-700 text-sm font-medium">
                        下载
                      </a>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </div>

        <div class="space-y-6">
          <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 class="text-lg font-medium text-gray-900 mb-4">状态流转</h3>
            <Timeline items={getTimelineItems()} />
          </div>

          <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-medium text-gray-900">处理记录</h3>
              <button
                onClick={() => navigate(`/orders/${order()!.id}/audit`)}
                class="text-sm text-blue-600 hover:text-blue-700"
              >
                查看全部
              </button>
            </div>
            <div class="space-y-4">
              <For each={processingRecords().slice(0, 5)}>
                {(record) => (
                  <div class="flex space-x-3">
                    <div class="flex-shrink-0">
                      <div class="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                        <svg class="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                      </div>
                    </div>
                    <div class="flex-1 min-w-0">
                      <p class="text-sm text-gray-900">
                        <span class="font-medium">{record.operator}</span>
                        <span class="text-gray-500 mx-1">·</span>
                        <span>{record.action}</span>
                      </p>
                      <p class="text-xs text-gray-500 mt-0.5">{formatDate(record.created_at)}</p>
                      {record.remark && (
                        <p class="text-xs text-gray-600 mt-1 bg-gray-50 p-2 rounded">{record.remark}</p>
                      )}
                    </div>
                  </div>
                )}
              </For>
              {processingRecords().length === 0 && (
                <p class="text-sm text-gray-500 text-center py-4">暂无处理记录</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal open={showReturnModal()} onClose={() => setShowReturnModal(false)} title="退回调整单" width="max-w-md">
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              异常类型 <span class="text-red-500">*</span>
            </label>
            <div class="grid grid-cols-2 gap-2">
              {(Object.keys(ExceptionTypeLabels) as ExceptionType[]).map((type) => (
                <button
                  type="button"
                  onClick={() => setReturnType(type)}
                  class={`px-3 py-2 text-sm rounded-md border transition-colors
                    ${returnType() === type
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }
                  `}
                >
                  {ExceptionTypeLabels[type]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              退回原因 <span class="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={returnReason()}
              onInput={(e) => setReturnReason(e.target.value)}
              placeholder="请输入退回原因"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              详细说明
            </label>
            <textarea
              value={returnDetail()}
              onInput={(e) => setReturnDetail(e.target.value)}
              rows={3}
              placeholder="请输入详细说明（可选）"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
          </div>
        </div>
        <div class="mt-6 flex justify-end space-x-2">
          <Button variant="secondary" onClick={() => setShowReturnModal(false)}>
            取消
          </Button>
          <Button variant="danger" onClick={handleReturn} loading={submitting()} disabled={!returnReason()}>
            确认退回
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default OrderDetail;
