import { Hono } from 'hono';
import dayjs from 'dayjs';
import db from '../db/index.js';
import { authMiddleware, requireRole, getCurrentUser } from '../middleware/auth.js';
import {
  STATUS_FLOW, ROLE_MAP, WARNING_LEVEL,
  calcWarningLevel, canTransition, generateApprovalNo
} from '../utils/constants.js';

const app = new Hono();

app.use('*', authMiddleware);

function getFullApproval(id) {
  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return null;
  approval.statusLabel = STATUS_FLOW[approval.status]?.label || approval.status;
  approval.warningLabel = WARNING_LEVEL[approval.warning_level] || approval.warning_level;
  approval.roleName = ROLE_MAP;
  approval.attachments = db.prepare('SELECT * FROM attachments WHERE approval_id = ? ORDER BY id').all(id);
  approval.records = db.prepare(`
    SELECT pr.*, u.real_name as operator_name
    FROM processing_records pr
    LEFT JOIN users u ON pr.operator = u.username
    WHERE pr.approval_id = ?
    ORDER BY pr.id DESC
  `).all(id);
  approval.auditNotes = db.prepare(`
    SELECT an.*, u.real_name as operator_name
    FROM audit_notes an
    LEFT JOIN users u ON an.operator = u.username
    WHERE an.approval_id = ?
    ORDER BY an.id DESC
  `).all(id);
  approval.exceptions = db.prepare('SELECT * FROM exceptions WHERE approval_id = ? ORDER BY id DESC').all(id);
  return approval;
}

app.get('/', (c) => {
  const user = getCurrentUser(c);
  const { status, warning, keyword } = c.req.query();

  let sql = 'SELECT * FROM decoration_approvals WHERE 1=1';
  const params = [];

  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (warning) {
    sql += ' AND warning_level = ?';
    params.push(warning);
  }
  if (keyword) {
    sql += ' AND (approval_no LIKE ? OR applicant_name LIKE ? OR room_no LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  if (user.role === 'registrar') {
    sql += ' AND (created_by = ? OR status = ?)';
    params.push(user.username, 'returned');
  } else if (user.role === 'auditor') {
    sql += ' AND status IN (?, ?, ?, ?)';
    params.push('pending_accept', 'accepted', 'material_approved', 'inspection_confirmed');
  } else if (user.role === 'reviewer') {
    sql += ' AND status IN (?, ?)';
    params.push('reviewing', 'passed');
  }

  sql += ' ORDER BY id DESC';
  const list = db.prepare(sql).all(...params).map(a => ({
    ...a,
    statusLabel: STATUS_FLOW[a.status]?.label || a.status,
    warningLabel: WARNING_LEVEL[a.warning_level] || a.warning_level
  }));

  const stats = {
    pending_accept: list.filter(x => x.status === 'pending_accept').length,
    accepted: list.filter(x => ['accepted', 'material_approved', 'inspection_confirmed'].includes(x.status)).length,
    passed: list.filter(x => x.status === 'passed').length,
    normal: list.filter(x => x.warning_level === 'normal').length,
    warning: list.filter(x => x.warning_level === 'warning').length,
    overdue: list.filter(x => x.warning_level === 'overdue').length
  };

  return c.json({ code: 0, data: { list, stats } });
});

app.get('/:id', (c) => {
  const id = parseInt(c.req.param('id'));
  const approval = getFullApproval(id);
  if (!approval) {
    return c.json({ code: 404, message: '审批单不存在' }, 404);
  }
  return c.json({ code: 0, data: approval });
});

app.post('/', requireRole('registrar'), async (c) => {
  const user = getCurrentUser(c);
  const body = await c.req.json();

  const required = ['applicant_name', 'room_no', 'phone', 'decoration_type', 'start_date', 'end_date'];
  for (const f of required) {
    if (!body[f]) return c.json({ code: 400, message: `缺少必填项：${f}` }, 400);
  }

  const approvalNo = generateApprovalNo();
  const deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');

  const result = db.prepare(`
    INSERT INTO decoration_approvals
    (approval_no, applicant_name, room_no, phone, decoration_type, start_date, end_date, description,
     status, current_handler, deadline, warning_level, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_accept', 'weixiu', ?, 'normal', ?)
  `).run(
    approvalNo, body.applicant_name, body.room_no, body.phone, body.decoration_type,
    body.start_date, body.end_date, body.description || '',
    deadline, user.username
  );

  const id = result.lastInsertRowid;

  db.prepare(`
    INSERT INTO processing_records
    (approval_id, action, operator, operator_role, from_status, to_status, remark, version)
    VALUES (?, 'create', ?, 'registrar', NULL, 'pending_accept', '创建装修审批单', 1)
  `).run(id, user.username);

  if (body.attachments && Array.isArray(body.attachments)) {
    const insAtt = db.prepare('INSERT INTO attachments (approval_id, file_name, file_type, uploaded_by) VALUES (?, ?, ?, ?)');
    for (const att of body.attachments) {
      insAtt.run(id, att.file_name, att.file_type || 'other', user.username);
    }
  }

  return c.json({ code: 0, data: getFullApproval(id), message: '创建成功' });
});

