import db from './db.js';
import { APPROVAL_STATUS, APPROVAL_STATUS_NAMES, REVIEW_STATUS, ROLES, RoleType } from './constants.js';
import type { ApprovalFormRow, AuthenticatedUser, StateTransitionContext, BatchResult } from './types.js';

export const getApprovalById = (id: number): ApprovalFormRow | undefined => {
  return db.prepare('SELECT * FROM approval_forms WHERE id = ?').get(id) as ApprovalFormRow | undefined;
};

export const getApprovalWithCreator = (id: number) => {
  return db.prepare(`
    SELECT a.*, u.name AS creator_name
    FROM approval_forms a
    LEFT JOIN users u ON a.created_by = u.id
    WHERE a.id = ?
  `).get(id);
};

export const getCreatorName = (userId: number): string => {
  const row = db.prepare('SELECT name FROM users WHERE id = ?').get(userId) as { name: string } | undefined;
  return row?.name || '登记员';
};

export const isExpectedStatus = (current: string, expected: string | string[]): boolean => {
  if (Array.isArray(expected)) return expected.includes(current);
  return current === expected;
};

export const checkStateConflict = (current: string, expected: string | string[]): boolean => {
  return !isExpectedStatus(current, expected);
};

export const stateConflictMessage = (current: string, expected: string | string[]): string => {
  const currentName = APPROVAL_STATUS_NAMES[current as keyof typeof APPROVAL_STATUS_NAMES] || current;
  const expectedName = Array.isArray(expected)
    ? expected.map(e => APPROVAL_STATUS_NAMES[e as keyof typeof APPROVAL_STATUS_NAMES] || e).join(' / ')
    : APPROVAL_STATUS_NAMES[expected as keyof typeof APPROVAL_STATUS_NAMES] || expected;
  return `状态冲突：当前为「${currentName}」，仅「${expectedName}」可执行该操作`;
};

export const requireOwnership = (approval: ApprovalFormRow, user: AuthenticatedUser): boolean => {
  if (user.role === ROLES.REGISTRAR && approval.created_by !== user.userId) return false;
  return true;
};

export const checkModulesAllApproved = (approvalId: number): { ok: boolean; failed?: string[] } => {
  const build = db.prepare('SELECT review_status FROM build_applications WHERE approval_id = ?').get(approvalId) as any;
  const drawing = db.prepare('SELECT review_status FROM drawing_reviews WHERE approval_id = ?').get(approvalId) as any;
  const entry = db.prepare('SELECT review_status FROM entry_releases WHERE approval_id = ?').get(approvalId) as any;

  const failed: string[] = [];
  if (!build || build.review_status !== REVIEW_STATUS.APPROVED) failed.push('搭建申请');
  if (!drawing || drawing.review_status !== REVIEW_STATUS.APPROVED) failed.push('图纸审核');
  if (!entry || entry.review_status !== REVIEW_STATUS.APPROVED) failed.push('进场放行');

  return failed.length === 0 ? { ok: true } : { ok: false, failed };
};

export const transitionApprovalState = (ctx: StateTransitionContext): BatchResult => {
  const { approvalId, user, ip, expectedStatus, newStatus, action, remark, updates = {} } = ctx;
  const moduleName = ctx.moduleName || '搭建审批单';

  const existing = getApprovalById(approvalId);
  if (!existing) return { id: approvalId, success: false, message: '审批单不存在' };

  if (expectedStatus !== undefined && checkStateConflict(existing.status, expectedStatus)) {
    return { id: approvalId, success: false, message: stateConflictMessage(existing.status, expectedStatus) };
  }

  if (!requireOwnership(existing, user)) {
    return { id: approvalId, success: false, message: '无权访问该审批单' };
  }

  try {
    const tx = db.transaction(() => {
      const fields: string[] = ['status = ?', 'updated_at = ?'];
      const params: any[] = [newStatus, new Date().toISOString().replace('T', ' ').substring(0, 19)];

      Object.entries(updates).forEach(([k, v]) => {
        if (v !== undefined) {
          fields.push(`${k} = ?`);
          params.push(v);
        }
      });

      params.push(approvalId);
      db.prepare(`UPDATE approval_forms SET ${fields.join(', ')} WHERE id = ?`).run(...params);

      db.prepare(`
        INSERT INTO audit_logs (approval_id, user_id, user_name, user_role, action, module, old_status, new_status, remark, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        approvalId,
        user.userId,
        user.name,
        user.role,
        action,
        moduleName,
        existing.status,
        newStatus,
        remark || '',
        ip
      );
    });
    tx();
    return { id: approvalId, success: true, message: '操作成功' };
  } catch (e: any) {
    return { id: approvalId, success: false, message: e.message || '事务执行失败' };
  }
};

export const softUpdateApproval = (
  approvalId: number,
  patch: Partial<ApprovalFormRow> & Record<string, any>
) => {
  const updates: string[] = [];
  const params: any[] = [];
  Object.entries(patch).forEach(([k, v]) => {
    if (v !== undefined) {
      updates.push(`${k} = ?`);
      params.push(v);
    }
  });
  if (updates.length === 0) return;
  updates.push('updated_at = ?');
  params.push(new Date().toISOString().replace('T', ' ').substring(0, 19));
  params.push(approvalId);
  db.prepare(`UPDATE approval_forms SET ${updates.join(', ')} WHERE id = ?`).run(...params);
};
