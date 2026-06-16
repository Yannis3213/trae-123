import { component$, useStore, $ } from '@builder.io/qwik';
import { bookingApi, type BookingDetail, type LoadingConfirmation, parseActionError } from '~/api';

interface Props {
  booking: BookingDetail;
  onClose$: () => void;
  onSuccess$: () => void;
}

interface FormState {
  booking_no: string;
  customer_name: string;
  shipper: string;
  consignee: string;
  notify_party: string;
  pol: string;
  pod: string;
  final_dest: string;
  vessel: string;
  voyage: string;
  container_type: string;
  container_qty: number;
  cargo_desc: string;
  weight: number;
  volume: number;
  opinion: string;
  remark: string;
  loading_date: string;
  loading_address: string;
  container_no: string;
  seal_no: string;
  actual_qty: number;
  actual_weight: number;
  actual_volume: number;
  packing_list_attached: boolean;
  commercial_invoice_attached: boolean;
  submitting: boolean;
  error: string;
}

export default component$<Props>(({ booking, onClose$, onSuccess$ }) => {
  const state = useStore<FormState>({
    booking_no: booking.booking_no,
    customer_name: booking.customer_name,
    shipper: booking.shipper,
    consignee: booking.consignee,
    notify_party: booking.notify_party,
    pol: booking.pol,
    pod: booking.pod,
    final_dest: booking.final_dest,
    vessel: booking.vessel,
    voyage: booking.voyage,
    container_type: booking.container_type,
    container_qty: booking.container_qty,
    cargo_desc: booking.cargo_desc,
    weight: booking.weight,
    volume: booking.volume,
    opinion: '',
    remark: '',
    loading_date: booking.loading_confirmation?.loading_date || '',
    loading_address: booking.loading_confirmation?.loading_address || '',
    container_no: booking.loading_confirmation?.container_no || '',
    seal_no: booking.loading_confirmation?.seal_no || '',
    actual_qty: booking.loading_confirmation?.actual_qty || 0,
    actual_weight: booking.loading_confirmation?.actual_weight || 0,
    actual_volume: booking.loading_confirmation?.actual_volume || 0,
    packing_list_attached: booking.loading_confirmation?.packing_list_attached || false,
    commercial_invoice_attached: booking.loading_confirmation?.commercial_invoice_attached || false,
    submitting: false,
    error: '',
  });

  const handleSubmit = $(async () => {
    state.submitting = true;
    state.error = '';

    try {
      const bookingData = {
        booking_no: state.booking_no,
        customer_name: state.customer_name,
        shipper: state.shipper,
        consignee: state.consignee,
        notify_party: state.notify_party,
        pol: state.pol,
        pod: state.pod,
        final_dest: state.final_dest,
        vessel: state.vessel,
        voyage: state.voyage,
        container_type: state.container_type,
        container_qty: state.container_qty,
        cargo_desc: state.cargo_desc,
        weight: state.weight,
        volume: state.volume,
      };

      const loadingData = {
        loading_date: state.loading_date || null,
        loading_address: state.loading_address,
        container_no: state.container_no,
        seal_no: state.seal_no,
        actual_qty: state.actual_qty,
        actual_weight: state.actual_weight,
        actual_volume: state.actual_volume,
        packing_list_attached: state.packing_list_attached,
        commercial_invoice_attached: state.commercial_invoice_attached,
      };

      await bookingApi.correct(booking.id, booking.version, {
        booking_data: bookingData,
        loading_data: loadingData,
        opinion: state.opinion,
        remark: state.remark,
      });

      onSuccess$();
    } catch (err: any) {
      state.error = parseActionError(err.message || '补正失败');
    } finally {
      state.submitting = false;
    }
  });

  return (
    <div class="modal-mask" onClick$={onClose$}>
      <div class="modal" onClick$={(e) => e.stopPropagation()} style={{ maxWidth: '800px' }}>
        <div class="modal-header">
          <div class="modal-title">补正订舱申请 - {booking.booking_no}</div>
          <button class="modal-close" onClick$={onClose$}>×</button>
        </div>
        <div class="modal-body">
          {state.error && <div class="alert alert-error">{state.error}</div>}

          <div class="detail-section">
            <div class="detail-section-title">订舱基本信息</div>
            <div class="form-row">
              <div class="form-item">
                <label class="form-label">订舱号 *</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.booking_no}
                  onInput$={(e: any) => (state.booking_no = e.target.value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">客户名称 *</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.customer_name}
                  onInput$={(e: any) => (state.customer_name = e.target.value)}
                />
              </div>
            </div>
            <div class="form-row">
              <div class="form-item">
                <label class="form-label">发货人</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.shipper}
                  onInput$={(e: any) => (state.shipper = e.target.value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">收货人</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.consignee}
                  onInput$={(e: any) => (state.consignee = e.target.value)}
                />
              </div>
            </div>
            <div class="form-row">
              <div class="form-item">
                <label class="form-label">装货港</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.pol}
                  onInput$={(e: any) => (state.pol = e.target.value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">卸货港</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.pod}
                  onInput$={(e: any) => (state.pod = e.target.value)}
                />
              </div>
            </div>
            <div class="form-row">
              <div class="form-item">
                <label class="form-label">船名</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.vessel}
                  onInput$={(e: any) => (state.vessel = e.target.value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">航次</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.voyage}
                  onInput$={(e: any) => (state.voyage = e.target.value)}
                />
              </div>
            </div>
            <div class="form-row">
              <div class="form-item">
                <label class="form-label">柜型</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.container_type}
                  onInput$={(e: any) => (state.container_type = e.target.value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">柜量</label>
                <input
                  type="number"
                  class="form-input"
                  value={state.container_qty}
                  onInput$={(e: any) => (state.container_qty = parseInt(e.target.value) || 0)}
                />
              </div>
            </div>
            <div class="form-item">
              <label class="form-label">货物描述</label>
              <textarea
                class="form-textarea"
                value={state.cargo_desc}
                onInput$={(e: any) => (state.cargo_desc = e.target.value)}
              />
            </div>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">装柜确认信息</div>
            <div class="form-row">
              <div class="form-item">
                <label class="form-label">装柜日期</label>
                <input
                  type="date"
                  class="form-input"
                  value={state.loading_date}
                  onInput$={(e: any) => (state.loading_date = e.target.value)}
                />
              </div>
              <div class="form-item">
                <label class="form-label">柜号</label>
                <input
                  type="text"
                  class="form-input"
                  value={state.container_no}
                  onInput$={(e: any) => (state.container_no = e.target.value)}
                />
              </div>
            </div>
            <div class="form-row">
              <div class="form-item">
                <label class="form-label">
                  <input
                    type="checkbox"
                    checked={state.packing_list_attached}
                    onChange$={(e: any) => (state.packing_list_attached = e.target.checked)}
                  />
                  装箱单已附
                </label>
              </div>
              <div class="form-item">
                <label class="form-label">
                  <input
                    type="checkbox"
                    checked={state.commercial_invoice_attached}
                    onChange$={(e: any) => (state.commercial_invoice_attached = e.target.checked)}
                  />
                  商业发票已附
                </label>
              </div>
            </div>
          </div>

          <div class="form-item">
            <label class="form-label">补正意见</label>
            <textarea
              class="form-textarea"
              value={state.opinion}
              onInput$={(e: any) => (state.opinion = e.target.value)}
              placeholder="请输入补正说明..."
            />
          </div>

          <div class="form-item">
            <label class="form-label">备注</label>
            <textarea
              class="form-textarea"
              value={state.remark}
              onInput$={(e: any) => (state.remark = e.target.value)}
              placeholder="可选备注信息..."
            />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" onClick$={onClose$} disabled={state.submitting}>
            取消
          </button>
          <button class="btn btn-primary" onClick$={handleSubmit} disabled={state.submitting}>
            {state.submitting ? '提交中...' : '提交补正'}
          </button>
        </div>
      </div>
    </div>
  );
});
