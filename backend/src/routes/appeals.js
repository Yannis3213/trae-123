const express = require('express');
const { query, queryOne, run } = require('../db');
const { authMiddleware, roleMiddleware, addAuditTrail } = require('../middleware/auth');

const router = express.Router();

const APPEAL_STATUS_MAP = {
  submitted: '已提交',
  accepted: '已受理',
  pending_correction: '待补正',
  resubmitted: '已再次提交',
  completed: '已完成',
  rejected: '已驳回',
};

const ROLE_APPEAL_SCOPE = {
  registrar: ['submitted', 'pending_correction', 'resubmitted'],
  supervisor: ['submitted', 'accepted', 'pending_correction', 'resubmitted', 'completed'],
  reviewer: ['submitted', 'accepted', 'pending_correction', 'resubmitted', 'completed'],
  admin: ['submitted', 'accepted', 'pending_correction', 'resubmitted', 'completed', 'rejected'],
};

function getRoleAppealScope(role) {
  return ROLE_APPEAL_SCOPE[role] || ROLE_APPEAL_SCOPE.registrar;
}

function canAccessAppeal(user, appeal) {
  const allowed = getRoleAppealScope(user.role);
  if (!allowed.includes(appeal.status)) return false;
  if (user.role === 'registrar' && appeal.submitter_id !== user.id) return false;
  return true;
}

