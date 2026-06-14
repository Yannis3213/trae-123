import { Hono } from 'hono';
import dayjs from 'dayjs';
import db from '../db/index.js';
import { authMiddleware, requireRole, getCurrentUser } from '../middleware/auth.js';
import {
  STATUS_FLOW, ROLE_MAP, WARNING_LEVEL, ROLE_NAME,
  calcWarningLevel, canTransition, generateApprovalNo
} from '../utils/constants.js';

const app = new Hono();
app.use('*', authMiddleware);

function getRealName(username) {
  if (!username) return '';
  const u = db.prepare('SELECT real_name FROM users WHERE username = ?').get(username);
  return u ? u.real_name : username;
}

function countMaterialAttachments(approvalId) {
  return db.prepare(
    "SELECT COUNT(*) as cnt FROM attachments WHERE approval_id = ? AND category = 'material'"
  ).get(approvalId).cnt;
}

function countInspectionEvidence(approvalId) {
  return db.prepare(
    'SELECT COUNT(*) as cnt FROM attachments WHERE approval_id = ? AND category = ? AND is_evidence = 1'
  ).get(approvalId, 'inspection').cnt;
}

function buildCorrectionTip(approval, failureReason) {
  const parts = [];
  if (failureReason === 'material_missing') {
    parts.push(`需要客服管家 ${getRealName(approval.created_by) || approval.created_by} 补正装修申请材料（平面图纸、施工方案、业主身份证、装修承诺书）后再流转`);
  }
  if (failureReason === 'inspection_evidence_missing') {
    parts.push(`需要装修审批审核主管 ${getRealName(approval.current_handler) || approval.current_handler} 上传现场巡检确认证据（照片、视频、巡检记录）后再流转`);
  }
  if (failureReason === 'deadline_overdue') {
    parts.push(`节点已逾期，当前责任人：${getRealName(approval.current_handler) || approval.current_handler}（${ROLE_NAME[approval.current_handler === 'weixiu' ? 'auditor' : approval.current_handler === 'xiangmu' ? 'reviewer' : 'registrar'] || ''}）`);
  }
  if (failureReason === 'wrong_handler') {
    parts.push(`当前处理人：${getRealName(approval.current_handler) || approval.current_handler}，需等待该用户操作后再流转`);
  }
  return parts.join('；');
}

function getFullApproval(id) {
  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return null;

  approval.statusLabel = STATUS_FLOW[approval.status]?.label || approval.status;
  approval.warningLabel = WARNING_LEVEL[approval.warning_level] || approval.warning_level;
  approval.handlerName = approval.current_handler ? getRealName(approval.current_handler) : '';
  approval.creatorName = getRealName(approval.created_by);

  approval.materialCount = countMaterialAttachments(id);
  approval.evidenceCount = countInspectionEvidence(id);

  approval.attachments = db.prepare(`
    SELECT *, (SELECT real_name FROM users WHERE username = uploaded_by) as uploader_name
    FROM attachments WHERE approval_id = ? ORDER BY id
  `).all(id);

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

  approval.exceptions = db.prepare(`
    SELECT e.*,
      (SELECT real_name FROM users WHERE username = e.responsible_person) as responsible_name,
      (SELECT real_name FROM users WHERE username = e.resolved_by) as resolver_name
    FROM exceptions e
    WHERE e.approval_id = ?
    ORDER BY e.id DESC
  `).all(id);

  approval.corrections = db.prepare(`
    SELECT cr.*, (SELECT real_name FROM users WHERE username = cr.operator) as operator_name
    FROM correction_records cr
    WHERE cr.approval_id = ?
    ORDER BY cr.id DESC
  `).all(id);

  return approval;
}

