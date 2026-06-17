import { Hono } from 'hono';
import db from '../db.js';
import {
  ROLES, REVIEW_STATUS, REVIEW_STATUS_NAMES,
  APPROVAL_STATUS, APPROVAL_STATUS_NAMES
} from '../constants.js';
import { authMiddleware, AuthContext, writeAuditLog, getIpAddress, requireRole } from '../middleware.js';
import { nowStr } from '../utils.js';
import { isExpectedStatus } from '../state-machine.js';
import type {
  DrawingReviewRow, ApprovalFormRow, AuthenticatedUser
} from '../types.js';

const MODULE_NAME = '图纸审核';
const TABLE = 'drawing_reviews';

const app = new Hono();
app.use('*', authMiddleware);

const getApproval = (id: number): ApprovalFormRow | undefined =>
  db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as ApprovalFormRow | undefined;

const getModuleRow = (approvalId: number): DrawingReviewRow | undefined =>
  db.prepare(`SELECT * FROM ${TABLE} WHERE approval_id = ?`).get(approvalId) as DrawingReviewRow | undefined;

const requireOwnership = (approval: ApprovalFormRow, user: AuthenticatedUser): boolean => {
  if (user.role === ROLES.REGISTRAR && approval.created_by !== user.userId) return false;
  return true;
};

app.get('/:approvalId', async (c: AuthContext) => {
  const user = c.user!;
  const approvalId = Number(c.req.param('approvalId'));

  const approval = getApproval(approvalId);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!requireOwnership(approval, user)) return c.json({ code: 403, message: '无权访问' }, 403);

  const data = getModuleRow(approvalId);

  return c.json({
    code: 0,
    data: {
      ...data,
      review_status_name: data ? REVIEW_STATUS_NAMES[data.review_status] : null,
      submit_status_name: data ? REVIEW_STATUS_NAMES[data.submit_status] : null,
      approval_info: {
        id: approval.id,
        form_no: approval.form_no,
        exhibitor_name: approval.exhibitor_name,
        booth_no: approval.booth_no,
        status: approval.status,
        status_name: APPROVAL_STATUS_NAMES[approval.status]
      }
    }
  });
});

app.put('/:approvalId', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const approvalId = Number(c.req.param('approvalId'));
  const body = await c.req.json();
  const ip = getIpAddress(c);

  const approval = getApproval(approvalId);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!requireOwnership(approval, user)) return c.json({ code: 403, message: '无权操作' }, 403);
  if (!isExpectedStatus(approval.status, [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT])) {
    return c.json({ code: 409, message: `当前状态「${APPROVAL_STATUS_NAMES[approval.status]}」不允许修改` }, 409);
  }

  const fields = ['layout_drawing', 'structure_drawing', 'electrical_drawing', 'fire_safety_drawing', 'submit_remark'];

  try {
    const tx = db.transaction(() => {
      const updates: string[] = [];
      const params: any[] = [];
      fields.forEach(f => {
        if (body[f] !== undefined) {
          updates.push(`${f} = ?`);
          params.push(body[f]);
        }
      });
      updates.push('submit_status = ?');
      params.push(REVIEW_STATUS.PENDING);
      updates.push('updated_at = ?');
      params.push(nowStr());
      params.push(approvalId);

      db.prepare(`UPDATE ${TABLE} SET ${updates.join(', ')} WHERE approval_id = ?`).run(...params);
      writeAuditLog(approvalId, user, `更新${MODULE_NAME}`, MODULE_NAME, '', approval.status, approval.status, ip);
    });
    tx();
    return c.json({ code: 0, message: '更新成功' });
  } catch (e: any) {
    return c.json({ code: 500, message: e.message || '更新失败' }, 500);
  }
});

app.post('/:approvalId/submit', requireRole(ROLES.REGISTRAR), async (c: AuthContext) => {
  const user = c.user!;
  const approvalId = Number(c.req.param('approvalId'));
  const ip = getIpAddress(c);

  const approval = getApproval(approvalId);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (!requireOwnership(approval, user)) return c.json({ code: 403, message: '无权操作' }, 403);

  const existing = getModuleRow(approvalId);
  if (!existing) return c.json({ code: 404, message: `${MODULE_NAME}记录不存在` }, 404);

  if (!existing.layout_drawing || !existing.structure_drawing || !existing.electrical_drawing || !existing.fire_safety_drawing) {
    return c.json({ code: 400, message: '请上传全套图纸（平面图、结构图、电气图、消防图）' }, 400);
  }

  try {
    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE ${TABLE}
        SET submit_status = ?, review_status = ?, submitted_by = ?, submitted_at = ?, updated_at = ?
        WHERE approval_id = ?
      `).run(REVIEW_STATUS.APPROVED, REVIEW_STATUS.APPROVED, user.userId, nowStr(), nowStr(), approvalId);

      writeAuditLog(
        approvalId, user, `提交${MODULE_NAME}`, MODULE_NAME,
        '登记员已提交，自动复核通过（月底集中处理场景）',
        approval.status, approval.status, ip
      );
    });
    tx();
    return c.json({ code: 0, message: '提交成功（月底集中处理，自动通过）' });
  } catch (e: any) {
    return c.json({ code: 500, message: e.message || '提交失败' }, 500);
  }
});

app.post('/:approvalId/review', requireRole(ROLES.SUPERVISOR), async (c: AuthContext) => {
  const user = c.user!;
  const approvalId = Number(c.req.param('approvalId'));
  const { review_status, review_remark, reviewer_suggestion } = await c.req.json();
  const ip = getIpAddress(c);

  if (![REVIEW_STATUS.APPROVED, REVIEW_STATUS.REJECTED].includes(review_status)) {
    return c.json({ code: 400, message: '审核状态无效' }, 400);
  }
  if (review_status === REVIEW_STATUS.REJECTED && !review_remark) {
    return c.json({ code: 400, message: '驳回必须填写原因' }, 400);
  }

  const approval = getApproval(approvalId);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  const existing = getModuleRow(approvalId);

  try {
    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE ${TABLE}
        SET review_status = ?, review_remark = ?, reviewer_suggestion = ?,
            reviewed_by = ?, reviewed_at = ?, updated_at = ?
        WHERE approval_id = ?
      `).run(review_status, review_remark || '', reviewer_suggestion || '', user.userId, nowStr(), nowStr(), approvalId);

      writeAuditLog(
        approvalId, user,
        `${MODULE_NAME}${review_status === REVIEW_STATUS.APPROVED ? '通过' : '驳回'}`,
        MODULE_NAME, review_remark || '',
        existing?.submit_status, review_status, ip
      );
    });
    tx();
    return c.json({ code: 0, message: `审核${review_status === REVIEW_STATUS.APPROVED ? '通过' : '驳回'}成功` });
  } catch (e: any) {
    return c.json({ code: 500, message: e.message || '审核失败' }, 500);
  }
});

export default app;
