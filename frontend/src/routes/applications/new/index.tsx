import { component$, $ } from '@builder.io/qwik';
import { routeAction$, z, zod$, useNavigate, Form } from '@builder.io/qwik-city';
import { api } from '~/api';
import AppHeader, { getAuthToken } from '~/components/app-header';

export const useCreateAction = routeAction$(async (data, { cookie }) => {
  const token = getAuthToken(cookie);
  if (!token) return { success: false, error: '未登录' };
  try {
    const app = await api.createApplication(token, {
      tenantName: data.tenantName,
      tenantPhone: data.tenantPhone,
      roomNo: data.roomNo,
      scheduledReturnDate: data.scheduledReturnDate,
      priority: data.priority as any,
      deadline: data.deadline,
      depositAmount: Number(data.depositAmount),
    });
    return { success: true, id: app.id };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}, zod$({
  tenantName: z.string().min(1, '请输入租客姓名'),
  tenantPhone: z.string().min(1, '请输入租客电话'),
  roomNo: z.string().min(1, '请输入房间号'),
  scheduledReturnDate: z.string().min(1, '请输入预约退租日期'),
  deadline: z.string().min(1, '请输入截止日期'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  depositAmount: z.string().min(1, '请输入押金金额'),
}));

export default component$(() => {
  const nav = useNavigate();
  const action = useCreateAction();

  if (action.value?.success) {
    setTimeout(() => nav(`/applications/${action.value!.id}`), 300);
  }

  const today = new Date().toISOString().split('T')[0];

  return (
    <div>
      <AppHeader />
      <div class="page-container">
        <div class="page-header">
          <h1>新建退租申请</h1>
          <button class="btn" onClick$={() => nav('/applications')}>返回列表</button>
        </div>

        {action.value && !action.value.success && (
          <div class="alert alert-error">{action.value.error}</div>
        )}
        {action.value?.success && (
          <div class="alert alert-success">创建成功，正在跳转...</div>
        )}

        <div class="card">
          <div class="card-header">退租预约登记（租务专员）</div>
          <Form action={action}>
            <div class="form-grid">
              <div class="form-row">
                <label>租客姓名 *</label>
                <input type="text" name="tenantName" placeholder="请输入租客姓名" />
              </div>
              <div class="form-row">
                <label>租客电话 *</label>
                <input type="text" name="tenantPhone" placeholder="请输入联系电话" />
              </div>
              <div class="form-row">
                <label>房间号 *</label>
                <input type="text" name="roomNo" placeholder="如 A1-101" />
              </div>
              <div class="form-row">
                <label>押金金额（元）*</label>
                <input type="number" name="depositAmount" defaultValue="3000" min="0" step="0.01" />
              </div>
              <div class="form-row">
                <label>预约退租日期 *</label>
                <input type="date" name="scheduledReturnDate" defaultValue={today} />
              </div>
              <div class="form-row">
                <label>处理截止日期 *</label>
                <input type="date" name="deadline" defaultValue={today} />
              </div>
              <div class="form-row">
                <label>优先级 *</label>
                <select name="priority" defaultValue="medium">
                  <option value="low">低</option>
                  <option value="medium">中</option>
                  <option value="high">高</option>
                  <option value="urgent">紧急</option>
                </select>
              </div>
            </div>
            <div class="actions-bar">
              <button type="button" class="btn" onClick$={() => nav('/applications')}>取消</button>
              <button type="submit" class="btn btn-primary">提交并创建</button>
            </div>
          </Form>
        </div>
      </div>
    </div>
  );
});