app.post('/:id/transition', async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { to_status, remark, evidence, version } = await c.req.json();

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (version !== undefined && version !== approval.version) {
    return c.json({ code: 409, message: '版本冲突，请刷新后重试', conflict: true }, 409);
  }

  if (!canTransition(approval.status, to_status, user.role)) {
    return c.json({
      code: 403,
      message: `无法从「${STATUS_FLOW[approval.status]?.label}」流转到「${STATUS_FLOW[to_status]?.label}」，当前角色无此权限`,
      currentStatus: approval.status
    }, 403);
  }

  const needsMaterial = ['accepted', 'material_approved'].includes(to_status) ||
    (approval.status === 'pending_accept' && to_status === 'accepted');
  if (needsMaterial && !approval.materials_checked && to_status !== 'returned') {
    return c.json({ code: 400, message: '装修申请材料未审核通过，无法流转，请先完成资料审核或退回补正' }, 400);
  }

  if (to_status === 'inspection_confirmed' && !evidence) {
    return c.json({ code: 400, message: '巡检确认必须上传证据材料' }, 400);
  }

  const checkDeadline = dayjs(approval.deadline);
  if (dayjs().isAfter(checkDeadline) && to_status !== 'returned') {
    db.prepare(`
      INSERT INTO exceptions (approval_id, exception_type, reason, responsible_person)
      VALUES (?, 'timeout', ?, ?)
    `).run(id, `节点超时：${STATUS_FLOW[approval.status]?.label} 逾期处理`, user.username);
  }

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO processing_records
      (approval_id, action, operator, operator_role, from_status, to_status, remark, evidence_provided, version)
      VALUES (?, 'transition', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, user.username, user.role, approval.status, to_status,
      remark || '', evidence ? 1 : 0, approval.version
    );

    let handler = approval.current_handler;
    let materialsChecked = approval.materials_checked;
    let inspectionConfirmed = approval.inspection_confirmed;

    if (to_status === 'material_approved') materialsChecked = 1;
    if (to_status === 'inspection_confirmed') inspectionConfirmed = 1;
    if (to_status === 'reviewing') handler = 'xiangmu';
    if (to_status === 'returned') handler = 'kefu';
    if (to_status === 'passed') handler = null;

    let deadline = approval.deadline;
    if (to_status === 'accepted') deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
    if (to_status === 'material_approved') deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
    if (to_status === 'reviewing') deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');

    const wl = deadline ? calcWarningLevel(deadline) : 'normal';

    db.prepare(`
      UPDATE decoration_approvals
      SET status = ?, current_handler = ?, version = version + 1,
          materials_checked = ?, inspection_confirmed = ?,
          deadline = ?, warning_level = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ? AND version = ?
    `).run(to_status, handler, materialsChecked, inspectionConfirmed, deadline, wl, id, approval.version);
  });

  try {
    tx();
  } catch (e) {
    return c.json({ code: 500, message: '状态更新失败：' + e.message }, 500);
  }

  return c.json({ code: 0, data: getFullApproval(id), message: '状态流转成功' });
});

