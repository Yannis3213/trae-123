import { component$, useStore, useTask$, $, useSignal } from '@builder.io/qwik';
import { useNavigate, useLocation } from '@builder.io/qwik-city';
import {
  bookingApi,
  type BookingDetail,
  type LoadingConfirmation,
  type BookingRegistration,
  getStatusTagClass,
  formatDate,
  formatDateTime,
  parseActionError,
} from '~/api';
import CorrectionModal from '~/components/CorrectionModal/CorrectionModal';
import ReviewModal from '~/components/ReviewModal/ReviewModal';
import HandleModal from '~/components/HandleModal/HandleModal';

interface DetailState {
  booking: BookingDetail | null;
  loading: boolean;
  activeSection: string;
  showCorrection: boolean;
  showReview: boolean;
  showHandle: boolean;
  handleAction: string;
  uploading: boolean;
  loadingSaving: boolean;
  loadingConfirming: boolean;
  regSaving: boolean;
  regProcessing: boolean;
}

export default component$(() => {
  const nav = useNavigate();
  const loc = useLocation();
  const bookingId = parseInt(loc.url.pathname.split('/').pop() || '0');

  const state = useStore<DetailState>({
    booking: null,
    loading: true,
    activeSection: 'booking',
    showCorrection: false,
    showReview: false,
    showHandle: false,
    handleAction: '',
    uploading: false,
    loadingSaving: false,
    loadingConfirming: false,
    regSaving: false,
    regProcessing: false,
  });

  const loadingForm = useStore<LoadingConfirmation>({
    id: 0,
    loading_date: '',
    loading_address: '',
    container_no: '',
    seal_no: '',
    driver_name: '',
    driver_phone: '',
    truck_plate: '',
    actual_qty: 0,
    actual_weight: 0,
    actual_volume: 0,
    packing_list_attached: false,
    commercial_invoice_attached: false,
    confirmed: false,
    opinion: '',
    evidence: '',
    remark: '',
  });

  const regForm = useStore<BookingRegistration>({
    id: 0,
    so_no: '',
    carrier: '',
    booking_fee: 0,
    ocean_freight: 0,
    currency: 'USD',
    registered: false,
    opinion: '',
    evidence: '',
    remark: '',
  });

  const loadData = $(async () => {
    state.loading = true;
    try {
      const data = await bookingApi.get(bookingId);
      state.booking = data;
      if (data.loading_confirmation) {
        Object.assign(loadingForm, data.loading_confirmation);
      }
      if (data.registration) {
        Object.assign(regForm, data.registration);
      }
    } catch (err: any) {
      alert(parseActionError(err.message || '加载失败'));
      nav('/');
    } finally {
      state.loading = false;
    }
  });

  useTask$(async () => {
    if (bookingId) {
      await loadData();
    }
  });

  const handleUpload = $(async (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (!target.files || target.files.length === 0 || !state.booking) return;

    const file = target.files[0];
    state.uploading = true;

    try {
      await bookingApi.uploadAttachment(state.booking.id, file);
      await loadData();
    } catch (err: any) {
      alert(parseActionError(err.message || '上传失败'));
    } finally {
      state.uploading = false;
      target.value = '';
    }
  });

  const handleCorrectionSuccess = $(() => {
    state.showCorrection = false;
    loadData();
  });

  const handleReviewSuccess = $(() => {
    state.showReview = false;
    loadData();
  });

  const handleHandleSuccess = $(() => {
    state.showHandle = false;
    loadData();
  });

  const handleLoadingSave = $(async () => {
    if (!state.booking) return;
    state.loadingSaving = true;
    try {
      await bookingApi.updateLoading(state.booking.id, {
        loading_date: loadingForm.loading_date,
        loading_address: loadingForm.loading_address,
        container_no: loadingForm.container_no,
        seal_no: loadingForm.seal_no,
        driver_name: loadingForm.driver_name,
        driver_phone: loadingForm.driver_phone,
        truck_plate: loadingForm.truck_plate,
        actual_qty: Number(loadingForm.actual_qty),
        actual_weight: Number(loadingForm.actual_weight),
        actual_volume: Number(loadingForm.actual_volume),
        packing_list_attached: loadingForm.packing_list_attached,
        commercial_invoice_attached: loadingForm.commercial_invoice_attached,
      });
      await loadData();
      alert('装柜信息已保存');
    } catch (err: any) {
      alert(parseActionError(err.message || '保存失败'));
    } finally {
      state.loadingSaving = false;
    }
  });

  const handleLoadingConfirm = $(async () => {
    if (!state.booking) return;
    const opinion = prompt('请输入确认意见（可选）：', '');
    if (opinion === null) return;
    const evidence = prompt('请输入证据说明（可选）：', '');
    if (evidence === null) return;

    state.loadingConfirming = true;
    try {
      await bookingApi.confirmLoading(state.booking.id, state.booking.version, opinion || '', evidence || '');
      await loadData();
      alert('装柜已确认');
    } catch (err: any) {
      alert(parseActionError(err.message || '确认失败'));
    } finally {
      state.loadingConfirming = false;
    }
  });

  const handleRegSave = $(async () => {
    if (!state.booking) return;
    state.regSaving = true;
    try {
      await bookingApi.updateRegistration(state.booking.id, {
        so_no: regForm.so_no,
        carrier: regForm.carrier,
        booking_fee: Number(regForm.booking_fee),
        ocean_freight: Number(regForm.ocean_freight),
        currency: regForm.currency,
      });
      await loadData();
      alert('订舱登记信息已保存');
    } catch (err: any) {
      alert(parseActionError(err.message || '保存失败'));
    } finally {
      state.regSaving = false;
    }
  });

  const handleRegRegister = $(async () => {
    if (!state.booking) return;
    const opinion = prompt('请输入办理意见（可选）：', '');
    if (opinion === null) return;
    const evidence = prompt('请输入证据说明（可选）：', '');
    if (evidence === null) return;

    state.regProcessing = true;
    try {
      await bookingApi.registerBooking(state.booking.id, state.booking.version, {
        so_no: regForm.so_no,
        carrier: regForm.carrier,
        booking_fee: Number(regForm.booking_fee),
        ocean_freight: Number(regForm.ocean_freight),
        currency: regForm.currency,
        opinion: opinion || '',
        evidence: evidence || '',
      });
      await loadData();
      alert('订舱已登记');
    } catch (err: any) {
      alert(parseActionError(err.message || '登记失败'));
    } finally {
      state.regProcessing = false;
    }
  });

  if (state.loading || !state.booking) {
    return (
      <div style={{ textAlign: 'center', padding: '60px' }}>
        <div class="spin"></div>
      </div>
    );
  }

  const booking = state.booking;
  const actions = booking.allowed_actions || [];

  const canReview = actions.includes('review');
  const canCorrect = actions.includes('correction');
  const canSync = actions.includes('sync');
  const canReject = actions.includes('reject');
  const canEditLoading = actions.includes('update_loading');
  const canConfirmLoading = actions.includes('confirm_loading');
  const canEditReg = actions.includes('update_registration');
  const canRegister = actions.includes('register_booking');

  return (
    <div>
      <div style={{ marginBottom: '16px' }}>
        <button class="btn btn-sm" onClick$={() => nav('/')}>
          ← 返回列表
        </button>
      </div>

      <div class="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ fontSize: '20px', marginBottom: '8px' }}>
              {booking.booking_no}
              <span class={`tag ${getStatusTagClass(booking.status)}`} style={{ marginLeft: '12px' }}>
                {booking.status_display}
              </span>
            </h2>
            <p style={{ color: '#666' }}>
              {booking.customer_name} · 版本 v{booking.version}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {canCorrect && (
              <button class="btn btn-warning" onClick$={() => (state.showCorrection = true)}>
                补正
              </button>
            )}
            {canReview && (
              <button class="btn btn-primary" onClick$={() => (state.showReview = true)}>
                审核
              </button>
            )}
            {canSync && (
              <button class="btn btn-success" onClick$={() => {
                state.handleAction = 'sync';
                state.showHandle = true;
              }}>
                同步
              </button>
            )}
            {canReject && (
              <button class="btn btn-danger" onClick$={() => {
                state.handleAction = 'reject';
                state.showHandle = true;
              }}>
                驳回
              </button>
            )}
          </div>
        </div>
      </div>

      <div class="section-tabs">
        <button
          class={`section-tab ${state.activeSection === 'booking' ? 'active' : ''}`}
          onClick$={() => (state.activeSection = 'booking')}
        >
          订舱申请
        </button>
        <button
          class={`section-tab ${state.activeSection === 'loading' ? 'active' : ''}`}
          onClick$={() => (state.activeSection = 'loading')}
        >
          装柜确认
        </button>
        <button
          class={`section-tab ${state.activeSection === 'registration' ? 'active' : ''}`}
          onClick$={() => (state.activeSection = 'registration')}
        >
          订舱登记
        </button>
        <button
          class={`section-tab ${state.activeSection === 'attachments' ? 'active' : ''}`}
          onClick$={() => (state.activeSection = 'attachments')}
        >
          附件 ({booking.attachments.length})
        </button>
        <button
          class={`section-tab ${state.activeSection === 'records' ? 'active' : ''}`}
          onClick$={() => (state.activeSection = 'records')}
        >
          处理轨迹
        </button>
      </div>

      {state.activeSection === 'booking' && (
        <div class="card">
          <div class="detail-section">
            <div class="detail-section-title">基本信息</div>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">订舱号：</span>
                <span class="detail-value">{booking.booking_no}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">客户名称：</span>
                <span class="detail-value">{booking.customer_name}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">业务员：</span>
                <span class="detail-value">{booking.sales_person || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">当前处理人：</span>
                <span class="detail-value">{booking.handler || '-'}</span>
              </div>
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">货主信息</div>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">发货人：</span>
                <span class="detail-value">{booking.shipper || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">收货人：</span>
                <span class="detail-value">{booking.consignee || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">通知人：</span>
                <span class="detail-value">{booking.notify_party || '-'}</span>
              </div>
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">运输信息</div>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">装货港：</span>
                <span class="detail-value">{booking.pol || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">卸货港：</span>
                <span class="detail-value">{booking.pod || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">目的地：</span>
                <span class="detail-value">{booking.final_dest || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">船名：</span>
                <span class="detail-value">{booking.vessel || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">航次：</span>
                <span class="detail-value">{booking.voyage || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">预计开航：</span>
                <span class="detail-value">{formatDate(booking.etd) || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">预计到达：</span>
                <span class="detail-value">{formatDate(booking.eta) || '-'}</span>
              </div>
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">货物信息</div>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">柜型：</span>
                <span class="detail-value">{booking.container_type || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">柜量：</span>
                <span class="detail-value">{booking.container_qty}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">货物描述：</span>
                <span class="detail-value">{booking.cargo_desc || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">重量：</span>
                <span class="detail-value">{booking.weight} kg</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">体积：</span>
                <span class="detail-value">{booking.volume} CBM</span>
              </div>
            </div>
          </div>

          {booking.last_opinion && (
            <div class="detail-section">
              <div class="detail-section-title">上一处理人意见</div>
              <div class="alert alert-warning" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <span style={{ fontWeight: 500 }}>{booking.last_handler || '-'}：</span>
                  <span>{booking.last_opinion}</span>
                </div>
              </div>
            </div>
          )}

          {booking.audit_remark && (
            <div class="detail-section">
              <div class="detail-section-title">审计备注</div>
              <p>{booking.audit_remark}</p>
            </div>
          )}
        </div>
      )}

      {state.activeSection === 'loading' && booking.loading_confirmation && (
        <div class="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '16px' }}>
              装柜确认办理区
              <span style={{ marginLeft: '12px' }}>
                {booking.loading_confirmation.confirmed ? (
                  <span class="tag tag-green">已确认</span>
                ) : (
                  <span class="tag tag-gray">待确认</span>
                )}
              </span>
            </h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              {canEditLoading && (
                <button class="btn btn-primary btn-sm" onClick$={handleLoadingSave} disabled={state.loadingSaving}>
                  {state.loadingSaving ? '保存中...' : '保存信息'}
                </button>
              )}
              {canConfirmLoading && !booking.loading_confirmation.confirmed && (
                <button class="btn btn-success btn-sm" onClick$={handleLoadingConfirm} disabled={state.loadingConfirming}>
                  {state.loadingConfirming ? '确认中...' : '确认装柜'}
                </button>
              )}
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">装柜基本信息</div>
            <div class="form-grid">
              <div class="form-item">
                <label class="form-label">装柜日期</label>
                <input
                  type="date"
                  class="form-input"
                  value={loadingForm.loading_date || ''}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.loading_date = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">装柜地址</label>
                <input
                  type="text"
                  class="form-input"
                  value={loadingForm.loading_address}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.loading_address = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">柜号</label>
                <input
                  type="text"
                  class="form-input"
                  value={loadingForm.container_no}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.container_no = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">封条号</label>
                <input
                  type="text"
                  class="form-input"
                  value={loadingForm.seal_no}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.seal_no = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">司机姓名</label>
                <input
                  type="text"
                  class="form-input"
                  value={loadingForm.driver_name}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.driver_name = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">司机电话</label>
                <input
                  type="text"
                  class="form-input"
                  value={loadingForm.driver_phone}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.driver_phone = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">车牌号</label>
                <input
                  type="text"
                  class="form-input"
                  value={loadingForm.truck_plate}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.truck_plate = (e.target as HTMLInputElement).value)}
                />
              </div>
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">实际货物信息</div>
            <div class="form-grid">
              <div class="form-item">
                <label class="form-label">实际件数</label>
                <input
                  type="number"
                  class="form-input"
                  value={loadingForm.actual_qty}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.actual_qty = Number((e.target as HTMLInputElement).value))}
                />
              </div>
              <div class="form-item">
                <label class="form-label">实际重量 (kg)</label>
                <input
                  type="number"
                  step="0.01"
                  class="form-input"
                  value={loadingForm.actual_weight}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.actual_weight = Number((e.target as HTMLInputElement).value))}
                />
              </div>
              <div class="form-item">
                <label class="form-label">实际体积 (CBM)</label>
                <input
                  type="number"
                  step="0.01"
                  class="form-input"
                  value={loadingForm.actual_volume}
                  disabled={!canEditLoading}
                  onInput$={(e) => (loadingForm.actual_volume = Number((e.target as HTMLInputElement).value))}
                />
              </div>
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">单据状态</div>
            <div class="form-grid">
              <div class="form-item">
                <label class="form-checkbox">
                  <input
                    type="checkbox"
                    checked={loadingForm.packing_list_attached}
                    disabled={!canEditLoading}
                    onChange$={(e) => (loadingForm.packing_list_attached = (e.target as HTMLInputElement).checked)}
                  />
                  装箱单已附
                </label>
              </div>
              <div class="form-item">
                <label class="form-checkbox">
                  <input
                    type="checkbox"
                    checked={loadingForm.commercial_invoice_attached}
                    disabled={!canEditLoading}
                    onChange$={(e) => (loadingForm.commercial_invoice_attached = (e.target as HTMLInputElement).checked)}
                  />
                  商业发票已附
                </label>
              </div>
            </div>
          </div>

          {booking.loading_confirmation.confirmed_by && (
            <div class="detail-section">
              <div class="detail-section-title">确认信息</div>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">确认人：</span>
                  <span class="detail-value">{booking.loading_confirmation.confirmed_by}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">确认时间：</span>
                  <span class="detail-value">{formatDateTime(booking.loading_confirmation.confirmed_at)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {state.activeSection === 'registration' && booking.registration && (
        <div class="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '16px' }}>
              订舱登记办理区
              <span style={{ marginLeft: '12px' }}>
                {booking.registration.registered ? (
                  <span class="tag tag-green">已登记</span>
                ) : (
                  <span class="tag tag-gray">待登记</span>
                )}
              </span>
            </h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              {canEditReg && (
                <button class="btn btn-primary btn-sm" onClick$={handleRegSave} disabled={state.regSaving}>
                  {state.regSaving ? '保存中...' : '保存信息'}
                </button>
              )}
              {canRegister && !booking.registration.registered && (
                <button class="btn btn-success btn-sm" onClick$={handleRegRegister} disabled={state.regProcessing}>
                  {state.regProcessing ? '办理中...' : '办理登记'}
                </button>
              )}
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">订舱登记信息</div>
            <div class="form-grid">
              <div class="form-item">
                <label class="form-label">SO号</label>
                <input
                  type="text"
                  class="form-input"
                  value={regForm.so_no}
                  disabled={!canEditReg}
                  onInput$={(e) => (regForm.so_no = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">承运人</label>
                <input
                  type="text"
                  class="form-input"
                  value={regForm.carrier}
                  disabled={!canEditReg}
                  onInput$={(e) => (regForm.carrier = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">订舱费</label>
                <input
                  type="number"
                  step="0.01"
                  class="form-input"
                  value={regForm.booking_fee}
                  disabled={!canEditReg}
                  onInput$={(e) => (regForm.booking_fee = Number((e.target as HTMLInputElement).value))}
                />
              </div>
              <div class="form-item">
                <label class="form-label">海运费</label>
                <input
                  type="number"
                  step="0.01"
                  class="form-input"
                  value={regForm.ocean_freight}
                  disabled={!canEditReg}
                  onInput$={(e) => (regForm.ocean_freight = Number((e.target as HTMLInputElement).value))}
                />
              </div>
              <div class="form-item">
                <label class="form-label">币种</label>
                <select
                  class="form-input"
                  value={regForm.currency}
                  disabled={!canEditReg}
                  onChange$={(e) => (regForm.currency = (e.target as HTMLSelectElement).value)}
                >
                  <option value="USD">USD</option>
                  <option value="CNY">CNY</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
            </div>
          </div>

          {booking.registration.registered_by && (
            <div class="detail-section">
              <div class="detail-section-title">登记信息</div>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">登记人：</span>
                  <span class="detail-value">{booking.registration.registered_by}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">登记时间：</span>
                  <span class="detail-value">{formatDateTime(booking.registration.registered_at)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {state.activeSection === 'attachments' && (
        <div class="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '16px' }}>附件列表</h3>
            <label class="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
              {state.uploading ? '上传中...' : '上传附件'}
              <input
                type="file"
                style={{ display: 'none' }}
                onChange$={handleUpload}
                disabled={state.uploading}
              />
            </label>
          </div>

          {booking.attachments.length === 0 ? (
            <div class="empty">暂无附件</div>
          ) : (
            <table class="table">
              <thead>
                <tr>
                  <th>文件名</th>
                  <th>类型</th>
                  <th>大小</th>
                  <th>上传人</th>
                  <th>上传时间</th>
                </tr>
              </thead>
              <tbody>
                {booking.attachments.map((att) => (
                  <tr key={att.id}>
                    <td>{att.file_name}</td>
                    <td>{att.file_type || '-'}</td>
                    <td>{(att.file_size / 1024).toFixed(2)} KB</td>
                    <td>{att.uploaded_by || '-'}</td>
                    <td>{formatDateTime(att.uploaded_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {state.activeSection === 'records' && (
        <div class="card">
          <h3 style={{ fontSize: '16px', marginBottom: '16px' }}>处理轨迹</h3>
          {booking.operation_records.length === 0 ? (
            <div class="empty">暂无操作记录</div>
          ) : (
            <ul class="timeline">
              {booking.operation_records.map((record) => (
                <li class="timeline-item" key={record.id}>
                  <div class="timeline-time">{formatDateTime(record.created_at)}</div>
                  <div class="timeline-action">
                    {record.action_display}
                    {record.operator && (
                      <span style={{ color: '#888', fontSize: '13px', fontWeight: 'normal', marginLeft: '8px' }}>
                        - {record.operator}（{record.operator_role_display}）
                      </span>
                    )}
                  </div>
                  {record.from_status && record.to_status && record.from_status !== record.to_status && (
                    <div class="timeline-detail" style={{ marginTop: '4px' }}>
                      状态：{record.from_status_display} → {record.to_status_display}
                    </div>
                  )}
                  {record.opinion && (
                    <div class="timeline-detail" style={{ marginTop: '4px' }}>
                      <strong>意见：</strong>{record.opinion}
                    </div>
                  )}
                  {record.evidence && (
                    <div class="timeline-detail" style={{ marginTop: '4px', color: '#52c41a' }}>
                      <strong>证据：</strong>{record.evidence}
                    </div>
                  )}
                  {record.exception_reason && (
                    <div class="timeline-detail" style={{ marginTop: '4px', color: '#f5222d' }}>
                      <strong>异常原因：</strong>{record.exception_reason}
                    </div>
                  )}
                  {record.remark && (
                    <div class="timeline-detail" style={{ marginTop: '4px', color: '#888' }}>
                      <strong>备注：</strong>{record.remark}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {state.showCorrection && (
        <CorrectionModal
          booking={booking}
          onClose$={() => (state.showCorrection = false)}
          onSuccess$={handleCorrectionSuccess}
        />
      )}

      {state.showReview && (
        <ReviewModal
          booking={booking}
          onClose$={() => (state.showReview = false)}
          onSuccess$={handleReviewSuccess}
        />
      )}

      {state.showHandle && (
        <HandleModal
          booking={booking}
          action={state.handleAction}
          onClose$={() => (state.showHandle = false)}
          onSuccess$={handleHandleSuccess}
        />
      )}
    </div>
  );
});