function validateTransition(user, approval, options) {
  const {
    to_status, evidence = false, evidence_files = [],
    skipDeadlineCheck = false, require_handler_match = true,
    expected_version = undefined, require_version = true
  } = options;

  if (require_version && (expected_version === undefined || expected_version === null || expected_version === '')) {
    return {
      ok: false, code: 400,
      message: `缺少必要参数 version，当前单据最新版本为 V${approval.version}，请携带 version 后重试。原值保留。`,
      serverVersion: approval.version,
      originalStatus: approval.status,
      tip: `请刷新页面获取最新数据后携带 version=V${approval.version} 再操作`
    };
  }

  if (expected_version !== undefined && expected_version !== null && expected_version !== '' && Number(expected_version) !== approval.version) {
    return {
      ok: false, code: 409, conflict: true,
      message: `版本冲突：客户端版本 V${expected_version}，服务端最新版本 V${approval.version}，请刷新后重试。原值保留不变。`,
      serverVersion: approval.version,
      originalStatus: approval.status,
      tip: '请刷新页面获取最新数据后再操作'
    };
  }

  if (!canTransition(approval.status, to_status, user.role)) {
    const flowEntry = STATUS_FLOW[approval.status];
    const allowedList = flowEntry?.next ? Object.entries(flowEntry.next).filter(([_, roles]) => roles.includes(user.role)).map(([s]) => STATUS_FLOW[s]?.label).filter(Boolean).join('、') : '无';
    return {
      ok: false, code: 403,
      message: `无法从「${STATUS_FLOW[approval.status]?.label}」流转到「${STATUS_FLOW[to_status]?.label || to_status}」，当前角色「${ROLE_NAME[user.role]}」无此权限。该角色从此状态可流转的目标：${allowedList || '无'}。原值保留。`,
      originalStatus: approval.status,
      tip: `请切换为正确角色后再操作，或联系处理人 ${getRealName(approval.current_handler) || approval.current_handler}`
    };
  }

  if (require_handler_match && approval.current_handler && approval.current_handler !== user.username && to_status !== 'returned' && user.role !== 'reviewer') {
    return {
      ok: false, code: 403,
      message: `当前处理人是「${getRealName(approval.current_handler)}(${approval.current_handler})」，您（${getRealName(user.username)}）不是该节点的处理人，无法越权操作。原值保留。`,
      originalStatus: approval.status,
      tip: buildCorrectionTip(approval, 'wrong_handler')
    };
  }

  // 逾期节点优先拦截（在材料、巡检等校验之前）—— 逾期是更严重的问题，需先处理责任人
  let overdue_responsible = null;
  if (!skipDeadlineCheck && approval.deadline && dayjs().isAfter(dayjs(approval.deadline)) && to_status !== 'returned' && to_status !== 'passed') {
    overdue_responsible = approval.current_handler || approval.created_by;
    const overdueDays = Math.max(1, dayjs().diff(dayjs(approval.deadline), 'day'));
    const respRole = overdue_responsible === 'weixiu' ? 'auditor' : overdue_responsible === 'xiangmu' ? 'reviewer' : 'registrar';
    return {
      ok: false, code: 400,
      message: `当前节点「${STATUS_FLOW[approval.status]?.label}」已逾期 ${overdueDays} 天（截止 ${approval.deadline}），流转已被拦截，请先处理逾期责任人后再推进。原值保留。`,
      originalStatus: approval.status,
      tip: buildCorrectionTip(approval, 'deadline_overdue'),
      overdue: true,
      overdueDays,
      overdueResponsible: overdue_responsible,
      overdueResponsibleName: getRealName(overdue_responsible),
      overdueResponsibleRole: respRole
    };
  }

  const statusRequiresMaterial = ['material_approved', 'inspection_confirmed', 'reviewing', 'passed'].includes(to_status) ||
    (to_status === 'accepted' && ['accepted', 'material_approved'].includes(approval.status));
  if (statusRequiresMaterial && to_status !== 'returned') {
    const matCount = countMaterialAttachments(approval.id);
    if (!approval.materials_checked && matCount < 3) {
      return {
        ok: false, code: 400,
        message: `装修申请材料未审核通过，当前材料附件 ${matCount} 个（要求≥3），materials_checked=${approval.materials_checked}。无法流转。原值保留。`,
        originalStatus: approval.status,
        tip: buildCorrectionTip(approval, 'material_missing')
      };
    }
  }

  if ((to_status === 'inspection_confirmed') || (to_status === 'reviewing' && ['material_approved', 'inspection_confirmed'].includes(approval.status))) {
    const evCount = countInspectionEvidence(approval.id) + (evidence ? 1 : 0) + (Array.isArray(evidence_files) ? evidence_files.length : 0);
    if (!approval.inspection_confirmed && evCount < 1) {
      return {
        ok: false, code: 400,
        message: '巡检确认必须上传证据材料（现场照片、视频或巡检记录等）。原值保留。',
        originalStatus: approval.status,
        tip: buildCorrectionTip(approval, 'inspection_evidence_missing')
      };
    }
  }

  return { ok: true, overdue_responsible };
}