app.post('/:id/material-check', requireRole('auditor'), async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { passed, reason } = await c.req.json();

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO processing_records
      (approval_id, action, operator, operator_role, from_status, to_status, remark, version)
      VALUES (?, 'material_check', ?, 'auditor', ?, ?, ?, ?)
    `).run(
      id, user.username, approval.status,
      passed ? 'material_approved' : approval.status,
      passed ? '资料审核通过' : `资料审核不通过：${reason || ''}`,
      approval.version
    );

    if (passed) {
      const deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
      const wl = calcWarningLevel(deadline);
      db.prepare(`
        UPDATE decoration_approvals
        SET materials_checked = 1, status = 'material_approved', version = version + 1,
            deadline = ?, warning_level = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(deadline, wl, id);
    } else {
      db.prepare(`
        INSERT INTO exceptions (approval_id, exception_type, reason, responsible_person)
        VALUES (?, 'material_missing', ?, 'kefu')
      `).run(id, reason || '材料不齐全');
      db.prepare(`
        UPDATE decoration_approvals
        SET status = 'returned', current_handler = 'kefu', version = version + 1,
            updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(id);
    }
  });

  try {
    tx();
  } catch (e) {
    return c.json({ code: 500, message: '资料审核失败：' + e.message }, 500);
  }

  return c.json({ code: 0, data: getFullApproval(id), message: passed ? '资料审核通过' : '已退回补正' });
});

app.post('/:id/inspection', requireRole('auditor'), async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { confirmed, reason, evidence } = await c.req.json();

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (confirmed && !evidence) {
    return c.json({ code: 400, message: '巡检确认必须上传证据材料' }, 400);
  }

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO processing_records
      (approval_id, action, operator, operator_role, from_status, to_status, remark, evidence_provided, version)
      VALUES (?, 'inspection', ?, 'auditor', ?, ?, ?, ?, ?)
    `).run(
      id, user.username, approval.status,
      confirmed ? 'reviewing' : approval.status,
      confirmed ? '巡检确认通过，提交复核' : `巡检不通过：${reason || ''}`,
      confirmed ? 1 : 0, approval.version
    );

    if (confirmed) {
      const deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
      const wl = calcWarningLevel(deadline);
      db.prepare(`
        UPDATE decoration_approvals
        SET inspection_confirmed = 1, status = 'reviewing', current_handler = 'xiangmu',
            version = version + 1, deadline = ?, warning_level = ?,
            updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(deadline, wl, id);
    } else {
      db.prepare(`
        INSERT INTO exceptions (approval_id, exception_type, reason, responsible_person)
        VALUES (?, 'inspection_failed', ?, 'kefu')
      `).run(id, reason || '巡检发现问题');
    }
  });

  try {
    tx();
  } catch (e) {
    return c.json({ code: 500, message: '巡检处理失败：' + e.message }, 500);
  }

  return c.json({ code: 0, data: getFullApproval(id), message: confirmed ? '巡检确认通过' : '已记录巡检问题' });
});

app.post('/:id/return', async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { reason } = await c.req.json();

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (!canTransition(approval.status, 'returned', user.role)) {
    return c.json({ code: 403, message: '当前角色无退回权限' }, 403);
  }

  db.prepare(`
    INSERT INTO processing_records
    (approval_id, action, operator, operator_role, from_status, to_status, remark, version)
    VALUES (?, 'return', ?, ?, ?, 'returned', ?, ?)
  `).run(id, user.username, user.role, approval.status, `退回原因：${reason || ''}`, approval.version);

  db.prepare(`
    INSERT INTO exceptions (approval_id, exception_type, reason, responsible_person)
    VALUES (?, 'returned_correction', ?, 'kefu')
  `).run(id, reason || '需要补正');

  db.prepare(`
    UPDATE decoration_approvals
    SET status = 'returned', current_handler = 'kefu', version = version + 1,
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(id);

  return c.json({ code: 0, data: getFullApproval(id), message: '已退回补正' });
});

app.post('/:id/resubmit', requireRole('registrar'), async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);
  if (approval.status !== 'returned') {
    return c.json({ code: 400, message: '只有退回补正状态才能重新提交' }, 400);
  }

  const tx = db.transaction(() => {
    if (body.attachments && Array.isArray(body.attachments)) {
      const insAtt = db.prepare('INSERT INTO attachments (approval_id, file_name, file_type, uploaded_by) VALUES (?, ?, ?, ?)');
      for (const att of body.attachments) {
        insAtt.run(id, att.file_name, att.file_type || 'other', user.username);
      }
    }

    db.prepare(`
      INSERT INTO processing_records
      (approval_id, action, operator, operator_role, from_status, to_status, remark, version)
      VALUES (?, 'resubmit', ?, 'registrar', 'returned', 'pending_accept', '补正后重新提交', ?)
    `).run(id, user.username, approval.version);

    db.prepare(`
      UPDATE exceptions SET resolved = 1, resolved_at = datetime('now', 'localtime')
      WHERE approval_id = ? AND resolved = 0
    `).run(id);

    const deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
    db.prepare(`
      UPDATE decoration_approvals
      SET status = 'pending_accept', current_handler = 'weixiu', version = version + 1,
          materials_checked = 0, deadline = ?, warning_level = 'normal',
          updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(deadline, id);
  });

  try {
    tx();
  } catch (e) {
    return c.json({ code: 500, message: '重新提交失败：' + e.message }, 500);
  }

  return c.json({ code: 0, data: getFullApproval(id), message: '已重新提交' });
});

app.post('/:id/audit-note', async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { note } = await c.req.json();

  if (!note) return c.json({ code: 400, message: '备注内容不能为空' }, 400);

  db.prepare(`
    INSERT INTO audit_notes (approval_id, note, operator) VALUES (?, ?, ?)
  `).run(id, note, user.username);

  return c.json({ code: 0, message: '备注添加成功' });
});

app.post('/batch-process', async (c) => {
  const user = getCurrentUser(c);
  const { ids, action, to_status, remark, evidence } = await c.req.json();

  if (!Array.isArray(ids) || ids.length === 0) {
    return c.json({ code: 400, message: '请选择要处理的审批单' }, 400);
  }

  const results = [];

  for (const id of ids) {
    try {
      const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
      if (!approval) {
        results.push({ id, success: false, message: '审批单不存在' });
        continue;
      }

      if (!canTransition(approval.status, to_status, user.role)) {
        results.push({
          id, approval_no: approval.approval_no, success: false,
          message: `状态「${STATUS_FLOW[approval.status]?.label}」无法流转到「${STATUS_FLOW[to_status]?.label}」，角色权限不足`
        });
        continue;
      }

      const needsMaterial = ['accepted', 'material_approved'].includes(to_status);
      if (needsMaterial && !approval.materials_checked && to_status !== 'returned') {
        results.push({
          id, approval_no: approval.approval_no, success: false,
          message: '装修申请材料未审核通过，无法流转'
        });
        continue;
      }

      if (to_status === 'inspection_confirmed' && !evidence) {
        results.push({
          id, approval_no: approval.approval_no, success: false,
          message: '巡检确认必须提供证据材料'
        });
        continue;
      }

      if (dayjs().isAfter(dayjs(approval.deadline)) && to_status !== 'returned') {
        db.prepare(`
          INSERT INTO exceptions (approval_id, exception_type, reason, responsible_person)
          VALUES (?, 'timeout', ?, ?)
        `).run(id, `批量处理时发现节点超时：${STATUS_FLOW[approval.status]?.label}`, user.username);
      }

      db.prepare(`
        INSERT INTO processing_records
        (approval_id, action, operator, operator_role, from_status, to_status, remark, evidence_provided, version)
        VALUES (?, 'batch_transition', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, user.username, user.role, approval.status, to_status,
        `[批量处理]${remark || ''}`, evidence ? 1 : 0, approval.version
      );

      let handler = approval.current_handler;
      let materialsChecked = approval.materials_checked;
      let inspectionConfirmed = approval.inspection_confirmed;
      if (to_status === 'material_approved') materialsChecked = 1;
      if (to_status === 'inspection_confirmed') inspectionConfirmed = 1;
      if (to_status === 'reviewing') handler = 'xiangmu';
      if (to_status === 'returned') handler = 'kefu';
      if (to_status === 'passed') handler = null;

      const deadline = ['accepted', 'material_approved', 'reviewing'].includes(to_status)
        ? dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss')
        : approval.deadline;
      const wl = calcWarningLevel(deadline);

      db.prepare(`
        UPDATE decoration_approvals
        SET status = ?, current_handler = ?, version = version + 1,
            materials_checked = ?, inspection_confirmed = ?,
            deadline = ?, warning_level = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(to_status, handler, materialsChecked, inspectionConfirmed, deadline, wl, id);

      results.push({
        id, approval_no: approval.approval_no, success: true,
        message: `成功流转至「${STATUS_FLOW[to_status]?.label}」`
      });
    } catch (e) {
      results.push({ id, success: false, message: '处理异常：' + e.message });
    }
  }

  const successCount = results.filter(r => r.success).length;
  return c.json({
    code: 0,
    data: {
      total: ids.length,
      successCount,
      failCount: ids.length - successCount,
      results
    },
    message: `批量处理完成：成功 ${successCount} 条，失败 ${ids.length - successCount} 条`
  });
});

app.get('/warnings/list', (c) => {
  const now = dayjs();
  const all = db.prepare(`
    SELECT da.*, u.real_name as creator_name
    FROM decoration_approvals da
    LEFT JOIN users u ON da.created_by = u.username
    WHERE da.status NOT IN ('passed')
    ORDER BY CASE da.warning_level
      WHEN 'overdue' THEN 1
      WHEN 'warning' THEN 2
      ELSE 3
    END, da.deadline ASC
  `).all();

  return c.json({
    code: 0,
    data: {
      normal: all.filter(x => x.warning_level === 'normal').map(x => ({
        ...x, statusLabel: STATUS_FLOW[x.status]?.label
      })),
      warning: all.filter(x => x.warning_level === 'warning').map(x => ({
        ...x, statusLabel: STATUS_FLOW[x.status]?.label
      })),
      overdue: all.filter(x => x.warning_level === 'overdue').map(x => ({
        ...x, statusLabel: STATUS_FLOW[x.status]?.label
      }))
    }
  });
});

export default app;
