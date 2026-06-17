import { Hono } from 'hono';
import db from '../db.js';
import { ROLES, REVIEW_STATUS_NAMES, APPROVAL_STATUS_NAMES, APPROVAL_STATUS } from '../constants.js';
import { authMiddleware, AuthContext, writeAuditLog, getIpAddress, requireRole } from '../middleware.js';
import { nowStr } from '../utils.js';

const app = new Hono();
app.use('*', authMiddleware);

const checkApprovalPermission = (approval: any, user: any): boolean => {
  if (user.role === ROLES.REGISTRAR && approval.created_by !== user.userId) return false;
  return true;
};

app.get('/:approvalId', async (c: AuthContext) => {
  const user = c.user!;
  const approvalId = Number(c.req.param('approvalId'));

  const approval = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(approvalId) as any;
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!checkApprovalPermission(approval, user)) return c.json({ code: 403, message: '无权访问' }, 403);

  const data = db.prepare('SELECT * FROM build_applications WHERE approval_id = ?').get(approvalId);

  return c.json({
    code: 0,
    data: {
      ...data,
      review_status_name: data ? REVIEW_STATUS_NAMES[(data as any).review_status as keyof typeof REVIEW_STATUS_NAMES] : null,
      submit_status_name: data ? REVIEW_STATUS_NAMES[(data as any).submit_status as keyof typeof REVIEW_STATUS_NAMES] : null,
      approval_info: {
        id: approval.id,
        form_no: approval.form_no,
        exhibitor_name: approval.exhibitor_name,
        booth_no: approval.booth_no,
        status: approval.status,
        status_name: APPROVAL_STATUS_NAMES[approval.status as keyof typeof APPROVAL_STATUS_NAMES]
      }
    }
  });
});

app.put('/:approvalId', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const approvalId = Number(c.req.param('approvalId'));
  const body = await c.req.json();

  const approval = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(approvalId) as any;
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (approval.created_by !== user.userId) return c.json({ code: 403, message: '无权操作' }, 403);
  if (![APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT].includes(approval.status)) {
    return c.json({ code: 409, message: `当前状态「${APPROVAL_STATUS_NAMES[approval.status as keyof typeof APPROVAL_STATUS_NAMES]}」不允许修改` }, 409);
  }

  const existing = db.prepare('SELECT * FROM build_applications WHERE approval_id = ?').get(approvalId);
  if (!existing) return c.json({ code: 404, message: '搭建申请记录不存在' }, 404);

  const fields = ['company_license', 'build_qualification', 'worker_list', 'insurance_certificate', 'safety_commitment', 'submit_remark'];
  const updates: string[] = [];
  const params: any[] = [];
  fields.forEach(f => {
    if (body[f] !== undefined) {
      updates.push(`${f} = ?`);
      params.push(body[f]);
    }
  });
  updates.push('submit_status = ?');
  params.push('pending');
  updates.push('updated_at = ?');
  params.push(nowStr());
  params.push(approvalId);

  db.prepare(`UPDATE build_applications SET ${updates.join(', ')} WHERE approval_id = ?`).run(...params);
  writeAuditLog(approvalId, user, '更新搭建申请', '搭建申请', '', approval.status, approval.status, getIpAddress(c));

  return c.json({ code: 0, message: '更新成功' });
});

app.post('/:approvalId/submit', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const approvalId = Number(c.req.param('approvalId'));

  const approval = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(approvalId) as any;
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (approval.created_by !== user.userId) return c.json({ code: 403, message: '无权操作' }, 403);

  const existing = db.prepare('SELECT * FROM build_applications WHERE approval_id = ?').get(approvalId) as any;
  if (!existing) return c.json({ code: 404, message: '记录不存在' }, 404);

  if (!existing.company_license || !existing.build_qualification || !existing.worker_list || !existing.insurance_certificate || !existing.safety_commitment) {
    return c.json({ code: 400, message: '请填写全部必填项（营业执照、搭建资质、工人名单、保险凭证、安全承诺）' }, 400);
  }

  db.prepare(`
    UPDATE build_applications
    SET submit_status = 'approved', submitted_by = ?, submitted_at = ?, updated_at = ?
    WHERE approval_id = ?
  `).run(user.userId, nowStr(), nowStr(), approvalId);

  writeAuditLog(approvalId, user, '提交搭建申请', '搭建申请', '登记员已提交，自动复核通过（月底集中处理场景）', approval.status, approval.status, getIpAddress(c));

  return c.json({ code: 0, message: '提交成功（月底集中处理，自动通过）' });
});

app.post('/:approvalId/review', requireRole(ROLES.SUPERVISOR), async (c: AuthContext) => {
  const user = c.user!;
  const approvalId = Number(c.req.param('approvalId'));
  const { status, remark } = await c.req.json();

  if (!['approved', 'rejected'].includes(status)) {
    return c.json({ code: 400, message: '审核状态无效' }, 400);
  }
  if (status === 'rejected' && !remark) {
    return c.json({ code: 400, message: '驳回必须填写原因' }, 400);
  }

  const approval = db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(approvalId) as any;
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  db.prepare(`
    UPDATE build_applications
    SET review_status = ?, review_remark = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
    WHERE approval_id = ?
  `).run(status, remark || '', user.userId, nowStr(), nowStr(), approvalId);

  const existing = db.prepare('SELECT submit_status FROM build_applications WHERE approval_id = ?').get(approvalId) as any;
  writeAuditLog(approvalId, user, `搭建申请${status === 'approved' ? '通过' : '驳回'}`, '搭建申请', remark || '', existing?.submit_status, status, getIpAddress(c));

  return c.json({ code: 0, message: `审核${status === 'approved' ? '通过' : '驳回'}成功` });
});

export default app;