function applyTransition(user, approval, options) {
  const {
    to_status, action = 'transition', remark = '',
    evidence = false, evidence_files = [],
    new_attachments = [],
    correctionContent = null, correctionType = null
  } = options;

  const tx = db.transaction(() => {
    if (Array.isArray(new_attachments) && new_attachments.length) {
      const insAtt = db.prepare(`
        INSERT INTO attachments (approval_id, file_name, file_type, category, is_evidence, uploaded_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const att of new_attachments) {
        insAtt.run(approval.id, att.file_name, att.file_type || 'other', att.category || 'material', att.is_evidence ? 1 : 0, user.username);
      }
    }
    if (Array.isArray(evidence_files) && evidence_files.length) {
      const insAtt = db.prepare(`
        INSERT INTO attachments (approval_id, file_name, file_type, category, is_evidence, uploaded_by)
        VALUES (?, ?, ?, 'inspection', 1, ?)
      `);
      for (const att of evidence_files) {
        insAtt.run(approval.id, att.file_name, att.file_type || 'jpg', user.username);
      }
    }

    db.prepare(`
      INSERT INTO processing_records
      (approval_id, action, operator, operator_role, from_status, to_status,
       from_version, to_version, remark, evidence_required, evidence_provided, exception_resolved, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      approval.id, action, user.username, user.role,
      approval.status, to_status,
      approval.version, approval.version + 1,
      remark,
      (to_status === 'inspection_confirmed' || to_status === 'reviewing') ? 1 : 0,
      evidence ? 1 : 0,
      to_status === 'passed' ? 1 : (to_status === 'resubmit' || action === 'resubmit' ? 1 : 0),
      approval.version
    );

    if (correctionContent) {
      const relatedException = db.prepare(
        "SELECT id FROM exceptions WHERE approval_id = ? AND resolved = 0 ORDER BY id DESC LIMIT 1"
      ).get(approval.id);
      db.prepare(`
        INSERT INTO correction_records
        (approval_id, exception_id, correction_type, correction_content, attachments_json,
         operator, operator_role, before_status, after_status, version, from_version, to_version)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        approval.id,
        relatedException?.id || null,
        correctionType || (to_status === 'pending_accept' ? 'material_correction' : 'general_correction'),
        correctionContent,
        (new_attachments && new_attachments.length) ? JSON.stringify(new_attachments) : null,
        user.username, user.role,
        approval.status, to_status,
        approval.version, approval.version, approval.version + 1
      );
    }

    if (approval.deadline && dayjs().isAfter(dayjs(approval.deadline)) && to_status !== 'returned' && to_status !== 'passed') {
      const resp = approval.current_handler || approval.created_by;
      const respRole = resp === 'weixiu' ? 'auditor' : resp === 'xiangmu' ? 'reviewer' : 'registrar';
      const overdueDays = Math.max(1, dayjs().diff(dayjs(approval.deadline), 'day'));
      db.prepare(`
        INSERT INTO exceptions
        (approval_id, exception_type, reason, responsible_person, responsible_role, from_status, to_status,
         failure_tip, result, version, from_version, to_version)
        VALUES (?, 'timeout', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        approval.id,
        `节点超时：「${STATUS_FLOW[approval.status]?.label}」逾期 ${overdueDays} 天`,
        resp, respRole, approval.status, to_status,
        buildCorrectionTip(approval, 'deadline_overdue'),
        `逾期拦截：${STATUS_FLOW[approval.status]?.label} → ${STATUS_FLOW[to_status]?.label} 被拦截`,
        approval.version, approval.version, approval.version + 1
      );
    }

    let handler = approval.current_handler;
    let materialsChecked = approval.materials_checked;
    let inspectionConfirmed = approval.inspection_confirmed;
    if (to_status === 'material_approved') materialsChecked = 1;
    if (to_status === 'inspection_confirmed' || to_status === 'reviewing') {
      inspectionConfirmed = (approval.inspection_confirmed || evidence || (Array.isArray(evidence_files) && evidence_files.length)) ? 1 : inspectionConfirmed;
    }
    if (to_status === 'reviewing') handler = 'xiangmu';
    if (to_status === 'returned') handler = approval.created_by || 'kefu';
    if (to_status === 'passed') handler = null;
    if (to_status === 'accepted') handler = 'weixiu';
    if (to_status === 'material_approved') handler = 'weixiu';
    if (to_status === 'inspection_confirmed') handler = 'weixiu';
    if (to_status === 'pending_accept') handler = 'weixiu';

    let deadline = approval.deadline;
    if (to_status === 'accepted') deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
    if (to_status === 'material_approved') deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
    if (to_status === 'inspection_confirmed') deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
    if (to_status === 'reviewing') deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');
    if (to_status === 'passed' || to_status === 'returned') deadline = null;

    const wl = deadline ? calcWarningLevel(deadline) : 'normal';

    const updateResult = db.prepare(`
      UPDATE decoration_approvals
      SET status = ?, current_handler = ?, version = version + 1,
          materials_checked = ?, inspection_confirmed = ?,
          deadline = ?, warning_level = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ? AND version = ?
    `).run(to_status, handler, materialsChecked, inspectionConfirmed, deadline, wl, approval.id, approval.version);

    if (updateResult.changes !== 1) {
      throw new Error(`乐观锁更新失败，预期版本 ${approval.version}，请刷新后重试`);
    }

    if (to_status === 'returned') {
      const resp = approval.created_by || 'kefu';
      const respRole = 'registrar';
      db.prepare(`
        INSERT INTO exceptions
        (approval_id, exception_type, reason, responsible_person, responsible_role, from_status, to_status,
         failure_tip, result, version, from_version, to_version)
        VALUES (?, 'returned_correction', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        approval.id,
        remark && remark.length > 3 ? remark.replace(/^退回原因[:：]/, '') : '资料或现场不满足要求，请补正后重新提交',
        resp, respRole, approval.status, 'returned',
        buildCorrectionTip(approval, 'material_missing'),
        `退回流转：${STATUS_FLOW[approval.status]?.label} → 退回补正，等待补正后重新提交`,
        approval.version, approval.version, approval.version + 1
      );
    }
  });

  tx();
  return getFullApproval(approval.id);
}

app.get('/', (c) => {
  const user = getCurrentUser(c);
  const { status, warning, keyword } = c.req.query();

  let sql = 'SELECT * FROM decoration_approvals WHERE 1=1';
  const params = [];

  if (status) { sql += ' AND status = ?'; params.push(status); }
  if (warning) { sql += ' AND warning_level = ?'; params.push(warning); }
  if (keyword) {
    sql += ' AND (approval_no LIKE ? OR applicant_name LIKE ? OR room_no LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  if (user.role === 'registrar') {
    sql += ' AND (created_by = ? OR status = ? OR current_handler = ?)';
    params.push(user.username, 'returned', user.username);
  } else if (user.role === 'auditor') {
    sql += " AND status IN ('pending_accept','accepted','material_approved','inspection_confirmed')";
  } else if (user.role === 'reviewer') {
    sql += " AND status IN ('reviewing','passed','pending_accept','accepted','material_approved','inspection_confirmed','returned')";
  }

  sql += ' ORDER BY CASE warning_level WHEN \'overdue\' THEN 1 WHEN \'warning\' THEN 2 ELSE 3 END, id DESC';
  const rows = db.prepare(sql).all(...params);
  const list = rows.map(a => ({
    ...a,
    statusLabel: STATUS_FLOW[a.status]?.label || a.status,
    warningLabel: WARNING_LEVEL[a.warning_level] || a.warning_level,
    handlerName: a.current_handler ? getRealName(a.current_handler) : '',
    creatorName: getRealName(a.created_by)
  }));

  const stats = {
    pending_accept: list.filter(x => x.status === 'pending_accept').length,
    accepted: list.filter(x => ['accepted', 'material_approved', 'inspection_confirmed'].includes(x.status)).length,
    reviewing: list.filter(x => x.status === 'reviewing').length,
    passed: list.filter(x => x.status === 'passed').length,
    returned: list.filter(x => x.status === 'returned').length,
    normal: list.filter(x => x.warning_level === 'normal').length,
    warning: list.filter(x => x.warning_level === 'warning').length,
    overdue: list.filter(x => x.warning_level === 'overdue').length
  };
  stats.total = list.length;

  return c.json({ code: 0, data: { list, stats } });
});

app.get('/:id', (c) => {
  const id = parseInt(c.req.param('id'));
  const approval = getFullApproval(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);
  return c.json({ code: 0, data: approval });
});

app.post('/', requireRole('registrar'), async (c) => {
  const user = getCurrentUser(c);
  const body = await c.req.json();

  const required = ['applicant_name', 'room_no', 'phone', 'decoration_type', 'start_date', 'end_date'];
  for (const f of required) {
    if (!body[f]) return c.json({ code: 400, message: `缺少必填项：${f}` }, 400);
  }

  const approvalNo = body.approval_no || generateApprovalNo();
  const deadline = dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss');

  const tx = db.transaction(() => {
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
      (approval_id, action, operator, operator_role, from_status, to_status,
       from_version, to_version, remark, evidence_required, evidence_provided, exception_resolved, version)
      VALUES (?, 'create', ?, 'registrar', NULL, 'pending_accept', NULL, 1, ?, 0, 0, 0, 1)
    `).run(id, user.username, body.description || '客服管家创建装修审批单');

    if (body.attachments && Array.isArray(body.attachments)) {
      const insAtt = db.prepare(`
        INSERT INTO attachments (approval_id, file_name, file_type, category, is_evidence, uploaded_by)
        VALUES (?, ?, ?, ?, 0, ?)
      `);
      for (const att of body.attachments) {
        insAtt.run(id, att.file_name, att.file_type || 'other', att.category || 'material', user.username);
      }
    }
    return id;
  });

  const id = tx();
  return c.json({ code: 0, data: getFullApproval(id), message: '创建成功' });
});

app.post('/:id/transition', async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();
  const { to_status, remark, evidence, version, evidence_files, new_attachments } = body;

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  const validate = validateTransition(user, approval, {
    to_status,
    evidence: !!evidence,
    evidence_files: evidence_files || [],
    expected_version: version
  });
  if (!validate.ok) {
    return c.json({
      code: validate.code,
      message: validate.message,
      conflict: validate.conflict || false,
      originalStatus: validate.originalStatus,
      originalVersion: approval.version,
      tip: validate.tip
    }, validate.code);
  }

  try {
    const updated = applyTransition(user, approval, {
      to_status, action: 'transition', remark: remark || '',
      evidence: !!evidence, evidence_files, new_attachments
    });
    return c.json({
      code: 0,
      data: updated,
      previousStatus: approval.status,
      previousVersion: approval.version,
      message: `状态流转成功：「${STATUS_FLOW[approval.status]?.label}」→「${STATUS_FLOW[to_status]?.label}」`
    });
  } catch (e) {
    return c.json({
      code: 409, message: '状态更新失败：' + e.message,
      conflict: e.message.includes('乐观锁'),
      originalStatus: approval.status,
      originalVersion: approval.version,
      tip: '请刷新页面获取最新版本后重试'
    }, 409);
  }
});

app.post('/:id/material-check', requireRole('auditor'), async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { passed, reason, version } = await c.req.json();

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在', originalVersion: approval?.version }, 404);

  if (version === undefined || version === null || version === '') {
    return c.json({
      code: 400,
      message: `缺少必要参数 version，当前单据最新版本为 V${approval.version}，请携带 version 后重试。原值保留。`,
      originalStatus: approval.status,
      originalVersion: approval.version,
      tip: `请刷新页面获取最新数据后携带 version=V${approval.version} 再操作`
    }, 400);
  }
  if (Number(version) !== approval.version) {
    return c.json({
      code: 409, conflict: true, originalStatus: approval.status, originalVersion: approval.version,
      message: `版本冲突：客户端版本 V${version}，服务端最新版本 V${approval.version}，请刷新后重试。原值保留不变。`,
      tip: '请刷新页面获取最新数据后再操作'
    }, 409);
  }

  const to_status = passed ? 'material_approved' : 'returned';

  const validate = validateTransition(user, approval, {
    to_status, expected_version: version, skipDeadlineCheck: !passed, require_version: true
  });
  if (!validate.ok) {
    return c.json({
      code: validate.code, message: validate.message,
      conflict: validate.conflict, originalStatus: validate.originalStatus, originalVersion: approval.version, tip: validate.tip
    }, validate.code);
  }

  if (passed && countMaterialAttachments(id) < 3) {
    return c.json({
      code: 400,
      message: `材料附件不足，要求至少 3 个（当前 ${countMaterialAttachments(id)} 个），请让客服管家补齐图纸/方案/身份证/承诺书后再通过。原值保留。`,
      originalStatus: approval.status, originalVersion: approval.version,
      tip: buildCorrectionTip(approval, 'material_missing')
    }, 400);
  }

  try {
    const updated = applyTransition(user, approval, {
      to_status,
      action: 'material_check',
      remark: passed ? `资料审核通过（附件数：${countMaterialAttachments(id)}）` : `资料审核退回：${reason || '材料不齐全/不合格'}`,
      evidence: false
    });
    return c.json({
      code: 0, data: updated,
      previousStatus: approval.status, previousVersion: approval.version,
      message: passed ? '资料审核通过' : `已退回补正：${reason || '材料不齐全/不合格'}`
    });
  } catch (e) {
    return c.json({ code: 409, message: '资料审核失败：' + e.message, originalStatus: approval.status, originalVersion: approval.version }, 409);
  }
});

app.post('/:id/inspection', requireRole('auditor'), async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { confirmed, reason, evidence, evidence_files, version } = await c.req.json();

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (version === undefined || version === null || version === '') {
    return c.json({
      code: 400, originalStatus: approval.status, originalVersion: approval.version,
      message: `缺少必要参数 version，当前单据最新版本为 V${approval.version}，请携带 version 后重试。原值保留。`,
      tip: `请刷新页面获取最新数据后携带 version=V${approval.version} 再操作`
    }, 400);
  }
  if (Number(version) !== approval.version) {
    return c.json({
      code: 409, conflict: true, originalStatus: approval.status, originalVersion: approval.version,
      message: `版本冲突：客户端版本 V${version}，服务端最新版本 V${approval.version}，请刷新后重试。原值保留不变。`,
      tip: '请刷新页面获取最新数据后再操作'
    }, 409);
  }

  if (!approval.materials_checked && countMaterialAttachments(id) < 3) {
    return c.json({
      code: 400, message: '资料审核尚未通过，巡检前需先确认材料完整。原值保留。',
      originalStatus: approval.status, originalVersion: approval.version,
      tip: buildCorrectionTip(approval, 'material_missing')
    }, 400);
  }

  const to_status = confirmed ? 'reviewing' : approval.status;

  const validate = validateTransition(user, approval, {
    to_status,
    evidence: !!evidence || (Array.isArray(evidence_files) && evidence_files.length > 0),
    evidence_files: evidence_files || [],
    expected_version: version, require_version: true
  });
  if (!validate.ok) {
    return c.json({
      code: validate.code, message: validate.message, originalVersion: approval.version,
      conflict: validate.conflict, originalStatus: validate.originalStatus, tip: validate.tip
    }, validate.code);
  }

  if (confirmed && countInspectionEvidence(id) === 0 && !evidence && (!evidence_files || evidence_files.length === 0)) {
    return c.json({
      code: 400, message: '巡检确认必须上传至少 1 份证据（现场照片/视频/巡检记录等）。原值保留。',
      originalStatus: approval.status, originalVersion: approval.version,
      tip: buildCorrectionTip(approval, 'inspection_evidence_missing')
    }, 400);
  }

  try {
    const updated = applyTransition(user, approval, {
      to_status,
      action: 'inspection',
      remark: confirmed
        ? `巡检确认通过，证据数：${countInspectionEvidence(id) + (evidence ? 1 : 0) + (evidence_files?.length || 0)}`
        : `巡检不通过：${reason || '现场存在违规施工或安全隐患'}`,
      evidence: confirmed,
      evidence_files: confirmed ? evidence_files || [] : []
    });

    if (!confirmed) {
      db.prepare(`
        INSERT INTO exceptions
        (approval_id, exception_type, reason, responsible_person, responsible_role, from_status, to_status,
         failure_tip, result, version, from_version, to_version)
        VALUES (?, 'inspection_failed', ?, ?, 'registrar', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        reason || '巡检发现问题，需业主/施工方整改后重新报验',
        approval.created_by, approval.status, approval.status,
        buildCorrectionTip(approval, 'inspection_evidence_missing'),
        `巡检流转：${STATUS_FLOW[approval.status]?.label} → 保持原状态（巡检不通过）`,
        approval.version, approval.version, approval.version + 1
      );
    }

    return c.json({
      code: 0, data: getFullApproval(id),
      previousStatus: approval.status, previousVersion: approval.version,
      message: confirmed ? '巡检确认通过，已提交项目经理复核' : `已记录巡检问题：${reason || ''}`
    });
  } catch (e) {
    return c.json({ code: 409, message: '巡检处理失败：' + e.message, originalStatus: approval.status, originalVersion: approval.version }, 409);
  }
});

app.post('/:id/return', async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { reason, version } = await c.req.json();

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (version === undefined || version === null || version === '') {
    return c.json({
      code: 400, originalStatus: approval.status, originalVersion: approval.version,
      message: `缺少必要参数 version，当前单据最新版本为 V${approval.version}，请携带 version 后重试。原值保留。`,
      tip: `请刷新页面获取最新数据后携带 version=V${approval.version} 再操作`
    }, 400);
  }
  if (Number(version) !== approval.version) {
    return c.json({
      code: 409, conflict: true, originalStatus: approval.status, originalVersion: approval.version,
      message: `版本冲突：客户端版本 V${version}，服务端最新版本 V${approval.version}，请刷新后重试。原值保留不变。`,
      tip: '请刷新页面获取最新数据后再操作'
    }, 409);
  }

  const validate = validateTransition(user, approval, {
    to_status: 'returned', expected_version: version, skipDeadlineCheck: true, require_version: true
  });
  if (!validate.ok) {
    return c.json({
      code: validate.code, message: validate.message, originalVersion: approval.version,
      conflict: validate.conflict, originalStatus: validate.originalStatus, tip: validate.tip
    }, validate.code);
  }

  try {
    const updated = applyTransition(user, approval, {
      to_status: 'returned', action: 'return',
      remark: `退回原因：${reason || '资料/现场不满足要求，需补正'}`,
      evidence: false
    });
    return c.json({
      code: 0, data: updated,
      previousStatus: approval.status, previousVersion: approval.version,
      message: `已退回补正：${getRealName(approval.created_by)}（客服管家）将收到通知`
    });
  } catch (e) {
    return c.json({ code: 409, message: '退回失败：' + e.message, originalStatus: approval.status, originalVersion: approval.version }, 409);
  }
});

app.post('/:id/resubmit', requireRole('registrar'), async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();
  const { attachments, correction_content, correctionContent, version, remark } = body;
  const finalContent = correctionContent || correction_content || remark || '已按退回意见完成补正';

  const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(id);
  if (!approval) return c.json({ code: 404, message: '审批单不存在' }, 404);

  if (version === undefined || version === null || version === '') {
    return c.json({
      code: 400, originalStatus: approval.status, originalVersion: approval.version,
      message: `缺少必要参数 version，当前单据最新版本为 V${approval.version}，请携带 version 后重试。原值保留。`,
      tip: `请刷新页面获取最新数据后携带 version=V${approval.version} 再操作`
    }, 400);
  }
  if (Number(version) !== approval.version) {
    return c.json({
      code: 409, conflict: true, originalStatus: approval.status, originalVersion: approval.version,
      message: `版本冲突：客户端版本 V${version}，服务端最新版本 V${approval.version}，请刷新后重试。原值保留不变。`,
      tip: '请刷新页面获取最新数据后再操作'
    }, 409);
  }
  if (approval.status !== 'returned') {
    return c.json({ code: 400, originalStatus: approval.status, originalVersion: approval.version,
      message: `当前状态「${STATUS_FLOW[approval.status]?.label}」不能重新提交，只有「退回补正」才可操作。原值保留。` }, 400);
  }
  if (approval.current_handler && approval.current_handler !== user.username && approval.created_by !== user.username) {
    return c.json({
      code: 403, originalStatus: approval.status, originalVersion: approval.version,
      message: `补正提交需要发起人（${getRealName(approval.created_by)}）或当前处理人（${getRealName(approval.current_handler)}）操作。原值保留。`
    }, 403);
  }

  try {
    const updated = applyTransition(user, approval, {
      to_status: 'pending_accept', action: 'resubmit',
      remark: `补正后重新提交：${finalContent}`,
      evidence: false,
      new_attachments: attachments || [],
      correctionContent: finalContent,
      correctionType: 'material_correction'
    });

    db.prepare(`
      UPDATE exceptions SET resolved = 1, resolved_by = ?, resolved_at = datetime('now', 'localtime')
      WHERE approval_id = ? AND resolved = 0 AND exception_type IN ('returned_correction','material_missing','status_conflict')
    `).run(user.username, id);

    return c.json({
      code: 0, data: updated,
      previousStatus: 'returned', previousVersion: approval.version,
      message: `补正提交成功，已重新进入待接单队列，版本 V${approval.version} → V${approval.version + 1}`
    });
  } catch (e) {
    return c.json({ code: 409, message: '补正提交失败：' + e.message, originalStatus: approval.status, originalVersion: approval.version }, 409);
  }
});

app.post('/:id/audit-note', async (c) => {
  const user = getCurrentUser(c);
  const id = parseInt(c.req.param('id'));
  const { note } = await c.req.json();

  if (!note || (note.trim && note.trim().length === 0)) {
    return c.json({ code: 400, message: '备注内容不能为空' }, 400);
  }
  const exists = db.prepare('SELECT id FROM decoration_approvals WHERE id = ?').get(id);
  if (!exists) return c.json({ code: 404, message: '审批单不存在' }, 404);

  db.prepare('INSERT INTO audit_notes (approval_id, note, operator) VALUES (?, ?, ?)').run(id, note, user.username);

  return c.json({ code: 0, data: getFullApproval(id), message: '备注添加成功' });
});

function writeBatchFailureException(user, approval, to_status, validate) {
  // 逾期节点优先归类为 timeout
  let failureType;
  if (validate.overdue) {
    failureType = 'timeout';
  } else if (validate.code === 409) {
    failureType = 'status_conflict';
  } else if (validate.code === 403) {
    failureType = 'permission_denied';
  } else if (validate.message?.includes('材料')) {
    failureType = 'material_missing';
  } else if (validate.message?.includes('巡检')) {
    failureType = 'inspection_failed';
  } else if (validate.message?.includes('缺少必要参数')) {
    failureType = 'version_missing';
  } else {
    failureType = 'validation_failed';
  }
  const resp = approval.current_handler || approval.created_by;
  const respRole = resp === 'weixiu' ? 'auditor' : resp === 'xiangmu' ? 'reviewer' : 'registrar';
  db.prepare(`
    INSERT INTO exceptions
    (approval_id, exception_type, reason, responsible_person, responsible_role, from_status, to_status,
     failure_tip, result, version, from_version, to_version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    approval.id,
    failureType,
    validate.message || '批量处理失败',
    resp, respRole, approval.status, to_status,
    validate.tip || buildCorrectionTip(approval, failureType),
    `批量拦截：${STATUS_FLOW[approval.status]?.label || approval.status} → ${STATUS_FLOW[to_status]?.label || to_status} 被拦截，原值保留`,
    approval.version, approval.version, approval.version
  );
  return { failureType, resp, respRole };
}

function getRoleName(role) {
  if (role === 'auditor') return '维修主管';
  if (role === 'reviewer') return '项目经理';
  if (role === 'registrar') return '客服管家';
  return role || '';
}

function writeBatchAuditNote(user, ids, to_status, remark, successCount, failCount, results) {
  if (!ids || ids.length === 0) return;
  const insertAudit = db.prepare('INSERT INTO audit_notes (approval_id, note, operator) VALUES (?, ?, ?)');
  for (const id of ids) {
    const numId = Number(id);
    const item = results.find(r => r.id === numId);
    if (!item) continue;
    const statusTag = item.success
      ? `✅ 成功 ${STATUS_FLOW[to_status]?.label || to_status}（V${item.previousVersion || item.originalVersion}→V${item.newVersion || (item.originalVersion + 1)}）`
      : `❌ 失败 ${item.failureCategory || 'validation'}（原V${item.originalVersion} 保留）`;
    const note = `[批量处理]${remark || ''} | 目标：${STATUS_FLOW[to_status]?.label || to_status} | ${statusTag} | 批量总数=${ids.length} 成功=${successCount} 失败=${failCount} | 操作人：${getRealName(user.username)}(${getRoleName(user.role)})`;
    insertAudit.run(numId, note, user.username);
  }
}

app.post('/batch-process', async (c) => {
  const user = getCurrentUser(c);
  const body = await c.req.json();
  const { ids, to_status, remark, evidence, evidence_files, versions } = body;

  if (!Array.isArray(ids) || ids.length === 0) {
    return c.json({ code: 400, message: '请选择要处理的审批单' }, 400);
  }
  if (!to_status || !STATUS_FLOW[to_status]) {
    return c.json({ code: 400, message: '请指定合法的目标状态' }, 400);
  }

  const versionMap = {};
  if (Array.isArray(versions)) {
    versions.forEach((v, i) => { versionMap[ids[i]] = v; });
  } else if (versions && typeof versions === 'object') {
    Object.assign(versionMap, versions);
  }

  const results = [];
  const targetStatusLabel = STATUS_FLOW[to_status]?.label || to_status;

  for (const id of ids) {
    const numId = Number(id);
    const approval = db.prepare('SELECT * FROM decoration_approvals WHERE id = ?').get(numId);
    if (!approval) {
      results.push({ id: numId, success: false, code: 404, message: '审批单不存在' });
      continue;
    }
    try {
      const expected_version = versionMap[numId];
      const validate = validateTransition(user, approval, {
        to_status,
        evidence: !!evidence,
        evidence_files: evidence_files || [],
        expected_version, require_version: true
      });
      if (!validate.ok) {
        const { failureType } = writeBatchFailureException(user, approval, to_status, validate);
        const respUser = approval.current_handler || approval.created_by;
        const respRole = respUser === 'weixiu' ? 'auditor' : respUser === 'xiangmu' ? 'reviewer' : 'registrar';
        const failureCategoryVal = validate.overdue ? 'timeout'
          : validate.code === 409 ? 'version_conflict'
          : validate.code === 403 ? 'permission'
          : validate.code === 400 ? 'validation' : 'other';
        const resultMsg = `批量拦截：${STATUS_FLOW[approval.status]?.label || approval.status} → ${targetStatusLabel} 被拦截，原值保留`;
        results.push({
          id: numId, approval_no: approval.approval_no, success: false,
          code: validate.code, conflict: !!validate.conflict,
          // 统一回执字段：原状态/原版本/目标状态
          originalStatus: approval.status,
          originalStatusLabel: STATUS_FLOW[approval.status]?.label || approval.status,
          originalVersion: approval.version,
          from_version: approval.version,
          to_version: approval.version,
          targetStatus: to_status,
          targetStatusLabel,
          // 失败原因 + 责任人 + 提示
          message: validate.message,
          failure_tip: validate.tip || buildCorrectionTip(approval, failureType),
          failureCategory: failureCategoryVal,
          result: resultMsg,
          responsible_person: respUser,
          responsible_name: getRealName(respUser),
          responsible_role: respRole,
          responsible_role_name: getRoleName(respRole),
          // 逾期信息
          overdue: !!validate.overdue,
          overdueDays: validate.overdueDays || 0,
          tip: validate.tip
        });
        continue;
      }

      const updated = applyTransition(user, approval, {
        to_status, action: 'batch_transition',
        remark: `[批量处理]${remark || ''}`,
        evidence: !!evidence, evidence_files: evidence_files || []
      });
      const resultMsg = `批量成功：${STATUS_FLOW[approval.status]?.label || approval.status} → ${targetStatusLabel}（版本 V${approval.version}→V${approval.version + 1}）`;
      results.push({
        id: numId, approval_no: approval.approval_no, success: true,
        code: 0,
        // 统一回执字段：原状态/原版本/目标状态
        originalStatus: approval.status,
        originalStatusLabel: STATUS_FLOW[approval.status]?.label || approval.status,
        originalVersion: approval.version,
        from_version: approval.version,
        to_version: approval.version + 1,
        targetStatus: to_status,
        targetStatusLabel,
        previousStatus: approval.status, previousVersion: approval.version,
        previousStatusLabel: STATUS_FLOW[approval.status]?.label || approval.status,
        newStatus: to_status, newVersion: approval.version + 1,
        newStatusLabel: targetStatusLabel,
        // 结果信息
        message: `✅ 成功：「${STATUS_FLOW[approval.status]?.label}」→「${targetStatusLabel}」（版本 V${approval.version}→V${approval.version + 1}）`,
        failure_tip: '',
        result: resultMsg,
        responsible_person: approval.current_handler || approval.created_by,
        responsible_name: getRealName(approval.current_handler || approval.created_by),
        responsible_role: approval.current_handler === 'weixiu' ? 'auditor' : 'registrar',
        responsible_role_name: getRoleName(approval.current_handler === 'weixiu' ? 'auditor' : 'registrar'),
        newHandler: updated.current_handler,
        newHandlerName: updated.handlerName,
        failureCategory: ''
      });
    } catch (e) {
      const respUser = approval.current_handler || approval.created_by;
      const respRole = respUser === 'weixiu' ? 'auditor' : respUser === 'xiangmu' ? 'reviewer' : 'registrar';
      results.push({
        id: numId, approval_no: approval.approval_no, success: false, code: 500,
        originalStatus: approval.status,
        originalStatusLabel: STATUS_FLOW[approval.status]?.label || approval.status,
        originalVersion: approval.version,
        from_version: approval.version,
        to_version: approval.version,
        targetStatus: to_status,
        targetStatusLabel,
        conflict: e.message && e.message.includes('乐观锁'),
        message: `事务异常：${e.message}`,
        failure_tip: '服务端异常，请联系技术支持',
        result: `批量异常：${STATUS_FLOW[approval.status]?.label || approval.status} → ${targetStatusLabel} 事务回滚，原值保留`,
        responsible_person: respUser,
        responsible_name: getRealName(respUser),
        responsible_role: respRole,
        responsible_role_name: getRoleName(respRole),
        failureCategory: 'server_error'
      });
    }
  }

  const successCount = results.filter(r => r.success).length;
  const failCount = ids.length - successCount;
  const versionConflicts = results.filter(r => r.failureCategory === 'version_conflict').length;
  const perms = results.filter(r => r.failureCategory === 'permission').length;
  const validations = results.filter(r => r.failureCategory === 'validation').length;
  const timeouts = results.filter(r => r.failureCategory === 'timeout').length;

  // 写批量操作审计备注
  writeBatchAuditNote(user, ids, to_status, remark, successCount, failCount, results);

  const summary = {
    total: ids.length,
    successCount, failCount,
    versionConflictCount: versionConflicts,
    permissionFailCount: perms,
    validationFailCount: validations,
    timeoutFailCount: timeouts,
    targetStatus: to_status,
    targetStatusLabel,
    results
  };

  const detailMsg = failCount === 0 ? `${successCount} 条全部成功`
    : `成功 ${successCount} 条，失败 ${failCount} 条（逾期 ${timeouts}，版本冲突 ${versionConflicts}，越权 ${perms}，校验未过 ${validations}）`;

  return c.json({
    code: 0,
    data: summary,
    message: `批量处理完成：${detailMsg}`
  });
});

app.get('/warnings/list', (c) => {
  const user = getCurrentUser(c);
  let sql = `
    SELECT da.*, u1.real_name as creator_name, u2.real_name as handler_name
    FROM decoration_approvals da
    LEFT JOIN users u1 ON da.created_by = u1.username
    LEFT JOIN users u2 ON da.current_handler = u2.username
    WHERE da.status NOT IN ('passed')
  `;
  const params = [];
  if (user.role === 'auditor') {
    sql += " AND da.status IN ('pending_accept','accepted','material_approved','inspection_confirmed')";
  } else if (user.role === 'registrar') {
    sql += ' AND (da.created_by = ? OR da.status = ? OR da.current_handler = ?)';
    params.push(user.username, 'returned', user.username);
  }
  sql += ` ORDER BY CASE da.warning_level
    WHEN 'overdue' THEN 1 WHEN 'warning' THEN 2 ELSE 3 END, da.deadline ASC`;
  const all = db.prepare(sql).all(...params).map(x => ({
    ...x,
    statusLabel: STATUS_FLOW[x.status]?.label || x.status,
    warningLabel: WARNING_LEVEL[x.warning_level] || x.warning_level,
    overdueDays: x.deadline && dayjs().isAfter(dayjs(x.deadline))
      ? Math.max(1, dayjs().diff(dayjs(x.deadline), 'day') || Math.ceil(dayjs().diff(dayjs(x.deadline), 'hour')/24))
      : 0,
    remainingHours: x.deadline && !dayjs().isAfter(dayjs(x.deadline))
      ? Math.max(0, dayjs(x.deadline).diff(dayjs(), 'hour'))
      : 0
  }));

  return c.json({
    code: 0,
    data: {
      total: all.length,
      overdue_count: all.filter(x => x.warning_level === 'overdue').length,
      warning_count: all.filter(x => x.warning_level === 'warning').length,
      normal: all.filter(x => x.warning_level === 'normal'),
      warning: all.filter(x => x.warning_level === 'warning'),
      overdue: all.filter(x => x.warning_level === 'overdue')
    }
  });
});

export default app;
