import { component$, useSignal, useTask$, $, useVisibleTask$ } from '@builder.io/qwik';
import { useNavigate, useLocation } from '@builder.io/qwik-city';
import { ordersApi } from '~/services/api';
import {
  type ColdChainOutboundOrderDetail,
  type OrderTransitionRequest,
  type ProcessingNode,
  type OrderStatus,
  StatusColors,
  WarningLevelColors,
  PriorityColors,
  ExceptionTagColors,
  RoleLabels,
  type User,
  type ProcessingRecord,
  type Attachment,
} from '~/types';
import { authApi } from '~/services/api';

export default component$(() => {
  const nav = useNavigate();
  const location = useLocation();
  const orderId = parseInt(location.params.id);

  const order = useSignal<ColdChainOutboundOrderDetail | null>(null);
  const currentUser = useSignal<User | null>(null);
  const loading = useSignal(true);
  const error = useSignal('');
  const successMessage = useSignal('');

  const activeTab = useSignal<'info' | 'processing' | 'attachments' | 'audit'>('info');

  const showActionModal = useSignal(false);
  const actionType = useSignal<'process' | 'return' | 'close'>('process');
  const actionLoading = useSignal(false);

  const processingResult = useSignal('');
  const returnReason = useSignal('');
  const nextHandler = useSignal('');
  const correctionNote = useSignal('');

  const attachmentNode = useSignal<ProcessingNode>('出库复核');
  const isRequiredAttachment = useSignal(true);
  const uploadLoading = useSignal(false);
  const selectedFile = useSignal<File | null>(null);

  const auditRemark = useSignal('');
  const auditLoading = useSignal(false);

  useVisibleTask$(async () => {
    const user = authApi.getUser();
    if (user) {
      currentUser.value = user;
    }
    await loadOrder();
  });

  const loadOrder = $(async () => {
    loading.value = true;
    error.value = '';
    try {
      const detail = await ordersApi.getDetail(orderId);
      order.value = detail;
    } catch (e: any) {
      error.value = e.message || '加载单据详情失败';
    } finally {
      loading.value = false;
    }
  });

  const openActionModal = $(async (action: 'process' | 'return' | 'close') => {
    actionType.value = action;
    processingResult.value = '';
    returnReason.value = '';
    nextHandler.value = '';
    correctionNote.value = '';
    showActionModal.value = true;
  });

  const executeAction = $(async () => {
    if (!order.value) return;

    actionLoading.value = true;
    error.value = '';

    try {
      let toStatus: OrderStatus | undefined;
      let action = '';

      if (actionType.value === 'return') {
        toStatus = '待派发';
        action = '退回补正';
      } else if (actionType.value === 'close') {
        toStatus = '已关闭';
        action = '关闭';
      } else {
        if (order.value.status === '待派发') {
          toStatus = '处理中';
          action = '派发';
        } else if (order.value.status === '处理中' && order.value.current_node !== '签收回写') {
          toStatus = '处理中';
          action = '推进节点';
        } else if (order.value.status === '处理中' && order.value.current_node === '签收回写') {
          toStatus = '已关闭';
          action = '关闭';
        }
      }

      const request: OrderTransitionRequest = {
        order_id: order.value.id,
        current_version: order.value.version,
        action,
        to_status: toStatus,
        processing_result: processingResult.value || undefined,
        return_reason: returnReason.value || undefined,
        next_handler: nextHandler.value || undefined,
        correction_note: correctionNote.value || undefined,
      };

      const result = await ordersApi.transition(request);
      order.value = result;
      successMessage.value = '操作成功';
      showActionModal.value = false;
      setTimeout(() => (successMessage.value = ''), 2000);
    } catch (e: any) {
      error.value = e.message || '操作失败';
    } finally {
      actionLoading.value = false;
    }
  });

  const handleFileUpload = $(async () => {
    if (!order.value || !selectedFile.value) return;

    uploadLoading.value = true;
    error.value = '';

    try {
      await ordersApi.uploadAttachment(
        order.value.id,
        selectedFile.value,
        attachmentNode.value,
        isRequiredAttachment.value
      );
      await loadOrder();
      selectedFile.value = null;
      successMessage.value = '附件上传成功';
      setTimeout(() => (successMessage.value = ''), 2000);
    } catch (e: any) {
      error.value = e.message || '上传失败';
    } finally {
      uploadLoading.value = false;
    }
  });

  const handleAddAuditRemark = $(async () => {
    if (!order.value || !auditRemark.value.trim()) return;

    auditLoading.value = true;
    error.value = '';

    try {
      await ordersApi.addAuditRemark(order.value.id, auditRemark.value.trim());
      await loadOrder();
      auditRemark.value = '';
      successMessage.value = '备注添加成功';
      setTimeout(() => (successMessage.value = ''), 2000);
    } catch (e: any) {
      error.value = e.message || '添加失败';
    } finally {
      auditLoading.value = false;
    }
  });

  const requiredAttachmentsMap: Record<ProcessingNode, string[]> = {
    '出库复核': ['出库单', '温控记录', '质检报告'],
    '装车交接': ['装车单', '温度监控记录', '交接单'],
    '签收回写': ['签收单', '回单确认', '全程温控报告'],
  };

  const getRequiredAttachmentsInfo = () => {
    if (!order.value) return [];
    const nodes: ProcessingNode[] = ['出库复核', '装车交接', '签收回写'];
    return nodes.map((node) => {
      const required = requiredAttachmentsMap[node];
      const attachments = required.map((name) => {
        const uploaded = order.value?.attachments.some(
          (att) => att.node === node && att.is_required && att.file_name.includes(name)
        );
        return { name, uploaded };
      });
      const completedCount = attachments.filter((a) => a.uploaded).length;
      return {
        node,
        attachments,
        completedCount,
        total: required.length,
        allCompleted: completedCount === required.length,
        isCurrent: node === order.value?.current_node,
      };
    });
  };

  const getIsCorrectionComplete = () => {
    if (!order.value) return true;
    if (order.value.status !== '待派发') return true;
    const node = order.value.current_node;
    const required = requiredAttachmentsMap[node];
    return required.every((name) =>
      order.value?.attachments.some(
        (att) => att.node === node && att.is_required && att.file_name.includes(name)
      )
    );
  };

  const canProcess = () => {
    if (!order.value || !currentUser.value) return false;
    const role = currentUser.value.role;
    const status = order.value.status;
    const node = order.value.current_node;

    if (role === 'warehouse_keeper') {
      return status === '待派发' && getIsCorrectionComplete();
    }
    if (role === 'temp_control_supervisor') {
      return status === '处理中' && node !== '签收回写';
    }
    if (role === 'warehouse_manager') {
      return status === '处理中' && node === '签收回写';
    }
    return false;
  };

  const canReturn = () => {
    return order.value && order.value.status !== '已关闭';
  };

  const getStatusTagClass = (status: OrderStatus) => {
    if (status === '待派发') return 'tag-warning';
    if (status === '处理中') return 'tag-info';
    return 'tag-success';
  };

  const getWarningTagClass = (level: string) => {
    if (level === '正常') return 'tag-success';
    if (level === '临期') return 'tag-warning';
    return 'tag-danger';
  };

  const getNodeProgress = (currentNode: ProcessingNode) => {
    const nodes: ProcessingNode[] = ['出库复核', '装车交接', '签收回写'];
    const currentIndex = nodes.indexOf(currentNode);
    return ((currentIndex + 1) / nodes.length) * 100;
  };

  const getNodeIndex = (node: ProcessingNode) => {
    const nodes: ProcessingNode[] = ['出库复核', '装车交接', '签收回写'];
    return nodes.indexOf(node);
  };

  const getActionButtonText = () => {
    if (!order.value) return '';
    const status = order.value.status;
    const node = order.value.current_node;

    if (status === '待派发') return '派发';
    if (status === '处理中' && node !== '签收回写') return '推进节点';
    if (status === '处理中' && node === '签收回写') return '关闭';
    return '处理';
  };

  if (loading.value) {
    return (
      <div class="card">
        <div class="text-center">加载中...</div>
      </div>
    );
  }

  if (!order.value) {
    return (
      <div class="card">
        <div class="text-center text-danger">单据不存在</div>
        <div style={{ textAlign: 'center', marginTop: '16px' }}>
          <button class="btn btn-default" onClick$={() => nav('/')}>
            返回列表
          </button>
        </div>
      </div>
    );
  }

  const nodes: ProcessingNode[] = ['出库复核', '装车交接', '签收回写'];
  const currentNodeIndex = getNodeIndex(order.value.current_node);

  return (
    <div>
      <div class="breadcrumb">
        <a href="/">列表</a>
        <span class="breadcrumb-separator">/</span>
        <span>冷链出库单详情</span>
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
        <div class="flex justify-between items-start">
          <div>
            <h2 style={{ fontSize: '20px', marginBottom: '8px' }}>
              {order.value.order_no}
            </h2>
            <div class="flex gap-2 items-center flex-wrap">
              <span
                class={`tag ${getStatusTagClass(order.value.status)}`}
                style={{
                  backgroundColor: `${StatusColors[order.value.status]}20`,
                  color: StatusColors[order.value.status],
                  border: `1px solid ${StatusColors[order.value.status]}`,
                }}
              >
                {order.value.status}
              </span>
              <span
                class="tag"
                style={{
                  backgroundColor: `${PriorityColors[order.value.priority]}20`,
                  color: PriorityColors[order.value.priority],
                  border: `1px solid ${PriorityColors[order.value.priority]}`,
                }}
              >
                优先级: {order.value.priority}
              </span>
              <span
                class={`tag ${getWarningTagClass(order.value.warning_level)}`}
                style={{
                  backgroundColor: `${WarningLevelColors[order.value.warning_level]}20`,
                  color: WarningLevelColors[order.value.warning_level],
                  border: `1px solid ${WarningLevelColors[order.value.warning_level]}`,
                }}
              >
                {order.value.warning_level}
              </span>
              {order.value.exception_tag && (
                <span
                  class="tag"
                  style={{
                    backgroundColor: `${ExceptionTagColors[order.value.exception_tag]}20`,
                    color: ExceptionTagColors[order.value.exception_tag],
                    border: `1px solid ${ExceptionTagColors[order.value.exception_tag]}`,
                  }}
                >
                  {order.value.exception_tag}
                </span>
              )}
            </div>
          </div>
          <div class="flex gap-2">
            <button class="btn btn-default btn-sm" onClick$={() => nav('/')}>
              返回列表
            </button>
            {canProcess() && (
              <button
                class="btn btn-primary btn-sm"
                onClick$={() => openActionModal('process')}
              >
                {getActionButtonText()}
              </button>
            )}
            {canReturn() && (
              <button
                class="btn btn-danger btn-sm"
                onClick$={() => openActionModal('return')}
              >
                退回补正
              </button>
            )}
            {order.value.status === '处理中' && order.value.current_node === '签收回写' && (
              <button
                class="btn btn-success btn-sm"
                onClick$={() => openActionModal('close')}
              >
                关闭
              </button>
            )}
          </div>
        </div>

        <div class="mt-4">
          <div class="flex justify-between items-center mb-2">
            {nodes.map((node, index) => (
              <div
                key={node}
                style={{
                  flex: 1,
                  textAlign: 'center',
                  fontWeight: index <= currentNodeIndex ? 600 : 400,
                  color: index <= currentNodeIndex ? '#1890ff' : '#8c8c8c',
                }}
              >
                {index < currentNodeIndex && '✓ '}
                {node}
              </div>
            ))}
          </div>
          <div class="progress-bar">
            <div
              class="progress-bar-fill"
              style={{ width: `${getNodeProgress(order.value.current_node)}%` }}
            />
          </div>
        </div>

        <div class="tab-bar mt-4">
          <div
            class={`tab-item ${activeTab.value === 'info' ? 'active' : ''}`}
            onClick$={() => (activeTab.value = 'info')}
          >
            基本信息
          </div>
          <div
            class={`tab-item ${activeTab.value === 'processing' ? 'active' : ''}`}
            onClick$={() => (activeTab.value = 'processing')}
          >
            处理记录 ({order.value.processing_records.length})
          </div>
          <div
            class={`tab-item ${activeTab.value === 'attachments' ? 'active' : ''}`}
            onClick$={() => (activeTab.value = 'attachments')}
          >
            附件 ({order.value.attachments.length})
          </div>
          <div
            class={`tab-item ${activeTab.value === 'audit' ? 'active' : ''}`}
            onClick$={() => (activeTab.value = 'audit')}
          >
            审计备注 ({order.value.audit_remarks.length})
          </div>
        </div>

        {activeTab.value === 'info' && (
          <div>
            <div class="detail-section">
              <h3>基本信息</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">单号：</span>
                  <span class="detail-value">{order.value.order_no}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">版本：</span>
                  <span class="detail-value">v{order.value.version}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">客户名称：</span>
                  <span class="detail-value">{order.value.customer_name}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">产品名称：</span>
                  <span class="detail-value">{order.value.product_name}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">数量：</span>
                  <span class="detail-value">{order.value.quantity}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">温度要求：</span>
                  <span class="detail-value">{order.value.temperature_requirement}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">责任人：</span>
                  <span class="detail-value">{order.value.responsible_person}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">当前处理人：</span>
                  <span class="detail-value">
                    {order.value.current_handler || '未指派'}
                  </span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">截止时间：</span>
                  <span
                    class="detail-value"
                    style={{
                      color: order.value.warning_level === '逾期' ? '#ff4d4f' : 'inherit',
                    }}
                  >
                    {order.value.deadline}
                  </span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">创建人：</span>
                  <span class="detail-value">{order.value.created_by}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">创建时间：</span>
                  <span class="detail-value">
                    {new Date(order.value.created_at).toLocaleString('zh-CN')}
                  </span>
                </div>
                {order.value.updated_at && (
                  <div class="detail-item">
                    <span class="detail-label">更新时间：</span>
                    <span class="detail-value">
                      {new Date(order.value.updated_at).toLocaleString('zh-CN')}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {order.value.exception_reason && (
              <div class="detail-section">
                <h3>异常原因</h3>
                <div class="alert alert-warning">
                  <strong>异常标签：</strong>
                  {order.value.exception_tag && (
                    <span
                      class="tag"
                      style={{
                        marginLeft: '8px',
                        backgroundColor: `${ExceptionTagColors[order.value.exception_tag]}20`,
                        color: ExceptionTagColors[order.value.exception_tag],
                        border: `1px solid ${ExceptionTagColors[order.value.exception_tag]}`,
                      }}
                    >
                      {order.value.exception_tag}
                    </span>
                  )}
                  <div style={{ marginTop: '8px' }}>
                    {order.value.exception_reason}
                  </div>
                </div>
              </div>
            )}

            <div class="detail-section">
              <h3>
                必填附件清单
                {order.value.status === '待派发' && (
                  <span
                    class="tag"
                    style={{
                      marginLeft: '8px',
                      backgroundColor: getIsCorrectionComplete() ? '#f6ffed' : '#fff2f0',
                      color: getIsCorrectionComplete() ? '#52c41a' : '#ff4d4f',
                      border: `1px solid ${getIsCorrectionComplete() ? '#b7eb8f' : '#ffccc7'}`,
                    }}
                  >
                    {getIsCorrectionComplete() ? '✓ 补正完成' : '✗ 待补正'}
                  </span>
                )}
              </h3>
              {getRequiredAttachmentsInfo().map((item: any) => (
                <div
                  key={item.node}
                  style={{
                    padding: '12px',
                    marginBottom: '12px',
                    borderRadius: '4px',
                    backgroundColor: item.isCurrent ? '#e6f7ff' : '#fafafa',
                    border: `1px solid ${item.isCurrent ? '#91d5ff' : '#d9d9d9'}`,
                  }}
                >
                  <div class="flex justify-between items-center mb-2">
                    <strong>
                      {item.isCurrent && '📍 '}
                      {item.node}
                    </strong>
                    <span
                      class="tag"
                      style={{
                        backgroundColor: item.allCompleted ? '#f6ffed' : '#fff2f0',
                        color: item.allCompleted ? '#52c41a' : '#ff4d4f',
                        border: `1px solid ${item.allCompleted ? '#b7eb8f' : '#ffccc7'}`,
                      }}
                    >
                      {item.completedCount}/{item.total} 已上传
                    </span>
                  </div>
                  <div class="flex gap-2 flex-wrap">
                    {item.attachments.map((att: any) => (
                      <span
                        key={att.name}
                        class="tag"
                        style={{
                          backgroundColor: att.uploaded ? '#f6ffed' : '#fff2f0',
                          color: att.uploaded ? '#52c41a' : '#ff4d4f',
                          border: `1px solid ${att.uploaded ? '#b7eb8f' : '#ffccc7'}`,
                        }}
                      >
                        {att.uploaded ? '✓' : '✗'} {att.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {order.value.status === '待派发' && !getIsCorrectionComplete() && (
                <div class="alert alert-warning" style={{ marginTop: '12px' }}>
                  <strong>补正提示：</strong>
                  请先上传当前节点的所有必填附件，然后才能派发单据。
                </div>
              )}
            </div>

            {order.value.exception_reasons.length > 0 && (
              <div class="detail-section">
                <h3>异常历史</h3>
                {order.value.exception_reasons.map((e) => (
                  <div
                    key={e.id}
                    class="mb-2"
                    style={{
                      padding: '12px',
                      borderRadius: '4px',
                      backgroundColor: e.resolved ? '#f6ffed' : '#fffbe6',
                      border: `1px solid ${e.resolved ? '#b7eb8f' : '#ffe58f'}`,
                    }}
                  >
                    <div class="flex justify-between items-center">
                      <div>
                        <span
                          class="tag"
                          style={{
                            marginRight: '8px',
                            backgroundColor: `${ExceptionTagColors[e.exception_tag]}20`,
                            color: ExceptionTagColors[e.exception_tag],
                            border: `1px solid ${ExceptionTagColors[e.exception_tag]}`,
                          }}
                        >
                          {e.exception_tag}
                        </span>
                        <span class="text-sm text-gray">
                          [{e.node}] {e.reported_by} · {new Date(e.created_at).toLocaleString('zh-CN')}
                        </span>
                      </div>
                      <span class={`tag ${e.resolved ? 'tag-success' : 'tag-warning'}`}>
                        {e.resolved ? '已解决' : '未解决'}
                      </span>
                    </div>
                    <div style={{ marginTop: '8px' }}>
                      <div><strong>异常原因：</strong>{e.reason}</div>
                    </div>
                    {e.resolved && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '8px',
                          backgroundColor: '#ffffff',
                          borderRadius: '4px',
                          border: '1px solid #d9d9d9',
                        }}
                      >
                        <div class="text-sm text-gray">
                          {e.resolved_by && <span>解决人：{e.resolved_by}</span>}
                          {e.resolved_at && (
                            <span style={{ marginLeft: '16px' }}>
                              解决时间：{new Date(e.resolved_at).toLocaleString('zh-CN')}
                            </span>
                          )}
                        </div>
                        {e.correction_note && (
                          <div style={{ marginTop: '4px' }}>
                            <strong>补正说明：</strong>{e.correction_note}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab.value === 'processing' && (
          <div>
            <div class="detail-section">
              <h3>处理记录（审计轨迹）</h3>
              <div class="timeline">
                {order.value.processing_records.map((record: ProcessingRecord) => (
                  <div key={record.id} class="timeline-item">
                    <div class="timeline-time">
                      {new Date(record.created_at).toLocaleString('zh-CN')}
                    </div>
                    <div class="timeline-content">
                      <div style={{ fontWeight: 600, marginBottom: '4px' }}>
                        {record.action}
                        <span
                          class="tag tag-info"
                          style={{ marginLeft: '8px' }}
                        >
                          {record.node}
                        </span>
                        <span
                          class="tag"
                          style={{
                            marginLeft: '4px',
                            backgroundColor: '#f0f0f0',
                          }}
                        >
                          {RoleLabels[record.handler_role]} - {record.handler}
                        </span>
                      </div>
                      {record.from_status && record.to_status && (
                        <div class="text-sm" style={{ marginBottom: '4px' }}>
                          状态流转：
                          <span
                            style={{
                              color: StatusColors[record.from_status],
                              margin: '0 4px',
                            }}
                          >
                            {record.from_status}
                          </span>
                          →
                          <span
                            style={{
                              color: StatusColors[record.to_status],
                              margin: '0 4px',
                            }}
                          >
                            {record.to_status}
                          </span>
                        </div>
                      )}
                      {record.exception_tag && (
                        <div style={{ marginBottom: '4px' }}>
                          <span
                            class="tag"
                            style={{
                              backgroundColor: `${ExceptionTagColors[record.exception_tag]}20`,
                              color: ExceptionTagColors[record.exception_tag],
                              border: `1px solid ${ExceptionTagColors[record.exception_tag]}`,
                            }}
                          >
                            {record.exception_tag}
                          </span>
                        </div>
                      )}
                      {record.processing_result && (
                        <div class="text-sm" style={{ marginBottom: '4px' }}>
                          <strong>处理结果：</strong>{record.processing_result}
                        </div>
                      )}
                      {record.return_reason && (
                        <div class="text-sm text-danger">
                          <strong>退回原因：</strong>{record.return_reason}
                        </div>
                      )}
                      {record.result && !record.processing_result && !record.return_reason && (
                        <div class={record.action.includes('拦截') || record.action.includes('失败') ? 'text-sm text-danger' : 'text-sm text-gray'}>
                          {record.result}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab.value === 'attachments' && (
          <div>
            {order.value.status !== '已关闭' && (
              <div class="card" style={{ marginBottom: '20px' }}>
                <h3 class="card-title">上传附件</h3>
                <div class="grid grid-cols-2 gap-4">
                  <div class="form-group">
                    <label class="form-label">节点</label>
                    <select
                      class="form-select"
                      value={attachmentNode.value}
                      onChange$={(e) =>
                        (attachmentNode.value = (e.target as HTMLSelectElement).value as ProcessingNode)
                      }
                    >
                      <option value="出库复核">出库复核</option>
                      <option value="装车交接">装车交接</option>
                      <option value="签收回写">签收回写</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label">是否必填</label>
                    <select
                      class="form-select"
                      value={isRequiredAttachment.value ? 'true' : 'false'}
                      onChange$={(e) =>
                        (isRequiredAttachment.value = (e.target as HTMLSelectElement).value === 'true')
                      }
                    >
                      <option value="true">是（必填证据）</option>
                      <option value="false">否（一般附件）</option>
                    </select>
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-label">选择文件</label>
                  <input
                    type="file"
                    class="form-input"
                    onChange$={(e) => {
                      const files = (e.target as HTMLInputElement).files;
                      if (files && files.length > 0) {
                        selectedFile.value = files[0];
                      }
                    }}
                  />
                  {selectedFile.value && (
                    <div class="text-sm text-gray mt-2">
                      已选择：{selectedFile.value.name}（{Math.round(selectedFile.value.size / 1024)} KB）
                    </div>
                  )}
                </div>
                <button
                  class="btn btn-primary"
                  disabled={!selectedFile.value || uploadLoading.value}
                  onClick$={handleFileUpload}
                >
                  {uploadLoading.value ? '上传中...' : '上传附件'}
                </button>
              </div>
            )}

            <div class="detail-section">
              <h3>附件列表</h3>
              {order.value.attachments.length === 0 ? (
                <div class="text-gray">暂无附件</div>
              ) : (
                <table class="table">
                  <thead>
                    <tr>
                      <th>文件名</th>
                      <th>节点</th>
                      <th>类型</th>
                      <th>大小</th>
                      <th>上传人</th>
                      <th>上传时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.value.attachments.map((att: Attachment) => (
                      <tr key={att.id}>
                        <td>
                          <div class="flex items-center gap-2">
                            📄 {att.file_name}
                            {att.is_required && (
                              <span class="tag tag-danger">必填</span>
                            )}
                          </div>
                        </td>
                        <td>{att.node}</td>
                        <td>{att.file_type || '未知'}</td>
                        <td>{att.file_size ? `${Math.round(att.file_size / 1024)} KB` : '-'}</td>
                        <td>{att.uploaded_by}</td>
                        <td>{new Date(att.uploaded_at).toLocaleString('zh-CN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab.value === 'audit' && (
          <div>
            <div class="card" style={{ marginBottom: '20px' }}>
              <h3 class="card-title">添加审计备注</h3>
              <div class="form-group">
                <textarea
                  class="form-textarea"
                  value={auditRemark.value}
                  onInput$={(e) => (auditRemark.value = (e.target as HTMLTextAreaElement).value)}
                  placeholder="请输入审计备注内容..."
                />
              </div>
              <button
                class="btn btn-primary"
                disabled={!auditRemark.value.trim() || auditLoading.value}
                onClick$={handleAddAuditRemark}
              >
                {auditLoading.value ? '添加中...' : '添加备注'}
              </button>
            </div>

            <div class="detail-section">
              <h3>审计备注列表</h3>
              {order.value.audit_remarks.length === 0 ? (
                <div class="text-gray">暂无审计备注</div>
              ) : (
                <div class="timeline">
                  {order.value.audit_remarks.map((remark) => (
                    <div key={remark.id} class="timeline-item">
                      <div class="timeline-time">
                        {remark.created_by}
                        {remark.created_by_role && (
                          <span style={{ marginLeft: '4px', color: '#8c8c8c' }}>
                            （{RoleLabels[remark.created_by_role]}）
                          </span>
                        )}
                        {' · '}
                        {new Date(remark.created_at).toLocaleString('zh-CN')}
                      </div>
                      <div class="timeline-content">{remark.remark}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showActionModal.value && (
        <div class="modal-overlay" onClick$={() => !actionLoading.value && (showActionModal.value = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">
                {actionType.value === 'process' && getActionButtonText()}
                {actionType.value === 'return' && '退回补正'}
                {actionType.value === 'close' && '关闭单据'}
              </div>
              <button
                class="btn btn-default btn-sm"
                onClick$={() => (showActionModal.value = false)}
                disabled={actionLoading.value}
              >
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="mb-4">
                <strong>单据：</strong>{order.value.order_no}
                <br />
                <strong>当前状态：</strong>
                <span
                  style={{
                    color: StatusColors[order.value.status],
                    marginLeft: '4px',
                  }}
                >
                  {order.value.status}
                </span>
                <br />
                <strong>当前节点：</strong>{order.value.current_node}
              </div>

              {actionType.value === 'return' && (
                <div class="form-group">
                  <label class="form-label">退回原因 <span class="text-danger">*</span></label>
                  <textarea
                    class="form-textarea"
                    value={returnReason.value}
                    onInput$={(e) => (returnReason.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入退回原因"
                  />
                </div>
              )}

              {actionType.value === 'process' && (
                <div class="form-group">
                  <label class="form-label">处理结果</label>
                  <textarea
                    class="form-textarea"
                    value={processingResult.value}
                    onInput$={(e) => (processingResult.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入处理结果（可选）"
                  />
                </div>
              )}

              {actionType.value === 'close' && (
                <div class="form-group">
                  <label class="form-label">处理结果</label>
                  <textarea
                    class="form-textarea"
                    value={processingResult.value}
                    onInput$={(e) => (processingResult.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入复核意见"
                  />
                </div>
              )}

              {actionType.value === 'process' && order.value.status === '待派发' && (
                <div class="form-group">
                  <label class="form-label">下一处理人</label>
                  <select
                    class="form-select"
                    value={nextHandler.value}
                    onChange$={(e) => (nextHandler.value = (e.target as HTMLSelectElement).value)}
                  >
                    <option value="">请选择</option>
                    <option value="李主管">李主管（温控主管）</option>
                    <option value="王经理">王经理（仓储经理）</option>
                  </select>
                </div>
              )}

              {(actionType.value === 'process' && order.value.status === '待派发') || actionType.value === 'close' ? (
                <div class="form-group">
                  <label class="form-label">
                    补正说明 / 异常解决结论
                    {((actionType.value === 'process' && order.value.status === '待派发') || actionType.value === 'close') && order.value.exception_tag && (
                      <span class="text-danger"> *</span>
                    )}
                  </label>
                  <textarea
                    class="form-textarea"
                    value={correctionNote.value}
                    onInput$={(e) => (correctionNote.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder={
                      actionType.value === 'close'
                        ? '请输入复核意见或异常解决说明'
                        : '请填写补正说明和异常解决结论'
                    }
                  />
                  {((actionType.value === 'process' && order.value.status === '待派发') || actionType.value === 'close') && order.value.exception_tag && (
                    <div class="text-sm text-danger" style={{ marginTop: '4px' }}>
                      当前单据存在异常标签（{order.value.exception_tag}），请填写补正说明
                    </div>
                  )}
                </div>
              ) : null}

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
                onClick$={() => (showActionModal.value = false)}
                disabled={actionLoading.value}
              >
                取消
              </button>
              <button
                class="btn btn-primary"
                onClick$={executeAction}
                disabled={
                  actionLoading.value ||
                  (actionType.value === 'return' && !returnReason.value.trim()) ||
                  ((actionType.value === 'process' && order.value.status === '待派发') || actionType.value === 'close') && order.value.exception_tag && !correctionNote.value.trim()
                }
              >
                {actionLoading.value ? '处理中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
