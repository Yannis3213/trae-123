import { component$, useStore, useTask$, $ } from '@builder.io/qwik';
import { useNavigate, useLocation } from '@builder.io/qwik-city';
import {
  bookingApi,
  type BookingDetail,
  getStatusTagClass,
  formatDate,
  formatDateTime,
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
  });

  const loadData = $(async () => {
    state.loading = true;
    try {
      const data = await bookingApi.get(bookingId);
      state.booking = data;
    } catch (err: any) {
      alert(err.message || '加载失败');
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
      alert(err.message || '上传失败');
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

  if (state.loading || !state.booking) {
    return (
      <div style={{ textAlign: 'center', padding: '60px' }}>
        <div class="spin"></div>
      </div>
    );
  }

  const booking = state.booking;

  const canReview = booking.status === 'pending_review' || booking.status === 'needs_correction';
  const canCorrect = booking.status === 'needs_correction' || booking.status === 'pending_review';
  const canSync = booking.status === 'review_passed';
  const canReject = booking.status === 'review_passed' || booking.status === 'pending_review';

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
          <div style={{ display: 'flex', gap: '8px' }}>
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
          <div class="detail-section">
            <div class="detail-section-title">
              装柜确认信息
              <span>
                {booking.loading_confirmation.confirmed ? (
                  <span class="tag tag-green">已确认</span>
                ) : (
                  <span class="tag tag-gray">待确认</span>
                )}
              </span>
            </div>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">装柜日期：</span>
                <span class="detail-value">{formatDate(booking.loading_confirmation.loading_date) || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">装柜地址：</span>
                <span class="detail-value">{booking.loading_confirmation.loading_address || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">柜号：</span>
                <span class="detail-value">{booking.loading_confirmation.container_no || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">封条号：</span>
                <span class="detail-value">{booking.loading_confirmation.seal_no || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">司机姓名：</span>
                <span class="detail-value">{booking.loading_confirmation.driver_name || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">司机电话：</span>
                <span class="detail-value">{booking.loading_confirmation.driver_phone || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">车牌号：</span>
                <span class="detail-value">{booking.loading_confirmation.truck_plate || '-'}</span>
              </div>
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">实际货物信息</div>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">实际件数：</span>
                <span class="detail-value">{booking.loading_confirmation.actual_qty}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">实际重量：</span>
                <span class="detail-value">{booking.loading_confirmation.actual_weight} kg</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">实际体积：</span>
                <span class="detail-value">{booking.loading_confirmation.actual_volume} CBM</span>
              </div>
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">单据状态</div>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">装箱单：</span>
                <span class="detail-value">
                  {booking.loading_confirmation.packing_list_attached ? (
                    <span class="tag tag-green">已附</span>
                  ) : (
                    <span class="tag tag-red">未附</span>
                  )}
                </span>
              </div>
              <div class="detail-item">
                <span class="detail-label">商业发票：</span>
                <span class="detail-value">
                  {booking.loading_confirmation.commercial_invoice_attached ? (
                    <span class="tag tag-green">已附</span>
                  ) : (
                    <span class="tag tag-red">未附</span>
                  )}
                </span>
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
          <div class="detail-section">
            <div class="detail-section-title">
              订舱登记信息
              <span>
                {booking.registration.registered ? (
                  <span class="tag tag-green">已登记</span>
                ) : (
                  <span class="tag tag-gray">待登记</span>
                )}
              </span>
            </div>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">SO号：</span>
                <span class="detail-value">{booking.registration.so_no || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">承运人：</span>
                <span class="detail-value">{booking.registration.carrier || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">订舱费：</span>
                <span class="detail-value">{booking.registration.booking_fee} {booking.registration.currency}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">海运费：</span>
                <span class="detail-value">{booking.registration.ocean_freight} {booking.registration.currency}</span>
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
