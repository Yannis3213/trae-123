import { component$, useSignal, useTask$, $, useVisibleTask$ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { ordersApi } from '~/services/api';
import {
  type ColdChainOutboundOrder,
  type StatisticsResponse,
  type ListFilterParams,
  type OrderStatus,
  type Priority,
  type WarningLevel,
  type ExceptionTag,
  type ProcessingNode,
  StatusColors,
  WarningLevelColors,
  PriorityColors,
  ExceptionTagColors,
  type OrderTransitionRequest,
  type BatchProcessingItem,
  type BatchProcessingResponse,
  type BatchProcessingResultItem,
  RoleLabels,
} from '~/types';
import { authApi } from '~/services/api';
import type { User } from '~/types';

export default component$(() => {
  const nav = useNavigate();
  const orders = useSignal<ColdChainOutboundOrder[]>([]);
  const statistics = useSignal<StatisticsResponse | null>(null);
  const loading = useSignal(true);
  const currentUser = useSignal<User | null>(null);

  const selectedIds = useSignal<Set<number>>(new Set());
  const selectAll = useSignal(false);

  const filters = useSignal<ListFilterParams>({
    page: 1,
    page_size: 20,
  });

  const total = useSignal(0);
  const totalPages = useSignal(0);

  const showBatchModal = useSignal(false);
  const batchAction = useSignal<'process' | 'return' | 'close'>('process');
  const batchProcessingResult = useSignal<BatchProcessingResponse | null>(null);
  const batchLoading = useSignal(false);
  const batchReturnReason = useSignal('');
  const batchCorrectionNote = useSignal('');

  const showQuickActionModal = useSignal(false);
  const quickActionOrder = useSignal<ColdChainOutboundOrder | null>(null);
  const quickActionType = useSignal<'assign' | 'advance' | 'close'>('assign');
  const quickActionLoading = useSignal(false);
  const quickCorrectionNote = useSignal('');
  const quickProcessingResult = useSignal('');
  const quickNextHandler = useSignal('');

  const error = useSignal('');
  const successMessage = useSignal('');

  useVisibleTask$(async () => {
    const user = authApi.getUser();
    if (user) {
      currentUser.value = user;
    }
    await loadData();
  });

  const loadData = $(async () => {
    loading.value = true;
    error.value = '';
    try {
      const [statsRes, ordersRes] = await Promise.all([
        ordersApi.getStatistics(),
        ordersApi.getList(filters.value),
      ]);
      statistics.value = statsRes;
      orders.value = ordersRes.items;
      total.value = ordersRes.total;
      totalPages.value = ordersRes.total_pages;
    } catch (e: any) {
      error.value = e.message || '加载数据失败';
    } finally {
      loading.value = false;
    }
  });

  const handleFilterChange = $(async (key: keyof ListFilterParams, value: any) => {
    filters.value = {
      ...filters.value,
      [key]: value,
      page: 1,
    };
    await loadData();
  });

  const handlePageChange = $(async (page: number) => {
    filters.value = {
      ...filters.value,
      page,
    };
    await loadData();
  });

  const toggleSelectAll = $(() => {
    selectAll.value = !selectAll.value;
    if (selectAll.value) {
      selectedIds.value = new Set(orders.value.map((o) => o.id));
    } else {
      selectedIds.value = new Set();
    }
  });

  const toggleSelect = $(async (id: number) => {
    const newSet = new Set(selectedIds.value);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    selectedIds.value = newSet;
    selectAll.value = newSet.size === orders.value.length;
  });

  const openBatchModal = $(async (action: 'process' | 'return' | 'close') => {
    batchAction.value = action;
    batchProcessingResult.value = null;
    batchReturnReason.value = '';
    batchCorrectionNote.value = '';
    showBatchModal.value = true;
  });

  const executeBatchAction = $(async () => {
    if (selectedIds.value.size === 0) {
      error.value = '请至少选择一条单据';
      return;
    }

    batchLoading.value = true;
    error.value = '';

    try {
      const items: BatchProcessingItem[] = [];
      for (const id of selectedIds.value) {
        const order = orders.value.find((o) => o.id === id);
        if (!order) continue;

        let toStatus: OrderStatus | undefined;
        let action = '';
        let return_reason: string | undefined;
        let exception_tag: ExceptionTag | undefined;

        if (batchAction.value === 'return') {
          toStatus = '待派发';
          action = '退回补正';
          return_reason = batchReturnReason.value || '批量退回补正';
          exception_tag = '退回补正';
        } else if (batchAction.value === 'process') {
          if (order.status === '待派发') {
            toStatus = '处理中';
            action = '派发';
          } else if (order.status === '处理中' && order.current_node !== '签收回写') {
            toStatus = '处理中';
            action = '推进节点';
          } else {
            continue;
          }
        } else if (batchAction.value === 'close') {
          toStatus = '已关闭';
          action = '关闭';
        }

        items.push({
          order_id: id,
          current_version: order.version,
          action,
          to_status: toStatus,
          return_reason,
          exception_tag,
          exception_reason: return_reason,
          correction_note: batchCorrectionNote.value || undefined,
        });
      }

      const result = await ordersApi.batchProcess({ items });
      batchProcessingResult.value = result;

      if (result.success_count > 0) {
        successMessage.value = `批量处理完成：成功 ${result.success_count} 条，失败 ${result.failed_count} 条`;
        selectedIds.value = new Set();
        selectAll.value = false;
        setTimeout(() => {
          successMessage.value = '';
          loadData();
        }, 2000);
      }
    } catch (e: any) {
      error.value = e.message || '批量处理失败';
    } finally {
      batchLoading.value = false;
    }
  });

  const quickAction = $(async (order: ColdChainOutboundOrder, action: 'assign' | 'advance' | 'close') => {
    quickActionOrder.value = order;
    quickActionType.value = action;
    quickCorrectionNote.value = '';
    quickProcessingResult.value = '';
    quickNextHandler.value = '';
    
    if (action === 'assign') {
      quickNextHandler.value = '李主管';
    } else if (action === 'advance') {
      quickNextHandler.value = order.current_node === '出库复核' ? '李主管' : '王经理';
    }
    
    showQuickActionModal.value = true;
  });

  const executeQuickAction = $(async () => {
    if (!quickActionOrder.value) return;

    quickActionLoading.value = true;
    error.value = '';

    try {
      const order = quickActionOrder.value;
      let request: OrderTransitionRequest;

      if (quickActionType.value === 'assign') {
        request = {
          order_id: order.id,
          current_version: order.version,
          action: '派发',
          to_status: '处理中',
          next_handler: quickNextHandler.value || '李主管',
          correction_note: quickCorrectionNote.value || undefined,
        };
      } else if (quickActionType.value === 'advance') {
        request = {
          order_id: order.id,
          current_version: order.version,
          action: '推进节点',
          to_status: '处理中',
          next_handler: quickNextHandler.value || (order.current_node === '出库复核' ? '李主管' : '王经理'),
          processing_result: quickProcessingResult.value || undefined,
        };
      } else if (quickActionType.value === 'close') {
        request = {
          order_id: order.id,
          current_version: order.version,
          action: '关闭',
          to_status: '已关闭',
          processing_result: quickProcessingResult.value || '复核通过，单据关闭',
          correction_note: quickCorrectionNote.value || undefined,
        };
      } else {
        return;
      }

      await ordersApi.transition(request);
      successMessage.value = '操作成功';
      showQuickActionModal.value = false;
      await loadData();
      setTimeout(() => (successMessage.value = ''), 2000);
    } catch (e: any) {
      error.value = e.message || '操作失败';
    } finally {
      quickActionLoading.value = false;
    }
  });

  const resetFilters = $(async () => {
    filters.value = { page: 1, page_size: 20 };
    await loadData();
  });

  const getStatusTagClass = (status: OrderStatus) => {
    if (status === '待派发') return 'tag-warning';
    if (status === '处理中') return 'tag-info';
    return 'tag-success';
  };

  const getWarningTagClass = (level: WarningLevel) => {
    if (level === '正常') return 'tag-success';
    if (level === '临期') return 'tag-warning';
    return 'tag-danger';
  };

  const getExceptionTagClass = (tag?: ExceptionTag) => {
    if (!tag) return '';
    if (tag === '缺材料') return 'tag-warning';
    if (tag === '超时逾期') return 'tag-danger';
    if (tag === '退回补正') return 'tag-purple';
    if (tag === '状态冲突') return 'tag-danger';
    return 'tag-warning';
  };

  const canProcess = (order: ColdChainOutboundOrder) => {
    if (!currentUser.value) return false;
    const role = currentUser.value.role;

    if (role === 'warehouse_keeper') {
      return order.status === '待派发';
    }
    if (role === 'temp_control_supervisor') {
      return order.status === '处理中' && order.current_node !== '签收回写';
    }
    if (role === 'warehouse_manager') {
      return order.status === '处理中' && order.current_node === '签收回写';
    }
    return false;
  };

  const canReturn = (order: ColdChainOutboundOrder) => {
    if (!currentUser.value) return false;
    return order.status !== '已关闭';
  };

  const hasSelectedException = () => {
    for (const id of selectedIds.value) {
      const order = orders.value.find((o) => o.id === id);
      if (order && order.exception_tag) {
        return true;
      }
    }
    return false;
  };

  if (loading.value && !orders.value.length) {
    return (
      <div class="card">
        <div class="text-center">加载中...</div>
      </div>
    );
  }

  return (
    <div>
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

      {statistics.value && (
        <div class="grid grid-cols-4 mb-4">
          <div class="stat-card">
            <div class="stat-value" style={{ color: '#1890ff' }}>{statistics.value.total}</div>
            <div class="stat-label">全部单据</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style={{ color: '#faad14' }}>{statistics.value.pending_assignment}</div>
            <div class="stat-label">待派发</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style={{ color: '#1890ff' }}>{statistics.value.processing}</div>
            <div class="stat-label">处理中</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style={{ color: '#52c41a' }}>{statistics.value.closed}</div>
            <div class="stat-label">已关闭</div>
          </div>
        </div>
      )}

      {statistics.value && (
        <div class="grid grid-cols-4 mb-4">
          <div class="stat-card">
            <div class="stat-value" style={{ color: '#52c41a' }}>{statistics.value.normal}</div>
            <div class="stat-label">正常</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style={{ color: '#faad14' }}>{statistics.value.near_expiry}</div>
            <div class="stat-label">临期</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style={{ color: '#ff4d4f' }}>{statistics.value.overdue}</div>
            <div class="stat-label">逾期</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style={{ color: '#1890ff' }}>{statistics.value.my_pending}</div>
            <div class="stat-label">我的待办</div>
          </div>
        </div>
      )}

      <div class="card">
        <div class="flex justify-between items-center mb-4">
          <h2 class="card-title" style={{ marginBottom: 0 }}>冷链出库单列表</h2>
          <div class="flex gap-2">
            {currentUser.value?.role === 'warehouse_keeper' && (
              <button
                class="btn btn-success btn-sm"
                onClick$={() => nav('/orders/create')}
              >
                + 创建出库单
              </button>
            )}
            {currentUser.value?.role === 'warehouse_keeper' && selectedIds.value.size > 0 && (
              <button
                class="btn btn-primary btn-sm"
                onClick$={() => openBatchModal('process')}
              >
                批量派发 ({selectedIds.value.size})
              </button>
            )}
            {currentUser.value?.role === 'temp_control_supervisor' && selectedIds.value.size > 0 && (
              <button
                class="btn btn-primary btn-sm"
                onClick$={() => openBatchModal('process')}
              >
                批量推进 ({selectedIds.value.size})
              </button>
            )}
            {currentUser.value?.role === 'warehouse_manager' && selectedIds.value.size > 0 && (
              <button
                class="btn btn-success btn-sm"
                onClick$={() => openBatchModal('close')}
              >
                批量关闭 ({selectedIds.value.size})
              </button>
            )}
            {selectedIds.value.size > 0 && (
              <button
                class="btn btn-danger btn-sm"
                onClick$={() => openBatchModal('return')}
              >
                批量退回 ({selectedIds.value.size})
              </button>
            )}
          </div>
        </div>

        <div class="filter-bar">
          <div class="filter-item">
            <label>状态：</label>
            <select
              value={filters.value.status || ''}
              onChange$={(e) => handleFilterChange('status', (e.target as HTMLSelectElement).value || undefined)}
            >
              <option value="">全部</option>
              <option value="待派发">待派发</option>
              <option value="处理中">处理中</option>
              <option value="已关闭">已关闭</option>
            </select>
          </div>
          <div class="filter-item">
            <label>优先级：</label>
            <select
              value={filters.value.priority || ''}
              onChange$={(e) => handleFilterChange('priority', (e.target as HTMLSelectElement).value || undefined)}
            >
              <option value="">全部</option>
              <option value="高">高</option>
              <option value="中">中</option>
              <option value="低">低</option>
            </select>
          </div>
          <div class="filter-item">
            <label>预警：</label>
            <select
              value={filters.value.warning_level || ''}
              onChange$={(e) => handleFilterChange('warning_level', (e.target as HTMLSelectElement).value || undefined)}
            >
              <option value="">全部</option>
              <option value="正常">正常</option>
              <option value="临期">临期</option>
              <option value="逾期">逾期</option>
            </select>
          </div>
          <div class="filter-item">
            <label>异常：</label>
            <select
              value={filters.value.exception_tag || ''}
              onChange$={(e) => handleFilterChange('exception_tag', (e.target as HTMLSelectElement).value || undefined)}
            >
              <option value="">全部</option>
              <option value="缺材料">缺材料</option>
              <option value="超时逾期">超时逾期</option>
              <option value="退回补正">退回补正</option>
              <option value="状态冲突">状态冲突</option>
              <option value="温控异常">温控异常</option>
            </select>
          </div>
          <div class="filter-item">
            <label>节点：</label>
            <select
              value={filters.value.current_node || ''}
              onChange$={(e) => handleFilterChange('current_node', (e.target as HTMLSelectElement).value || undefined)}
            >
              <option value="">全部</option>
              <option value="出库复核">出库复核</option>
              <option value="装车交接">装车交接</option>
              <option value="签收回写">签收回写</option>
            </select>
          </div>
          <div class="filter-item">
            <label>搜索：</label>
            <input
              type="text"
              placeholder="单号/客户/产品"
              value={filters.value.search || ''}
              onInput$={(e) => handleFilterChange('search', (e.target as HTMLInputElement).value)}
            />
          </div>
          <button class="btn btn-default btn-sm" onClick$={resetFilters}>
            重置
          </button>
        </div>

        <table class="table">
          <thead>
            <tr>
              <th style={{ width: '40px' }}>
                <input
                  type="checkbox"
                  class="checkbox"
                  checked={selectAll.value}
                  onChange$={toggleSelectAll}
                />
              </th>
              <th>单号</th>
              <th>客户</th>
              <th>产品</th>
              <th>数量</th>
              <th>优先级</th>
              <th>状态</th>
              <th>当前节点</th>
              <th>责任人</th>
              <th>当前处理人</th>
              <th>截止时间</th>
              <th>预警</th>
              <th>异常标签</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {orders.value.map((order) => (
              <tr key={order.id}>
                <td>
                  <input
                    type="checkbox"
                    class="checkbox"
                    checked={selectedIds.value.has(order.id)}
                    onChange$={() => toggleSelect(order.id)}
                    disabled={order.status === '已关闭'}
                  />
                </td>
                <td>
                  <a href={`/orders/${order.id}`} style={{ fontWeight: 600 }}>
                    {order.order_no}
                  </a>
                </td>
                <td>{order.customer_name}</td>
                <td>{order.product_name}</td>
                <td>{order.quantity}</td>
                <td>
                  <span
                    class="tag"
                    style={{
                      backgroundColor: `${PriorityColors[order.priority]}20`,
                      color: PriorityColors[order.priority],
                      border: `1px solid ${PriorityColors[order.priority]}`,
                    }}
                  >
                    {order.priority}
                  </span>
                </td>
                <td>
                  <span
                    class={`tag ${getStatusTagClass(order.status)}`}
                    style={{
                      backgroundColor: `${StatusColors[order.status]}20`,
                      color: StatusColors[order.status],
                      border: `1px solid ${StatusColors[order.status]}`,
                    }}
                  >
                    {order.status}
                  </span>
                </td>
                <td>{order.current_node}</td>
                <td>{order.responsible_person}</td>
                <td>
                  {order.current_handler || (
                    <span class="text-gray">未指派</span>
                  )}
                </td>
                <td>
                  <div>{order.deadline}</div>
                  {order.warning_level !== '正常' && (
                    <div class="text-sm text-gray mt-2">
                      责任人: {order.responsible_person}
                    </div>
                  )}
                </td>
                <td>
                  <span
                    class={`tag ${getWarningTagClass(order.warning_level)}`}
                    style={{
                      backgroundColor: `${WarningLevelColors[order.warning_level]}20`,
                      color: WarningLevelColors[order.warning_level],
                      border: `1px solid ${WarningLevelColors[order.warning_level]}`,
                    }}
                  >
                    {order.warning_level}
                  </span>
                </td>
                <td>
                  {order.exception_tag ? (
                    <span
                      class={`tag ${getExceptionTagClass(order.exception_tag)}`}
                      style={{
                        backgroundColor: `${ExceptionTagColors[order.exception_tag]}20`,
                        color: ExceptionTagColors[order.exception_tag],
                        border: `1px solid ${ExceptionTagColors[order.exception_tag]}`,
                      }}
                    >
                      {order.exception_tag}
                    </span>
                  ) : (
                    <span class="text-gray">-</span>
                  )}
                </td>
                <td>
                  <div class="flex gap-2">
                    <button
                      class="btn btn-default btn-sm"
                      onClick$={() => nav(`/orders/${order.id}`)}
                    >
                      详情
                    </button>
                    {canProcess(order) && order.status === '待派发' && (
                      <button
                        class="btn btn-primary btn-sm"
                        onClick$={() => quickAction(order, 'assign')}
                      >
                        派发
                      </button>
                    )}
                    {canProcess(order) && order.status === '处理中' && order.current_node !== '签收回写' && (
                      <button
                        class="btn btn-primary btn-sm"
                        onClick$={() => quickAction(order, 'advance')}
                      >
                        推进
                      </button>
                    )}
                    {canProcess(order) && order.status === '处理中' && order.current_node === '签收回写' && (
                      <button
                        class="btn btn-success btn-sm"
                        onClick$={() => quickAction(order, 'close')}
                      >
                        关闭
                      </button>
                    )}
                    {canReturn(order) && order.status !== '已关闭' && (
                      <button
                        class="btn btn-danger btn-sm"
                        onClick$={() => {
                          selectedIds.value = new Set([order.id]);
                          openBatchModal('return');
                        }}
                      >
                        退回
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {orders.value.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px', color: '#8c8c8c' }}>
            暂无数据
          </div>
        )}

        {totalPages.value > 1 && (
          <div class="flex justify-center items-center gap-2 mt-4">
            <button
              class="btn btn-default btn-sm"
              disabled={filters.value.page === 1}
              onClick$={() => handlePageChange(filters.value.page! - 1)}
            >
              上一页
            </button>
            <span style={{ color: '#8c8c8c' }}>
              第 {filters.value.page} 页 / 共 {totalPages.value} 页 ({total.value} 条)
            </span>
            <button
              class="btn btn-default btn-sm"
              disabled={filters.value.page === totalPages.value}
              onClick$={() => handlePageChange(filters.value.page! + 1)}
            >
              下一页
            </button>
          </div>
        )}
      </div>

      {showBatchModal.value && (
        <div class="modal-overlay" onClick$={() => !batchLoading.value && (showBatchModal.value = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">
                {batchAction.value === 'process' && '批量处理'}
                {batchAction.value === 'return' && '批量退回补正'}
                {batchAction.value === 'close' && '批量关闭'}
              </div>
              <button
                class="btn btn-default btn-sm"
                onClick$={() => (showBatchModal.value = false)}
                disabled={batchLoading.value}
              >
                ×
              </button>
            </div>
            <div class="modal-body">
              {batchProcessingResult.value ? (
                <div>
                  <div class="alert alert-info mb-4">
                    处理结果：共 {batchProcessingResult.value.total} 条，
                    成功 {batchProcessingResult.value.success_count} 条，
                    失败 {batchProcessingResult.value.failed_count} 条
                  </div>
                  <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                    {batchProcessingResult.value.results.map((r: BatchProcessingResultItem) => (
                      <div
                        key={r.order_id}
                        class="mb-2"
                        style={{
                          padding: '12px',
                          borderRadius: '4px',
                          backgroundColor: r.success ? '#f6ffed' : '#fff2f0',
                          border: `1px solid ${r.success ? '#b7eb8f' : '#ffccc7'}`,
                        }}
                      >
                        <div class="flex justify-between items-center">
                          <span style={{ fontWeight: 600 }}>{r.order_no}</span>
                          <span
                            class={`tag ${r.success ? 'tag-success' : 'tag-danger'}`}
                          >
                            {r.success ? '成功' : '失败'}
                          </span>
                        </div>
                        <div class="text-sm" style={{ marginTop: '4px' }}>
                          {r.message}
                        </div>
                        {r.status && (
                          <div class="flex gap-3 flex-wrap text-sm text-gray" style={{ marginTop: '6px' }}>
                            <span>
                              状态：
                              <span style={{ color: StatusColors[r.status], fontWeight: 500 }}>
                                {r.status}
                              </span>
                            </span>
                            <span>版本：v{r.version}</span>
                            {r.warning_level && (
                              <span>
                                预警：
                                <span style={{ color: WarningLevelColors[r.warning_level], fontWeight: 500 }}>
                                  {r.warning_level}
                                </span>
                              </span>
                            )}
                            {r.current_handler && (
                              <span>当前处理人：{r.current_handler}</span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <div class="mb-4">
                    确认对 <strong>{selectedIds.value.size}</strong> 条单据执行
                    <strong>
                      {batchAction.value === 'process' ? '批量处理' : batchAction.value === 'return' ? '批量退回补正' : '批量关闭'}
                    </strong>
                    操作？
                  </div>
                  {batchAction.value === 'return' && (
                    <div class="form-group">
                      <label class="form-label">退回原因</label>
                      <textarea
                        class="form-textarea"
                        value={batchReturnReason.value}
                        onInput$={(e) => (batchReturnReason.value = (e.target as HTMLTextAreaElement).value)}
                        placeholder="请输入退回原因"
                      />
                    </div>
                  )}

                  {(batchAction.value === 'process' || batchAction.value === 'close') && (
                    <div class="form-group">
                      <label class="form-label">
                        补正说明 / 异常解决结论
                        {hasSelectedException() && (
                          <span class="text-danger"> *</span>
                        )}
                        {batchAction.value === 'process' && !hasSelectedException() && (
                          <span class="text-gray" style={{ fontSize: '12px', marginLeft: '8px' }}>
                            （可选，用于记录补正或异常解决的详细说明）
                          </span>
                        )}
                      </label>
                      <textarea
                        class="form-textarea"
                        value={batchCorrectionNote.value}
                        onInput$={(e) => (batchCorrectionNote.value = (e.target as HTMLTextAreaElement).value)}
                        placeholder={
                          batchAction.value === 'close'
                            ? '请输入复核意见或异常解决说明'
                            : '请填写补正说明和异常解决结论'
                        }
                      />
                      {hasSelectedException() && (
                        <div class="text-sm text-danger" style={{ marginTop: '4px' }}>
                          选中的单据中存在异常标签，请填写补正说明
                        </div>
                      )}
                    </div>
                  )}
                  <div class="alert alert-warning" style={{ marginTop: '16px' }}>
                    <strong>注意：</strong>系统将逐条拦截不符合条件的单据（如逾期、缺资料、版本冲突、越权等），不会整批放行。
                  </div>
                </div>
              )}
            </div>
            <div class="modal-footer">
              {!batchProcessingResult.value ? (
                <>
                  <button
                    class="btn btn-default"
                    onClick$={() => (showBatchModal.value = false)}
                    disabled={batchLoading.value}
                  >
                    取消
                  </button>
                  <button
                    class="btn btn-primary"
                    onClick$={executeBatchAction}
                    disabled={
                      batchLoading.value ||
                      (batchAction.value === 'return' && !batchReturnReason.value.trim()) ||
                      ((batchAction.value === 'process' || batchAction.value === 'close') && hasSelectedException() && !batchCorrectionNote.value.trim())
                    }
                  >
                    {batchLoading.value ? '处理中...' : '确认执行'}
                  </button>
                </>
              ) : (
                <button
                  class="btn btn-primary"
                  onClick$={() => {
                    showBatchModal.value = false;
                    loadData();
                  }}
                >
                  确定
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showQuickActionModal.value && quickActionOrder.value && (
        <div class="modal-overlay" onClick$={() => !quickActionLoading.value && (showQuickActionModal.value = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">
                {quickActionType.value === 'assign' && '派发单据'}
                {quickActionType.value === 'advance' && '推进节点'}
                {quickActionType.value === 'close' && '关闭单据'}
              </div>
              <button
                class="btn btn-default btn-sm"
                onClick$={() => (showQuickActionModal.value = false)}
                disabled={quickActionLoading.value}
              >
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="mb-4">
                <strong>单据：</strong>{quickActionOrder.value.order_no}
                <br />
                <strong>当前状态：</strong>
                <span
                  style={{
                    color: StatusColors[quickActionOrder.value.status],
                    marginLeft: '4px',
                  }}
                >
                  {quickActionOrder.value.status}
                </span>
                <br />
                <strong>当前节点：</strong>{quickActionOrder.value.current_node}
                {quickActionOrder.value.exception_tag && (
                  <>
                    <br />
                    <strong>异常标签：</strong>
                    <span
                      class="tag"
                      style={{
                        marginLeft: '4px',
                        backgroundColor: `${ExceptionTagColors[quickActionOrder.value.exception_tag]}20`,
                        color: ExceptionTagColors[quickActionOrder.value.exception_tag],
                        border: `1px solid ${ExceptionTagColors[quickActionOrder.value.exception_tag]}`,
                      }}
                    >
                      {quickActionOrder.value.exception_tag}
                    </span>
                  </>
                )}
              </div>

              {quickActionType.value === 'assign' && (
                <div class="form-group">
                  <label class="form-label">下一处理人</label>
                  <select
                    class="form-select"
                    value={quickNextHandler.value}
                    onChange$={(e) => (quickNextHandler.value = (e.target as HTMLSelectElement).value)}
                  >
                    <option value="">请选择</option>
                    <option value="李主管">李主管（温控主管）</option>
                    <option value="王经理">王经理（仓储经理）</option>
                  </select>
                </div>
              )}

              {(quickActionType.value === 'advance' || quickActionType.value === 'close') && (
                <div class="form-group">
                  <label class="form-label">处理结果</label>
                  <textarea
                    class="form-textarea"
                    value={quickProcessingResult.value}
                    onInput$={(e) => (quickProcessingResult.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder={quickActionType.value === 'close' ? '请输入复核意见' : '请输入处理结果（可选）'}
                  />
                </div>
              )}

              {(quickActionType.value === 'assign' || quickActionType.value === 'close') && (
                <div class="form-group">
                  <label class="form-label">
                    补正说明 / 异常解决结论
                    {quickActionOrder.value.exception_tag && (
                      <span class="text-danger"> *</span>
                    )}
                  </label>
                  <textarea
                    class="form-textarea"
                    value={quickCorrectionNote.value}
                    onInput$={(e) => (quickCorrectionNote.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder={
                      quickActionType.value === 'close'
                        ? '请输入复核意见或异常解决说明'
                        : '请填写补正说明和异常解决结论'
                    }
                  />
                  {quickActionOrder.value.exception_tag && (
                    <div class="text-sm text-danger" style={{ marginTop: '4px' }}>
                      当前单据存在异常标签（{quickActionOrder.value.exception_tag}），请填写补正说明
                    </div>
                  )}
                </div>
              )}

              <div class="alert alert-warning">
                <strong>注意：</strong>
                <ul style={{ marginLeft: '20px', marginTop: '8px' }}>
                  <li>系统将核对当前角色、当前状态和必填附件</li>
                  <li>逾期或缺资料的单据会被拦截，继续留在待处理列表</li>
                  <li>版本号不一致的提交将被拒绝（防止重复提交）</li>
                </ul>
              </div>
            </div>
            <div class="modal-footer">
              <button
                class="btn btn-default"
                onClick$={() => (showQuickActionModal.value = false)}
                disabled={quickActionLoading.value}
              >
                取消
              </button>
              <button
                class="btn btn-primary"
                onClick$={executeQuickAction}
                disabled={
                  quickActionLoading.value ||
                  (quickActionType.value === 'assign' && !quickNextHandler.value) ||
                  (quickActionType.value === 'assign' && quickActionOrder.value.exception_tag && !quickCorrectionNote.value.trim()) ||
                  (quickActionType.value === 'close' && quickActionOrder.value.exception_tag && !quickCorrectionNote.value.trim())
                }
              >
                {quickActionLoading.value ? '处理中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
