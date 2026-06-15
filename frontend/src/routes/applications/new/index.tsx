import { component$, useSignal, useVisibleTask$, $ } from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { Link, useNavigate } from '@builder.io/qwik-city';
import { api, getUser } from '../../../utils/api';

export default component$(() => {
  const navigate = useNavigate();
  const user = useSignal<any>(null);
  const applicantName = useSignal('');
  const applicantPhone = useSignal('');
  const address = useSignal('');
  const gasType = useSignal('天然气');
  const submitting = useSignal(false);
  const error = useSignal('');
  const success = useSignal<any>(null);
  const validationErrors = useSignal<Record<string, string>>({});

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(() => {
    const u = getUser();
    user.value = u;
    if (!u || u.role !== 'customer_service') {
      navigate('/applications');
    }
  });

  const validate = $(() => {
    const errors: Record<string, string> = {};
    if (!applicantName.value.trim()) {
      errors.applicant_name = '请输入申请人姓名';
    }
    if (!applicantPhone.value.trim()) {
      errors.applicant_phone = '请输入申请人电话';
    }
    if (!address.value.trim()) {
      errors.address = '请输入地址';
    }
    if (!gasType.value) {
      errors.gas_type = '请选择燃气类型';
    }
    validationErrors.value = errors;
    return Object.keys(errors).length === 0;
  });

  const handleSubmit = $(async () => {
    if (!validate()) return;

    submitting.value = true;
    error.value = '';
    success.value = null;
    try {
      const result = await api.createApplication({
        applicant_name: applicantName.value.trim(),
        applicant_phone: applicantPhone.value.trim(),
        address: address.value.trim(),
        gas_type: gasType.value,
      });
      success.value = result;
    } catch (e: any) {
      error.value = e.message || '创建失败';
    } finally {
      submitting.value = false;
    }
  });

  return (
    <div>
      <Link href="/applications" class="back-link">
        ← 返回申请队列
      </Link>

      <div class="page-header">
        <h1>新建申请</h1>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}

      {success.value ? (
        <div class="card">
          <div class="card-body" style="text-align: center; padding: 48px 24px;">
            <div style="font-size: 48px; margin-bottom: 16px;">✅</div>
            <h2 style="font-size: 20px; margin-bottom: 8px;">申请创建成功</h2>
            <p style="color: var(--text-secondary); margin-bottom: 24px;">
              申请 ID: {success.value.id || success.value.application?.id}
            </p>
            <div style="display: flex; gap: 12px; justify-content: center;">
              <Link
                href={`/applications/${success.value.id || success.value.application?.id}`}
                class="btn btn-primary"
              >
                查看申请详情
              </Link>
              <button
                class="btn btn-secondary"
                onClick$={() => {
                  applicantName.value = '';
                  applicantPhone.value = '';
                  address.value = '';
                  gasType.value = '天然气';
                  success.value = null;
                  validationErrors.value = {};
                }}
              >
                继续创建
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div class="card">
          <div class="card-body">
            <div class="form-group">
              <label>申请人姓名 *</label>
              <input
                type="text"
                class={`form-control ${validationErrors.value.applicant_name ? 'error' : ''}`}
                placeholder="请输入申请人姓名"
                value={applicantName.value}
                onInput$={(e) => (applicantName.value = (e.target as HTMLInputElement).value)}
              />
              {validationErrors.value.applicant_name && (
                <div style="color: var(--status-overdue); font-size: 12px; margin-top: 4px;">
                  {validationErrors.value.applicant_name}
                </div>
              )}
            </div>

            <div class="form-group">
              <label>申请人电话 *</label>
              <input
                type="text"
                class={`form-control ${validationErrors.value.applicant_phone ? 'error' : ''}`}
                placeholder="请输入申请人电话"
                value={applicantPhone.value}
                onInput$={(e) => (applicantPhone.value = (e.target as HTMLInputElement).value)}
              />
              {validationErrors.value.applicant_phone && (
                <div style="color: var(--status-overdue); font-size: 12px; margin-top: 4px;">
                  {validationErrors.value.applicant_phone}
                </div>
              )}
            </div>

            <div class="form-group">
              <label>地址 *</label>
              <input
                type="text"
                class={`form-control ${validationErrors.value.address ? 'error' : ''}`}
                placeholder="请输入详细地址"
                value={address.value}
                onInput$={(e) => (address.value = (e.target as HTMLInputElement).value)}
              />
              {validationErrors.value.address && (
                <div style="color: var(--status-overdue); font-size: 12px; margin-top: 4px;">
                  {validationErrors.value.address}
                </div>
              )}
            </div>

            <div class="form-group">
              <label>燃气类型 *</label>
              <select
                class={`form-control ${validationErrors.value.gas_type ? 'error' : ''}`}
                value={gasType.value}
                onChange$={(e) => (gasType.value = (e.target as HTMLSelectElement).value)}
              >
                <option value="天然气">天然气</option>
                <option value="液化气">液化气</option>
                <option value="人工煤气">人工煤气</option>
              </select>
              {validationErrors.value.gas_type && (
                <div style="color: var(--status-overdue); font-size: 12px; margin-top: 4px;">
                  {validationErrors.value.gas_type}
                </div>
              )}
            </div>

            <button
              class="btn btn-primary"
              disabled={submitting.value}
              onClick$={handleSubmit}
              style="width: 100%;"
            >
              {submitting.value ? '提交中...' : '创建申请'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: '新建申请 - 燃气开户系统',
};
