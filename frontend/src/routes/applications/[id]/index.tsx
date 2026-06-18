import { component$, $, useSignal, useTask$ } from '@builder.io/qwik';
import { routeLoader$, routeAction$, useNavigate, Form } from '@builder.io/qwik-city';
import { api } from '~/api';
import {
  RentReturnApplication,
  User,
  OperationLog,
  STATUS_LABELS,
  PRIORITY_LABELS,
  EXCEPTION_LABELS,
  STATUS_COLORS,
  PRIORITY_COLORS,
  EXCEPTION_COLORS,
  ROLE_LABELS,
  isOverdueByDeadline,
} from '~/types';
import AppHeader, { getAuthToken, getAuthUser, useAuthUser } from '~/components/app-header';

export const useDetailLoader = routeLoader$(async ({ params, cookie }) => {
  const token = getAuthToken(cookie);
  const user = getAuthUser(cookie);
  if (!token) return { app: null, logs: [], users: [], maintenanceUsers: [], user };
  const id = Number(params.id);
  const [app, logs, users] = await Promise.all([
    api.getApplication(token, id),
    api.getLogs(token, id),
    api.getUsers(token),
  ]);
  return {
    app: app as RentReturnApplication,
    logs: logs as OperationLog[],
    users: users as User[],
    maintenanceUsers: users.filter((u: User) => u.role === 'maintenance_staff'),
    user,
  };
});