router.get('/', authMiddleware, (req, res) => {
  const { status, keyword, page = 1, pageSize = 10 } = req.query;

  const userRole = req.user.role;
  const allowedStatuses = getRoleAppealScope(userRole);

  let where = [];
  let params = [];

  where.push(`a.status IN (${allowedStatuses.map(() => '?').join(',')})`);
  params.push(...allowedStatuses);

  if (status) {
    if (!allowedStatuses.includes(status)) {
      return res.status(403).json({ error: '无权查询该状态的申诉' });
    }
    where.push('a.status = ?');
    params.push(status);
  }

  if (userRole === 'registrar') {
    where.push('a.submitter_id = ?');
    params.push(req.user.id);
  }

  if (keyword) {
    where.push('(cp.resident_name LIKE ? OR a.appeal_no LIKE ? OR cp.plan_no LIKE ? OR cp.room_no LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;

  const totalRow = queryOne(`SELECT COUNT(*) as total FROM appeals a JOIN care_plans cp ON a.care_plan_id = cp.id ${whereSql}`, params);
  const total = totalRow ? totalRow.total : 0;

  const statsWhere = [];
  const statsParams = [];
  statsWhere.push(`a.status IN (${allowedStatuses.map(() => '?').join(',')})`);
  statsParams.push(...allowedStatuses);
  if (userRole === 'registrar') {
    statsWhere.push('a.submitter_id = ?');
    statsParams.push(req.user.id);
  }
  if (keyword) {
    statsWhere.push('(cp.resident_name LIKE ? OR a.appeal_no LIKE ? OR cp.plan_no LIKE ? OR cp.room_no LIKE ?)');
    statsParams.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  const statsWhereSql = `FROM appeals a JOIN care_plans cp ON a.care_plan_id = cp.id WHERE ${statsWhere.join(' AND ')}`;
  const statsRaw = query(`SELECT a.status, COUNT(*) as count ${statsWhereSql} GROUP BY a.status`, statsParams);
  const stats = {
    total,
    submitted: 0,
    accepted: 0,
    pending_correction: 0,
    resubmitted: 0,
    completed: 0,
    rejected: 0,
  };
  statsRaw.forEach(s => {
    stats[s.status] = s.count;
  });

  const offset = (page - 1) * pageSize;
  const list = query(
    `SELECT a.*, cp.resident_name, cp.plan_no, cp.status as plan_status,
            cp.fail_reason as plan_fail_reason,
            u.name as submitter_name,
            u2.name as handler_name
     FROM appeals a
     JOIN care_plans cp ON a.care_plan_id = cp.id
     LEFT JOIN users u ON a.submitter_id = u.id
     LEFT JOIN users u2 ON a.handler_id = u2.id
     ${whereSql}
     ORDER BY a.submitted_at DESC
     LIMIT ? OFFSET ?`,
    [...params, Number(pageSize), Number(offset)]
  ).map(item => ({
    ...item,
    status_label: APPEAL_STATUS_MAP[item.status] || item.status,
    plan_status_label: {
      pending_verification: '待核验',
      verifying: '核验中',
      verification_failed: '核验失败',
      verification_completed: '核验完成',
    }[item.plan_status] || item.plan_status,
  }));

  res.json({
    list,
    total,
    page: Number(page),
    pageSize: Number(pageSize),
    stats,
    role_scope: {
      role: userRole,
      allowed_statuses: allowedStatuses,
      allowed_status_labels: allowedStatuses.map(s => APPEAL_STATUS_MAP[s] || s),
    },
  });
});

router.get('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  if (!appeal) {
    return res.status(404).json({ error: '申诉不存在' });
  }

  if (!canAccessAppeal(req.user, appeal)) {
    return res.status(403).json({ error: '无权查看该申诉' });
  }

  const plan = queryOne(
    `SELECT cp.*, u.name as created_name, u2.name as verified_name, u3.name as reviewed_name
     FROM care_plans cp
     LEFT JOIN users u ON cp.created_by = u.id
     LEFT JOIN users u2 ON cp.verified_by = u2.id
     LEFT JOIN users u3 ON cp.reviewed_by = u3.id
     WHERE cp.id = ?`,
    [appeal.care_plan_id]
  );
  if (!plan) {
    return res.status(404).json({ error: '关联的护理计划单不存在' });
  }

  res.json({
    appeal: { ...appeal, status_label: APPEAL_STATUS_MAP[appeal.status] },
    plan: {
      ...plan,
      status_label: {
        pending_verification: '待核验',
        verifying: '核验中',
        verification_failed: '核验失败',
        verification_completed: '核验完成',
      }[plan.status] || plan.status,
    },
  });
});

router.post('/', authMiddleware, roleMiddleware('registrar', 'admin'), (req, res) => {
  const { care_plan_id, appeal_reason } = req.body;

  if (!care_plan_id || !appeal_reason) {
    return res.status(400).json({ error: '请填写申诉信息' });
  }

  const plan = queryOne('SELECT * FROM care_plans WHERE id = ?', [care_plan_id]);
  if (!plan) {
    return res.status(404).json({ error: '护理计划单不存在' });
  }

  if (plan.status !== 'verification_failed') {
    return res.status(400).json({ error: '只有核验失败的护理计划单才能发起申诉' });
  }

  if (req.user.role === 'registrar' && plan.created_by !== req.user.id) {
    return res.status(403).json({ error: '无权对他人创建的护理计划单发起申诉' });
  }

  const existing = queryOne(
    `SELECT id FROM appeals WHERE care_plan_id = ? AND status IN ('submitted','accepted','pending_correction','resubmitted')`,
    [care_plan_id]
  );
  if (existing) {
    return res.status(400).json({ error: '该护理计划单已有进行中的申诉，请先处理完毕' });
  }

  const appealNo = `AP-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

  const info = run(
    `INSERT INTO appeals (
      care_plan_id, appeal_no, status,
      submitter_id, submitter_name, appeal_reason
    ) VALUES (?, ?, 'submitted', ?, ?, ?)`,
    [care_plan_id, appealNo, req.user.id, req.user.name, appeal_reason]
  );

  addAuditTrail(care_plan_id, 'appeal_submit', plan.status, plan.status, req.user, '异常申诉提交', appeal_reason);

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [info.lastInsertRowid]);
  res.status(201).json({ appeal: { ...appeal, status_label: APPEAL_STATUS_MAP[appeal.status] } });
});

router.post('/:id/accept', authMiddleware, roleMiddleware('supervisor', 'reviewer', 'admin'), (req, res) => {
  const { id } = req.params;
  const { remark } = req.body;

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  if (!appeal) {
    return res.status(404).json({ error: '申诉不存在' });
  }
  if (!canAccessAppeal(req.user, appeal)) {
    return res.status(403).json({ error: '无权处理该申诉' });
  }
  if (appeal.status !== 'submitted') {
    return res.status(400).json({ error: '当前状态不支持受理操作' });
  }

  const now = new Date().toISOString();
  run(
    `UPDATE appeals SET status = 'accepted', handler_id = ?, handler_name = ?, handle_remark = ?, handled_at = ?
     WHERE id = ?`,
    [req.user.id, req.user.name, remark || '', now, id]
  );

  addAuditTrail(appeal.care_plan_id, 'appeal_accept', appeal.status, 'accepted', req.user, '申诉受理', remark || '');

  const updated = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  res.json({ appeal: { ...updated, status_label: APPEAL_STATUS_MAP[updated.status] } });
});

router.post('/:id/reject-correction', authMiddleware, roleMiddleware('supervisor', 'reviewer', 'admin'), (req, res) => {
  const { id } = req.params;
  const { handle_remark } = req.body;

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  if (!appeal) {
    return res.status(404).json({ error: '申诉不存在' });
  }
  if (!canAccessAppeal(req.user, appeal)) {
    return res.status(403).json({ error: '无权处理该申诉' });
  }
  if (!['submitted', 'accepted', 'resubmitted'].includes(appeal.status)) {
    return res.status(400).json({ error: '当前状态不支持驳回补正操作' });
  }

  const now = new Date().toISOString();
  run(
    `UPDATE appeals SET status = 'pending_correction', handler_id = ?, handler_name = ?, handle_remark = ?, handled_at = ?
     WHERE id = ?`,
    [req.user.id, req.user.name, handle_remark || '', now, id]
  );

  addAuditTrail(appeal.care_plan_id, 'appeal_reject_correction', appeal.status, 'pending_correction', req.user, '驳回补正', handle_remark || '');

  const updated = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  res.json({ appeal: { ...updated, status_label: APPEAL_STATUS_MAP[updated.status] } });
});

router.post('/:id/resubmit', authMiddleware, roleMiddleware('registrar', 'admin'), (req, res) => {
  const { id } = req.params;
  const { correction_content } = req.body;

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  if (!appeal) {
    return res.status(404).json({ error: '申诉不存在' });
  }
  if (!canAccessAppeal(req.user, appeal)) {
    return res.status(403).json({ error: '无权处理该申诉' });
  }
  if (appeal.status !== 'pending_correction') {
    return res.status(400).json({ error: '当前状态不支持再次提交操作' });
  }
  if (req.user.role === 'registrar' && appeal.submitter_id !== req.user.id) {
    return res.status(403).json({ error: '只有原申诉提交人才能再次提交' });
  }

  const plan = queryOne('SELECT id, status, resident_name, plan_no FROM care_plans WHERE id = ?', [appeal.care_plan_id]);
  if (!plan) {
    return res.status(404).json({ error: '关联的护理计划单不存在' });
  }
  if (plan.status !== 'verification_failed') {
    return res.status(400).json({
      error: `关联护理计划单状态为「${plan.status}」，只有「核验失败」状态才能进行再次提交`,
    });
  }

  const now = new Date().toISOString();
  run(
    `UPDATE appeals SET status = 'resubmitted', correction_content = ?, resubmitted_at = ?
     WHERE id = ?`,
    [correction_content || '', now, id]
  );

  addAuditTrail(appeal.care_plan_id, 'appeal_resubmit', 'pending_correction', 'resubmitted', req.user, '再次提交', correction_content || '');

  const updated = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  res.json({ appeal: { ...updated, status_label: APPEAL_STATUS_MAP[updated.status] } });
});

router.post('/:id/complete', authMiddleware, roleMiddleware('supervisor', 'reviewer', 'admin'), (req, res) => {
  const { id } = req.params;
  const { remark, update_plan, pass } = req.body;

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  if (!appeal) {
    return res.status(404).json({ error: '申诉不存在' });
  }
  if (!canAccessAppeal(req.user, appeal)) {
    return res.status(403).json({ error: '无权处理该申诉' });
  }
  if (!['accepted', 'resubmitted'].includes(appeal.status)) {
    return res.status(400).json({ error: '当前状态不支持完成操作' });
  }

  const plan = queryOne('SELECT * FROM care_plans WHERE id = ?', [appeal.care_plan_id]);
  if (!plan) {
    return res.status(404).json({ error: '关联的护理计划单不存在' });
  }

  if (update_plan && plan.status !== 'verification_failed') {
    return res.status(400).json({
      error: `关联护理计划单状态为「${plan.status}」，只有「核验失败」状态才能同步更新`,
    });
  }

  const now = new Date().toISOString();
  run(
    `UPDATE appeals SET status = 'completed', handler_id = ?, handler_name = ?, handle_remark = ?, handled_at = ?
     WHERE id = ?`,
    [req.user.id, req.user.name, remark || '', now, id]
  );

  if (update_plan) {
    const newStatus = pass ? 'verifying' : 'verification_failed';
    run(
      'UPDATE care_plans SET status = ?, updated_at = ? WHERE id = ?',
      [newStatus, now, appeal.care_plan_id]
    );

    addAuditTrail(
      appeal.care_plan_id,
      'appeal_complete',
      plan.status,
      newStatus,
      req.user,
      '申诉处理完成',
      remark || ''
    );
  } else {
    addAuditTrail(appeal.care_plan_id, 'appeal_complete', null, null, req.user, '申诉处理完成', remark || '');
  }

  const updated = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);
  res.json({ appeal: { ...updated, status_label: APPEAL_STATUS_MAP[updated.status] } });
});

module.exports = { router, getRoleAppealScope, canAccessAppeal, APPEAL_STATUS_MAP, ROLE_APPEAL_SCOPE };
