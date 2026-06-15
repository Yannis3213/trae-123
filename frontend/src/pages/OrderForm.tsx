import { createSignal, createEffect, type Component } from 'solid-js';
import { useParams, useNavigate } from '@solidjs/router';
import { ordersApi } from '../services/api';
import Button from '../components/Button';
import type { AdjustmentOrder, SourceType } from '../types/order';
import { SourceTypeLabels } from '../types/order';
import { canEdit, canSubmit } from '../utils/permissions';
import { useAuth } from '../contexts/AuthContext';

const OrderForm: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const isEdit = !!params.id;
  const orderId = () => Number(params.id);

  const [title, setTitle] = createSignal('');
  const [description, setDescription] = createSignal('');
  const [sku, setSku] = createSignal('');
  const [quantity, setQuantity] = createSignal(0);
  const [reason, setReason] = createSignal('');
  const [sourceType, setSourceType] = createSignal<SourceType>('inventory_check');
  const [batchNo, setBatchNo] = createSignal('');
  const [offlineLedger, setOfflineLedger] = createSignal('');
  const [version, setVersion] = createSignal(1);
  const [loading, setLoading] = createSignal(false);
  const [submitting, setSubmitting] = createSignal(false);

  const loadData = async () => {
    if (!isEdit) {
      return;
    }

    setLoading(true);
    try {
      const order = await ordersApi.get(orderId());
      setTitle(order.title);
      setDescription(order.description || '');
      setSku(order.sku);
      setQuantity(order.quantity);
      setReason(order.reason);
      setSourceType(order.source_type);
      setBatchNo(order.batch_no || '');
      setOfflineLedger(order.offline_ledger || '');
      setVersion(order.version);
    } catch (err) {
      console.error('加载订单失败:', err);
      alert('加载订单失败：' + err);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadData();
  });

  const validateForm = (): boolean => {
    if (!title().trim()) {
      alert('请输入标题');
      return false;
    }
    if (!sku().trim()) {
      alert('请输入 SKU 编码');
      return false;
    }
    if (!reason().trim()) {
      alert('请输入调整原因');
      return false;
    }
    if (!sourceType()) {
      alert('请选择来源类型');
      return false;
    }
    if (quantity() === 0) {
      alert('调整数量不能为 0');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);
    try {
      const orderData: Partial<AdjustmentOrder> & { version?: number } = {
        title: title(),
        description: description() || null,
        sku: sku(),
        quantity: Number(quantity()),
        reason: reason(),
        source_type: sourceType(),
        batch_no: batchNo() || null,
        offline_ledger: offlineLedger() || null,
      };

      if (isEdit) {
        orderData.version = version();
        await ordersApi.update(orderId(), orderData as any);
      } else {
        await ordersApi.create(orderData);
      }

      navigate('/orders');
    } catch (err) {
      alert('保存失败：' + err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAndSubmit = async (e: Event) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);
    try {
      let order: AdjustmentOrder;
      const orderData: Partial<AdjustmentOrder> & { version?: number } = {
        title: title(),
        description: description() || null,
        sku: sku(),
        quantity: Number(quantity()),
        reason: reason(),
        source_type: sourceType(),
        batch_no: batchNo() || null,
        offline_ledger: offlineLedger() || null,
      };

      if (isEdit) {
        orderData.version = version();
        order = await ordersApi.update(orderId(), orderData as any);
      } else {
        order = await ordersApi.create(orderData);
      }

      await ordersApi.submit(order.id, order.version);

      navigate('/orders');
    } catch (err) {
      alert('提交失败：' + err);
    } finally {
      setSubmitting(false);
    }
  };

  const sourceTypes: SourceType[] = ['inventory_check', 'return', 'damage', 'transfer', 'other'];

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

  return (
    <div class="max-w-4xl mx-auto">
      <div class="flex items-center justify-between mb-6">
        <div class="flex items-center space-x-4">
          <button
            onClick={() => navigate(-1)}
            class="p-2 rounded-lg hover:bg-gray-100 text-gray-600"
          >
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 class="text-xl font-semibold text-gray-900">
            {isEdit ? '编辑库存调整单' : '新建库存调整单'}
          </h1>
        </div>
        {isEdit && (
          <div class="text-sm text-gray-500">
            版本号：v{version()}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <h3 class="text-lg font-medium text-gray-900 mb-4">基本信息</h3>
          <div class="grid grid-cols-2 gap-6">
            <div class="col-span-2">
              <label class="block text-sm font-medium text-gray-700 mb-2">
                标题 <span class="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={title()}
                onInput={(e) => setTitle(e.target.value)}
                placeholder="请输入调整单标题"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-2">
                来源类型 <span class="text-red-500">*</span>
              </label>
              <select
                value={sourceType()}
                onChange={(e) => setSourceType(e.target.value as SourceType)}
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {sourceTypes.map((t) => (
                  <option value={t}>{SourceTypeLabels[t]}</option>
                ))}
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-2">
                批次号
              </label>
              <input
                type="text"
                value={batchNo()}
                onInput={(e) => setBatchNo(e.target.value)}
                placeholder="请输入批次号（可选）"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-2">
                线下台账
              </label>
              <input
                type="text"
                value={offlineLedger()}
                onInput={(e) => setOfflineLedger(e.target.value)}
                placeholder="请输入线下台账编号（可选）"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div class="col-span-2">
              <label class="block text-sm font-medium text-gray-700 mb-2">调整说明</label>
              <textarea
                value={description()}
                onInput={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="请输入调整说明（可选）"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <h3 class="text-lg font-medium text-gray-900 mb-4">SKU 信息</h3>
          <div class="grid grid-cols-2 gap-6">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-2">
                SKU 编码 <span class="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={sku()}
                onInput={(e) => setSku(e.target.value)}
                placeholder="请输入 SKU 编码"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-2">
                调整数量 <span class="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={quantity()}
                onInput={(e) => setQuantity(Number(e.target.value))}
                placeholder="请输入调整数量"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p class="mt-1 text-xs text-gray-500">正数增加库存，负数减少库存，不能为 0</p>
            </div>
            <div class="col-span-2">
              <label class="block text-sm font-medium text-gray-700 mb-2">
                调整原因 <span class="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={reason()}
                onInput={(e) => setReason(e.target.value)}
                placeholder="请输入调整原因"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        <div class="flex items-center justify-end space-x-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate(-1)}
          >
            取消
          </Button>
          <Button
            type="submit"
            variant="secondary"
            loading={submitting()}
          >
            保存草稿
          </Button>
          {(!isEdit || canEdit({ status: 'draft' } as AdjustmentOrder, user()?.role)) && (
            <Button
              type="button"
              onClick={handleSaveAndSubmit}
              loading={submitting()}
            >
              保存并提交
            </Button>
          )}
        </div>
      </form>
    </div>
  );
};

export default OrderForm;