function makeAction(name: string) {
  return routeAction$(async (data: any, { cookie, params }) => {
    const token = getAuthToken(cookie);
    const id = Number(params.id);
    if (!token) return { success: false, error: '未登录' };
    try {
      let result: any;
      if (name === 'update') {
        const body: any = {};
        for (const k of Object.keys(data)) {
          if (data[k] !== '' && data[k] !== undefined && data[k] !== null) {
            body[k] = k === 'deductionAmount' || k === 'actualRefundAmount' || k === 'depositAmount'
              ? Number(data[k])
              : data[k];
          }
        }
        result = await api.updateApplication(token, id, body);
      } else if (name === 'dispatch') {
        result = await api.dispatch(token, id, Number(data.handlerId));
      } else if (name === 'return') {
        result = await api.returnForCorrection(token, id, data.reason);
      } else if (name === 'overdue') {
        result = await api.markOverdue(token, id, data.reason || '');
      } else if (name === 'submitCorrection') {
        const body: any = {};
        if (data.correctionNotes !== undefined) body.correctionNotes = data.correctionNotes;
        if (data.exceptionType) body.exceptionType = data.exceptionType;
        result = await api.submitCorrection(token, id, body);
      } else if (name === 'verifyComplete') {
        const body: any = {};
        for (const k of Object.keys(data)) {
          if (data[k] !== '' && data[k] !== undefined && data[k] !== null) {
            body[k] = k === 'deductionAmount' ? Number(data[k]) : data[k];
          }
        }
        result = await api.verifyComplete(token, id, body);
      } else if (name === 'close') {
        result = await api.close(token, id);
      }
      return { success: true, result };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  });
}

export const useUpdateAction = makeAction('update');
export const useDispatchAction = makeAction('dispatch');
export const useReturnAction = makeAction('return');
export const useOverdueAction = makeAction('overdue');
export const useSubmitCorrectionAction = makeAction('submitCorrection');
export const useVerifyCompleteAction = makeAction('verifyComplete');
export const useCloseAction = makeAction('close');

export default component$(() => {
  const loader = useDetailLoader();
  const user = useAuthUser();
  const nav = useNavigate();

  const updateAction = useUpdateAction();
  const dispatchAction = useDispatchAction();
  const returnAction = useReturnAction();
  const overdueAction = useOverdueAction();
  const submitCorrectionAction = useSubmitCorrectionAction();
  const verifyCompleteAction = useVerifyCompleteAction();
  const closeAction = useCloseAction();

  const alertMsg = useSignal('');
  const alertType = useSignal<'success' | 'error' | 'warning' | 'info'>('info');

  const showReturnModal = useSignal(false);
  const returnReason = useSignal('');

  const showDispatchModal = useSignal(false);
  const dispatchHandler = useSignal('');

  const showCorrectionModal = useSignal(false);
  const correctionNotes = useSignal('');
  const correctionException = useSignal('normal');

  useTask$(({ track }) => {
    const actions = [updateAction, dispatchAction, returnAction, overdueAction,
      submitCorrectionAction, verifyCompleteAction, closeAction];
    actions.forEach(act => {
      track(() => act.value);
      if (act.value) {
        if (act.value.success) {
          alertMsg.value = '操作成功，正在刷新...';
          alertType.value = 'success';
          showReturnModal.value = false;
          showDispatchModal.value = false;
          showCorrectionModal.value = false;
          setTimeout(() => location.reload(), 700);
        } else if (act.value.error) {
          alertMsg.value = act.value.error;
          alertType.value = 'error';
        }
      }
    });
  });

  const app = loader.value.app as RentReturnApplication | null;
  const maintenanceUsers = loader.value.maintenanceUsers as User[];
  const logs = loader.value.logs as OperationLog[];

  if (!app) {
    return (
      <div>
        <AppHeader />
        <div class="page-container">
          <div class="alert alert-error">申请不存在或未登录</div>
        </div>
      </div>
    );
  }

  const isClosed = app.status === 'closed';
  const isRentalStaff = user.value?.role === 'rental_staff';
  const isMaintenanceStaff = user.value?.role === 'maintenance_staff';
  const isStoreManager = user.value?.role === 'store_manager';
  const isMyHandler = isMaintenanceStaff && app.handlerId === user.value?.id;

  const today = new Date().toISOString().split('T')[0];
  const isOverdue = isOverdueByDeadline(app, today);

  const canDispatch = (isRentalStaff || isStoreManager) && app.status === 'pending_dispatch' && !isClosed;
  const canVerify = isMaintenanceStaff && isMyHandler && app.status === 'processing' && !isClosed;
  const canReturn = (isStoreManager || (isMaintenanceStaff && isMyHandler)) && !isClosed;
  const canSubmitCorrection = isRentalStaff && !isClosed
    && (app.exceptionType === 'returned_for_correction' || app.exceptionType === 'missing_evidence');
  const canClose = isStoreManager && !isClosed
    && !isOverdue
    && app.exceptionType !== 'returned_for_correction'
    && app.exceptionType !== 'missing_evidence'
    && app.exceptionType !== 'status_conflict'
    && !!app.actualReturnDate;

  let deductionList: any[] = [];
  try { if (app.deductionItems) deductionList = JSON.parse(app.deductionItems); } catch {}
  let evidenceList: string[] = [];
  try { if (app.evidenceFiles) evidenceList = JSON.parse(app.evidenceFiles); } catch {}

  const getFlowSteps = () => {
    const steps = [
      { label: '创建申请', done: true, role: '租务专员' },
      { label: '派发任务', done: app.status !== 'pending_dispatch', role: '租务专员' },
      { label: '查房核验', done: !!app.actualReturnDate && app.status === 'processing' && app.exceptionType !== 'missing_evidence', role: '维修协调员' },
      { label: '复核关闭', done: app.status === 'closed', role: '门店经理' },
    ];
    if (app.exceptionType === 'returned_for_correction') {
      steps.push({ label: '退回补正', done: true, role: '核验/复核' });
      steps.push({ label: '提交补正', done: false, role: '租务专员' });
    }
    return steps;
  };
  const flowSteps = getFlowSteps();

  return (
    <div>
      <AppHeader />
      <div class="page-container">
        <div class="page-header">
          <div>
            <h1 style={{ display: 'inline', marginRight: '12px' }}>退租申请详情</h1>
            <span class="tag" style={{ color: STATUS_COLORS[app.status], borderColor: STATUS_COLORS[app.status], background: STATUS_COLORS[app.status] + '15' }}>
              {STATUS_LABELS[app.status]}
            </span>
            <span class="tag" style={{ marginLeft: '8px', color: PRIORITY_COLORS[app.priority], borderColor: PRIORITY_COLORS[app.priority], background: PRIORITY_COLORS[app.priority] + '15' }}>
              {PRIORITY_LABELS[app.priority]} 优先级
            </span>
            {isOverdue && (
              <span class="tag" style={{ marginLeft: '8px', color: '#fff', background: '#f5222d', borderColor: '#f5222d' }}>
                ⚠ 已逾期
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button class="btn" onClick$={() => nav('/applications')}>返回列表</button>
          </div>
        </div>

        {alertMsg.value && (
          <div class={`alert alert-${alertType.value}`}>{alertMsg.value}</div>
        )}

        <div class="card">
          <div class="card-header">办理流程</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0', flexWrap: 'wrap' }}>
            {flowSteps.map((step, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 24px',
                }}>
                  <div style={{
                    width: '32px', height: '32px', borderRadius: '50%',
                    background: step.done ? '#52c41a' : '#d9d9d9',
                    color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 600, fontSize: '14px',
                  }}>
                    {step.done ? '✓' : idx + 1}
                  </div>
                  <div style={{ marginTop: '6px', fontSize: '13px', fontWeight: 600, color: step.done ? '#52c41a' : '#595959' }}>
                    {step.label}
                  </div>
                  <div style={{ fontSize: '11px', color: '#8c8c8c' }}>{step.role}</div>
                </div>
                {idx < flowSteps.length - 1 && (
                  <div style={{
                    width: '60px', height: '2px',
                    background: step.done ? '#52c41a' : '#f0f0f0',
                  }} />
                )}
              </div>
            ))}
          </div>
        </div>

        {app.exceptionType !== 'normal' && (
          <div class="exception-area" style={{ marginBottom: '20px' }}>
            <div class="area-title">
              异常状态：
              <span style={{ marginLeft: '8px', color: EXCEPTION_COLORS[app.exceptionType], fontWeight: 600 }}>
                {EXCEPTION_LABELS[app.exceptionType]}
              </span>
            </div>
            {app.exceptionReason && (
              <div style={{ fontSize: '13px', color: '#595959' }}>异常原因：{app.exceptionReason}</div>
            )}
            {app.correctionNotes && (
              <div style={{ fontSize: '13px', color: '#595959', marginTop: '4px' }}>补正说明：{app.correctionNotes}</div>
            )}
          </div>
        )}

        <div class="card">
          <div class="card-header">基本信息</div>
          <div class="detail-grid">
            <div class="detail-item"><span class="label">申请单号</span><span class="value" style={{ fontWeight: 600 }}>{app.applicationNo}</span></div>
            <div class="detail-item"><span class="label">房间号</span><span class="value">{app.roomNo}</span></div>
            <div class="detail-item"><span class="label">租客姓名</span><span class="value">{app.tenantName}</span></div>
            <div class="detail-item"><span class="label">租客电话</span><span class="value">{app.tenantPhone}</span></div>
            <div class="detail-item"><span class="label">预约退租日</span><span class="value">{app.scheduledReturnDate}</span></div>
            <div class="detail-item">
              <span class="label">处理截止日</span>
              <span class="value" style={{ color: isOverdue ? '#f5222d' : undefined, fontWeight: isOverdue ? 600 : undefined }}>
                {app.deadline} {isOverdue && '(已逾期)'}
              </span>
            </div>
            <div class="detail-item"><span class="label">创建人</span><span class="value">{app.creator?.realName || '—'}</span></div>
            <div class="detail-item"><span class="label">责任维修员</span><span class="value">{app.handler?.realName || '未派发'}</span></div>
            <div class="detail-item"><span class="label">复核人</span><span class="value">{app.reviewer?.realName || '—'}</span></div>
            <div class="detail-item"><span class="label">押金金额</span><span class="value">¥{Number(app.depositAmount).toFixed(2)}</span></div>
            <div class="detail-item"><span class="label">扣款金额</span><span class="value" style={{ color: app.deductionAmount > 0 ? '#f5222d' : undefined }}>¥{Number(app.deductionAmount).toFixed(2)}</span></div>
            <div class="detail-item"><span class="label">实退金额</span><span class="value" style={{ fontWeight: 600, color: '#52c41a' }}>¥{Number(app.actualRefundAmount || (app.depositAmount - app.deductionAmount)).toFixed(2)}</span></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <span>① 退租预约登记 · {isRentalStaff ? '租务专员可编辑' : '租务专员编辑区'}</span>
            {canDispatch && (
              <button class="btn btn-primary btn-sm" onClick$={() => {
                showDispatchModal.value = true;
                if (maintenanceUsers[0]) dispatchHandler.value = String(maintenanceUsers[0].id);
              }}>
                派发给维修协调员 →
              </button>
            )}
            {canSubmitCorrection && (
              <button class="btn btn-warning btn-sm" onClick$={() => {
                showCorrectionModal.value = true;
                correctionNotes.value = app.correctionNotes || '';
                correctionException.value = 'normal';
              }}>
                提交补正 →
              </button>
            )}
          </div>

          {isRentalStaff && !isClosed ? (
            <Form action={updateAction}>
              <div class="form-grid-3">
                <div class="form-row">
                  <label>租客姓名</label>
                  <input type="text" name="tenantName" defaultValue={app.tenantName} />
                </div>
                <div class="form-row">
                  <label>租客电话</label>
                  <input type="text" name="tenantPhone" defaultValue={app.tenantPhone} />
                </div>
                <div class="form-row">
                  <label>房间号</label>
                  <input type="text" name="roomNo" defaultValue={app.roomNo} />
                </div>
                <div class="form-row">
                  <label>预约退租日</label>
                  <input type="date" name="scheduledReturnDate" defaultValue={app.scheduledReturnDate} />
                </div>
                <div class="form-row">
                  <label>处理截止日</label>
                  <input type="date" name="deadline" defaultValue={app.deadline} />
                </div>
                <div class="form-row">
                  <label>优先级</label>
                  <select name="priority" defaultValue={app.priority}>
                    <option value="low">低</option>
                    <option value="medium">中</option>
                    <option value="high">高</option>
                    <option value="urgent">紧急</option>
                  </select>
                </div>
                <div class="form-row">
                  <label>押金金额（元）</label>
                  <input type="number" name="depositAmount" defaultValue={app.depositAmount} min="0" step="0.01" />
                </div>
              </div>
              <div class="form-row">
                <label>证据文件（JSON 数组，如 ["photo1.jpg","photo2.jpg"]）</label>
                <input type="text" name="evidenceFiles" defaultValue={app.evidenceFiles || ''} />
              </div>
              <div class="form-row">
                <label>补正说明（仅在退回补正时填写）</label>
                <textarea name="correctionNotes" defaultValue={app.correctionNotes || ''}></textarea>
              </div>
              <div class="actions-bar">
                <button type="submit" class="btn btn-primary">保存修改</button>
              </div>
            </Form>
          ) : (
            <div class="editable-area">
              <div class="detail-grid">
                <div class="detail-item"><span class="label">租客姓名</span><span class="value">{app.tenantName}</span></div>
                <div class="detail-item"><span class="label">租客电话</span><span class="value">{app.tenantPhone}</span></div>
                <div class="detail-item"><span class="label">房间号</span><span class="value">{app.roomNo}</span></div>
                <div class="detail-item"><span class="label">预约退租日</span><span class="value">{app.scheduledReturnDate}</span></div>
                <div class="detail-item"><span class="label">截止日</span><span class="value">{app.deadline}</span></div>
                <div class="detail-item"><span class="label">优先级</span><span class="value">{PRIORITY_LABELS[app.priority]}</span></div>
                <div class="detail-item"><span class="label">押金</span><span class="value">¥{Number(app.depositAmount).toFixed(2)}</span></div>
                <div class="detail-item detail-full">
                  <span class="label">证据文件</span>
                  <span class="value">{evidenceList.length > 0 ? evidenceList.join('、') : (app.evidenceFiles || '暂无')}</span>
                </div>
                <div class="detail-item detail-full">
                  <span class="label">补正说明</span>
                  <span class="value">{app.correctionNotes || '—'}</span>
                </div>
              </div>
              <div style={{ fontSize: '12px', color: '#8c8c8c', marginTop: '12px' }}>
                {isRentalStaff && isClosed ? '已关闭，不可修改' :
                  !isRentalStaff ? `当前角色：${user.value ? ROLE_LABELS[user.value.role] : ''}` : ''}
              </div>
            </div>
          )}
        </div>

        <div class="card">
          <div class="card-header">
            <span>② 查房扣款核验 · {isMaintenanceStaff ? '维修协调员核验区' : '维修协调员核验区'}</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              {canVerify && (
                <button class="btn btn-success btn-sm" onClick$={() => {
                  const el = document.getElementById('verify-form') as HTMLElement;
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}>
                  ↓ 提交核验结果
                </button>
              )}
              {canReturn && !isClosed && (
                <button class="btn btn-warning btn-sm" onClick$={() => { showReturnModal.value = true; returnReason.value = ''; }}>
                  退回补正
                </button>
              )}
            </div>
          </div>

          {canVerify ? (
            <div id="verify-form">
              <Form action={verifyCompleteAction}>
                <div class="form-grid-3">
                  <div class="form-row">
                    <label>实际退租日 *</label>
                    <input type="date" name="actualReturnDate" defaultValue={app.actualReturnDate || ''} />
                  </div>
                  <div class="form-row">
                    <label>扣款金额（元）</label>
                    <input type="number" name="deductionAmount" defaultValue={app.deductionAmount} min="0" step="0.01" />
                  </div>
                  <div class="form-row">
                    <label>异常类型</label>
                    <select name="exceptionType" defaultValue={app.exceptionType}>
                      <option value="normal">顺利</option>
                      <option value="missing_evidence">缺证据</option>
                      <option value="status_conflict">状态冲突</option>
                    </select>
                  </div>
                </div>
                <div class="form-row">
                  <label>扣款明细（JSON，如 [{"item":"门锁维修","amount":300}]）</label>
                  <textarea name="deductionItems" defaultValue={app.deductionItems || ''}></textarea>
                </div>
                <div class="form-row">
                  <label>查房备注</label>
                  <textarea name="roomInspectionNotes" defaultValue={app.roomInspectionNotes || ''}></textarea>
                </div>
                <div class="form-row">
                  <label>证据文件</label>
                  <input type="text" name="evidenceFiles" defaultValue={app.evidenceFiles || ''} />
                </div>
                <div class="form-row">
                  <label>异常原因（如选择非顺利异常）</label>
                  <textarea name="exceptionReason" defaultValue={app.exceptionReason || ''}></textarea>
                </div>
                <div class="alert alert-info">
                  提交核验后，数据将提交给门店经理复核。如有问题，可使用「退回补正」功能退回租务专员。
                </div>
                <div class="actions-bar">
                  <button type="submit" class="btn btn-success">提交核验结果 →</button>
                </div>
              </Form>
            </div>
          ) : (
            <div class="verification-area">
              <div class="detail-grid">
                <div class="detail-item"><span class="label">实际退租日</span><span class="value">{app.actualReturnDate || '—'}</span></div>
                <div class="detail-item"><span class="label">扣款金额</span><span class="value" style={{ color: app.deductionAmount > 0 ? '#f5222d' : undefined }}>¥{Number(app.deductionAmount).toFixed(2)}</span></div>
                <div class="detail-item">
                  <span class="label">异常类型</span>
                  <span class="value">
                    <span class="tag" style={{ color: EXCEPTION_COLORS[app.exceptionType], borderColor: EXCEPTION_COLORS[app.exceptionType], background: EXCEPTION_COLORS[app.exceptionType] + '15' }}>
                      {EXCEPTION_LABELS[app.exceptionType]}
                    </span>
                  </span>
                </div>
                <div class="detail-item detail-full">
                  <span class="label">扣款明细</span>
                  <span class="value">
                    {deductionList.length > 0 ? (
                      <ul style={{ listStyle: 'none', padding: 0 }}>
                        {deductionList.map((d, i) => (
                          <li key={i}>{d.item}：¥{Number(d.amount).toFixed(2)}</li>
                        ))}
                      </ul>
                    ) : (app.deductionItems || '无扣款')}
                  </span>
                </div>
                <div class="detail-item detail-full">
                  <span class="label">查房备注</span>
                  <span class="value">{app.roomInspectionNotes || '—'}</span>
                </div>
                <div class="detail-item detail-full">
                  <span class="label">证据文件</span>
                  <span class="value">{evidenceList.length > 0 ? evidenceList.join('、') : (app.evidenceFiles || '暂无')}</span>
                </div>
                <div class="detail-item detail-full">
                  <span class="label">异常原因</span>
                  <span class="value">{app.exceptionReason || '—'}</span>
                </div>
              </div>
              <div style={{ fontSize: '12px', color: '#8c8c8c', marginTop: '12px' }}>
                {isMaintenanceStaff && !isMyHandler && !isClosed ? '该申请已派发其他维修协调员处理' :
                  isMaintenanceStaff && isClosed ? '已关闭，不可修改' :
                  !isMaintenanceStaff ? `当前角色：${user.value ? ROLE_LABELS[user.value.role] : ''}` : ''}
              </div>
            </div>
          )}
        </div>

        <div class="card">
          <div class="card-header">
            <span>③ 押金退还复核 · {isStoreManager ? '门店经理复核区' : '门店经理复核区'}</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              {canReturn && isStoreManager && !isClosed && (
                <button class="btn btn-warning btn-sm" onClick$={() => { showReturnModal.value = true; returnReason.value = ''; }}>
                  退回补正
                </button>
              )}
              {canClose && (
                <Form action={closeAction} style={{ display: 'inline' }}>
                  <button type="submit" class="btn btn-success btn-sm">✓ 复核关闭</button>
                </Form>
              )}
            </div>
          </div>

          {isStoreManager && !isClosed ? (
            <Form action={updateAction}>
              <div class="form-grid-3">
                <div class="form-row">
                  <label>实退押金金额（元）</label>
                  <input type="number" name="actualRefundAmount" defaultValue={app.actualRefundAmount} min="0" step="0.01" />
                  <div style={{ fontSize: '12px', color: '#8c8c8c', marginTop: '4px' }}>
                    押金 ¥{Number(app.depositAmount).toFixed(2)} - 扣款 ¥{Number(app.deductionAmount).toFixed(2)}
                    = 应退 ¥{Number(app.depositAmount - app.deductionAmount).toFixed(2)}
                  </div>
                </div>
                <div class="form-row">
                  <label>异常类型</label>
                  <select name="exceptionType" defaultValue={app.exceptionType}>
                    <option value="normal">顺利</option>
                    <option value="missing_evidence">缺证据</option>
                    <option value="overdue">逾期</option>
                    <option value="returned_for_correction">退回补正</option>
                    <option value="status_conflict">状态冲突</option>
                  </select>
                </div>
              </div>
              <div class="form-row">
                <label>异常原因</label>
                <textarea name="exceptionReason" defaultValue={app.exceptionReason || ''}></textarea>
              </div>

              {!canClose && (
                <div class="alert alert-warning">
                  <div style={{ fontWeight: 600, marginBottom: '6px' }}>无法直接关闭，原因：</div>
                  <ul style={{ margin: 0, paddingLeft: '20px' }}>
                    {isOverdue && <li>已逾期（截止日 {app.deadline}，今日 {today}），逾期单据不能直接关闭，需先处理异常并更新截止日期</li>}
                    {app.exceptionType === 'overdue' && !isOverdue && <li>异常类型标记为逾期，请先更新异常类型为「顺利」后再关闭</li>}
                    {app.exceptionType === 'returned_for_correction' && <li>单据处于退回补正状态，请租务专员补正后再关闭</li>}
                    {app.exceptionType === 'missing_evidence' && <li>缺少证据，请补充证据并将异常类型改为「顺利」后再关闭</li>}
                    {app.exceptionType === 'status_conflict' && <li>存在状态冲突，请解决冲突并将异常类型改为「顺利」后再关闭</li>}
                    {!app.actualReturnDate && <li>请先由维修协调员填写实际退租日期</li>}
                    {app.deductionAmount > 0 && !app.deductionItems && <li>有扣款金额时请填写扣款明细</li>}
                  </ul>
                </div>
              )}

              {canClose && (
                <div class="alert alert-success">
                  ✓ 核验通过，可执行复核关闭。关闭后申请将不可修改。
                </div>
              )}

              <div class="actions-bar">
                <button type="submit" class="btn btn-primary">保存复核信息</button>
              </div>
            </Form>
          ) : (
            <div class="verification-area" style={{ background: '#f6ffed', borderColor: '#b7eb8f' }}>
              <div class="detail-grid">
                <div class="detail-item"><span class="label">押金金额</span><span class="value">¥{Number(app.depositAmount).toFixed(2)}</span></div>
                <div class="detail-item"><span class="label">扣款金额</span><span class="value" style={{ color: '#f5222d' }}>¥{Number(app.deductionAmount).toFixed(2)}</span></div>
                <div class="detail-item">
                  <span class="label">实退金额</span>
                  <span class="value" style={{ fontWeight: 600, color: '#52c41a' }}>
                    ¥{Number(app.actualRefundAmount || (app.depositAmount - app.deductionAmount)).toFixed(2)}
                  </span>
                </div>
                <div class="detail-item detail-full">
                  <span class="label">复核人</span>
                  <span class="value">{app.reviewer?.realName || (isClosed ? '—' : '待门店经理复核')}</span>
                </div>
              </div>
              {isClosed && (
                <div class="alert alert-success" style={{ marginTop: '16px', marginBottom: 0 }}>
                  该申请已由 {app.reviewer?.realName || '门店经理'} 于 {app.updatedAt ? new Date(app.updatedAt).toLocaleString('zh-CN') : ''} 复核关闭
                </div>
              )}
            </div>
          )}
        </div>

        {isOverdue && !isClosed && (
          <div class="card">
            <div class="card-header">逾期处理</div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <div style={{ flex: 1 }}>
                该申请已超过 <b style={{ color: '#f5222d' }}>{app.deadline}</b> 截止日期，属于逾期单据。
                逾期单据不能批量关闭，必须先处理异常。
              </div>
              <Form action={overdueAction}>
                <button type="submit" class="btn btn-danger">标记逾期（留痕）</button>
              </Form>
            </div>
          </div>
        )}

        {showDispatchModal.value && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
            <div class="card" style={{ width: '440px', margin: 0 }}>
              <div class="card-header">派发任务 · 选择维修协调员</div>
              <Form action={dispatchAction}>
                <div class="form-row">
                  <label>维修协调员 *</label>
                  <select name="handlerId" bind:value={dispatchHandler}>
                    {maintenanceUsers.map(u => (
                      <option key={u.id} value={u.id}>{u.realName}</option>
                    ))}
                  </select>
                </div>
                <div class="alert alert-info">
                  派发后状态将从「待派发」变更为「处理中」，并通知对应维修协调员处理。
                </div>
                <div class="actions-bar">
                  <button type="button" class="btn" onClick$={() => showDispatchModal.value = false}>取消</button>
                  <button type="submit" class="btn btn-primary">确认派发</button>
                </div>
              </Form>
            </div>
          </div>
        )}

        {showReturnModal.value && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
            <div class="card" style={{ width: '480px', margin: 0 }}>
              <div class="card-header">退回补正（自动留痕）</div>
              <Form action={returnAction}>
                <div class="form-row">
                  <label>退回原因 *</label>
                  <textarea name="reason" bind:value={returnReason} placeholder="请详细说明需要补正的内容和原因..."></textarea>
                </div>
                <div class="alert alert-warning">
                  退回动作将记录到操作日志，可追溯。退回后租务专员可在「退租预约登记」区提交补正。
                </div>
                <div class="actions-bar">
                  <button type="button" class="btn" onClick$={() => showReturnModal.value = false}>取消</button>
                  <button type="submit" class="btn btn-warning">确认退回</button>
                </div>
              </Form>
            </div>
          </div>
        )}

        {showCorrectionModal.value && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
            <div class="card" style={{ width: '480px', margin: 0 }}>
              <div class="card-header">提交补正（自动留痕）</div>
              <Form action={submitCorrectionAction}>
                <div class="form-row">
                  <label>补正说明 *</label>
                  <textarea name="correctionNotes" bind:value={correctionNotes} placeholder="请描述补正的具体内容..."></textarea>
                </div>
                <div class="form-row">
                  <label>补正后异常状态</label>
                  <select name="exceptionType" bind:value={correctionException}>
                    <option value="normal">顺利（已补正完成）</option>
                    <option value="missing_evidence">仍缺证据</option>
                  </select>
                </div>
                <div class="alert alert-info">
                  提交补正后将记录操作日志。若选择「顺利」，维修协调员/门店经理可继续处理。
                </div>
                <div class="actions-bar">
                  <button type="button" class="btn" onClick$={() => showCorrectionModal.value = false}>取消</button>
                  <button type="submit" class="btn btn-primary">提交补正</button>
                </div>
              </Form>
            </div>
          </div>
        )}

        <div class="card">
          <div class="card-header">操作记录（共 {logs.length} 条，全部来自同一份状态）</div>
          {logs.length === 0 ? (
            <div style={{ padding: '20px', color: '#8c8c8c', textAlign: 'center' }}>暂无操作记录</div>
          ) : (
            logs.map(log => {
              const isCloseFail = log.action.includes('关闭失败');
              const isBatch = !!log.batchNo;
              return (
                <div
                  class="log-item"
                  key={log.id}
                  style={{
                    background: isCloseFail ? '#fff1f0' : undefined,
                    borderLeft: isCloseFail ? '3px solid #f5222d' : undefined,
                  }}
                >
                  <div class="log-time">{new Date(log.createdAt).toLocaleString('zh-CN')}</div>
                  <div class="log-action">
                    {log.action}
                    {isBatch && (
                      <span
                        style={{
                          marginLeft: '8px',
                          fontSize: '11px',
                          fontFamily: 'monospace',
                          color: '#1890ff',
                          cursor: 'pointer',
                          padding: '2px 6px',
                          background: '#e6f7ff',
                          borderRadius: '3px',
                        }}
                        onClick$={() => window.location.href = `/batch/${log.batchOperation?.id || ''}`}
                      >
                        批次 {log.batchNo} →
                      </span>
                    )}
                    {isCloseFail && (
                      <span
                        style={{
                          marginLeft: '6px',
                          fontSize: '11px',
                          color: '#f5222d',
                          fontWeight: 600,
                        }}
                      >
                        ⚠ 失败
                      </span>
                    )}
                  </div>
                  <div class="log-desc">{log.description || '—'}</div>
                  <div class="log-user">{log.operator?.realName || '—'}</div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
});
