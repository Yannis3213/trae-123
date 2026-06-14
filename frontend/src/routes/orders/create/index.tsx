import { component$, useSignal, $, useVisibleTask$ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { ordersApi } from '~/services/api';
import { authApi } from '~/services/api';
import type { User, Priority, ProcessingNode } from '~/types';

export default component$(() => {
  const nav = useNavigate();
  const currentUser = useSignal<User | null>(null);
  const loading = useSignal(false);
  const error = useSignal('');
  const successMessage = useSignal('');

  const orderNo = useSignal('');
  const customerName = useSignal('');
  const productName = useSignal('');
  const quantity = useSignal(0);
  const temperatureRequirement = useSignal('');
  const priority = useSignal<Priority>('中');
  const currentNode = useSignal<ProcessingNode>('出库复核');
  const responsiblePerson = useSignal('');
  const deadline = useSignal('');

  useVisibleTask$(async () => {
    const user = authApi.getUser();
    if (user) {
      currentUser.value = user;
      responsiblePerson.value = user.full_name;
    }
    const today = new Date();
    const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    deadline.value = nextWeek.toISOString().split('T')[0];
  });

  const handleSubmit = $(async () => {
    if (!orderNo.value.trim()) {
      error.value = '请输入出库单号';
      return;
    }
    if (!customerName.value.trim()) {
      error.value = '请输入客户名称';
      return;
    }
    if (!productName.value.trim()) {
      error.value = '请输入产品名称';
      return;
    }
    if (!quantity.value || quantity.value <= 0) {
      error.value = '请输入有效数量';
      return;
    }
    if (!temperatureRequirement.value.trim()) {
      error.value = '请输入温度要求';
      return;
    }
    if (!deadline.value) {
      error.value = '请选择截止日期';
      return;
    }

    loading.value = true;
    error.value = '';

    try {
      const result = await ordersApi.create({
        order_no: orderNo.value.trim(),
        customer_name: customerName.value.trim(),
        product_name: productName.value.trim(),
        quantity: quantity.value,
        temperature_requirement: temperatureRequirement.value.trim(),
        priority: priority.value,
        current_node: currentNode.value,
        responsible_person: responsiblePerson.value.trim(),
        deadline: deadline.value,
      });

      successMessage.value = '创建成功！正在跳转到详情页...';
      setTimeout(() => {
        nav(`/orders/${result.id}`);
      }, 1000);
    } catch (e: any) {
      error.value = e.message || '创建失败';
    } finally {
      loading.value = false;
    }
  });

  if (currentUser.value?.role !== 'warehouse_keeper') {
    return (
      <div class="card">
        <div class="text-center text-danger">
          只有仓管员才能创建冷链出库单
        </div>
        <div style={{ textAlign: 'center', marginTop: '16px' }}>
          <button class="btn btn-default" onClick$={() => nav('/')}>
            返回列表
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div class="breadcrumb">
        <a href="/">列表</a>
        <span class="breadcrumb-separator">/</span>
        <span>创建冷链出库单</span>
      </div>

      {error.value && (
        <div class="alert alert-error">
          {error.value}
        </div>
      )}
      {successMessage.value && (
        <div class="alert alert-success">
          {successMessage.value}
        </div>
      )}

      <div class="card">
        <h2 class="card-title">创建冷链出库单</h2>
        <p class="text-gray" style={{ marginBottom: '20px' }}>
          请填写冷链出库单的基本信息，创建后状态为「待派发」，资料齐全后可派发处理。
        </p>

        <div class="grid grid-cols-2 gap-4">
          <div class="form-group">
            <label class="form-label">
              出库单号 <span class="text-danger">*</span>
            </label>
            <input
              type="text"
              class="form-input"
              placeholder="如：CC-2026-0615-005"
              value={orderNo.value}
              onInput$={(e) => (orderNo.value = (e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="form-group">
            <label class="form-label">
              客户名称 <span class="text-danger">*</span>
            </label>
            <input
              type="text"
              class="form-input"
              placeholder="请输入客户名称"
              value={customerName.value}
              onInput$={(e) => (customerName.value = (e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="form-group">
            <label class="form-label">
              产品名称 <span class="text-danger">*</span>
            </label>
            <input
              type="text"
              class="form-input"
              placeholder="请输入产品名称"
              value={productName.value}
              onInput$={(e) => (productName.value = (e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="form-group">
            <label class="form-label">
              数量（kg） <span class="text-danger">*</span>
            </label>
            <input
              type="number"
              class="form-input"
              min="1"
              placeholder="请输入数量"
              value={quantity.value}
              onInput$={(e) => (quantity.value = parseInt((e.target as HTMLInputElement).value) || 0)}
            />
          </div>

          <div class="form-group">
            <label class="form-label">
              温度要求 <span class="text-danger">*</span>
            </label>
            <input
              type="text"
              class="form-input"
              placeholder="如：-18°C 以下"
              value={temperatureRequirement.value}
              onInput$={(e) => (temperatureRequirement.value = (e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="form-group">
            <label class="form-label">
              优先级 <span class="text-danger">*</span>
            </label>
            <select
              class="form-select"
              value={priority.value}
              onChange$={(e) => (priority.value = (e.target as HTMLSelectElement).value as Priority)}
            >
              <option value="高">高</option>
              <option value="中">中</option>
              <option value="低">低</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label">
              当前节点 <span class="text-danger">*</span>
            </label>
            <select
              class="form-select"
              value={currentNode.value}
              onChange$={(e) => (currentNode.value = (e.target as HTMLSelectElement).value as ProcessingNode)}
            >
              <option value="出库复核">出库复核</option>
              <option value="装车交接">装车交接</option>
              <option value="签收回写">签收回写</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label">
              责任人 <span class="text-danger">*</span>
            </label>
            <input
              type="text"
              class="form-input"
              placeholder="请输入责任人"
              value={responsiblePerson.value}
              onInput$={(e) => (responsiblePerson.value = (e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="form-group">
            <label class="form-label">
              截止日期 <span class="text-danger">*</span>
            </label>
            <input
              type="date"
              class="form-input"
              value={deadline.value}
              onChange$={(e) => (deadline.value = (e.target as HTMLInputElement).value)}
            />
          </div>
        </div>

        <div class="alert alert-info" style={{ marginTop: '20px' }}>
          <strong>温馨提示：</strong>
          <ul style={{ marginLeft: '20px', marginTop: '8px' }}>
            <li>创建后单据状态为「待派发」</li>
            <li>每个节点需要上传对应的必填附件才能进入下一步</li>
            <li>出库复核节点需上传：出库单、温控记录、质检报告</li>
            <li>装车交接节点需上传：装车单、温度监控记录、交接单</li>
            <li>签收回写节点需上传：签收单、回单确认、全程温控报告</li>
          </ul>
        </div>

        <div class="flex justify-end gap-2" style={{ marginTop: '24px' }}>
          <button
            class="btn btn-default"
            onClick$={() => nav('/')}
            disabled={loading.value}
          >
            取消
          </button>
          <button
            class="btn btn-primary"
            onClick$={handleSubmit}
            disabled={loading.value}
          >
            {loading.value ? '创建中...' : '创建出库单'}
          </button>
        </div>
      </div>
    </div>
  );
});
