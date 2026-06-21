const express = require('express');
const { query, queryOne, run } = require('../db');
const { authMiddleware, roleMiddleware, addAuditTrail } = require('../middleware/auth');

const router = express.Router();

const STATUS_MAP = {
  pending_verification: '待核验',
  verifying: '核验中',
  verification_failed: '核验失败',
  verification_completed: '核验完成',
};

router.get('/', authMiddleware, (req, res) => {
  const {
    status,
    keyword,
    nursing_level,
    page = 1,
    pageSize = 10,
  } = req.query;

  let where = [];
  let params = [];

  if (status) {
    where.push('cp.status = ?');
    params.push(status);
  }

  if (keyword) {
    where.push('(cp.resident_name LIKE ? OR cp.plan_no LIKE ? OR cp.room_no LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  if (nursing_level) {
    where.push('cp.nursing_level = ?');
    params.push(nursing_level);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const totalRow = queryOne(`SELECT COUNT(*) as total FROM care_plans cp ${whereSql}`, params);
  const total = totalRow ? totalRow.total : 0;

  const offset = (page - 1) * pageSize;
  const list = query(
    `SELECT cp.*,
           u.name as creator_name,
           uv.name as verifier_name,
           ur.name as reviewer_name
    FROM care_plans cp
    LEFT JOIN users u ON cp.created_by = u.id
    LEFT JOIN users uv ON cp.verified_by = uv.id
    LEFT JOIN users ur ON cp.reviewed_by = ur.id
    ${whereSql}
    ORDER BY cp.created_at DESC
    LIMIT ? OFFSET ?`,
    [...params, Number(pageSize), Number(offset)]
  ).map(item => ({
    ...item,
    status_label: STATUS_MAP[item.status] || item.status,
  }));

  const statsRaw = query('SELECT status, COUNT(*) as count FROM care_plans GROUP BY status');
  const stats = {
    total,
    pending_verification: 0,
    verifying: 0,
    verification_failed: 0,
    verification_completed: 0,
  };
  statsRaw.forEach(s => {
    stats[s.status] = s.count;
  });

  res.json({
    list,
    total,
    page: Number(page),
    pageSize: Number(pageSize),
    stats,
  });
});

router.get('/:id', authMiddleware, (req, res) => {
  const { id } = req.params;

  const plan = queryOne(
    `SELECT cp.*,
           u.name as creator_name,
           uv.name as verifier_name,
           ur.name as reviewer_name
    FROM care_plans cp
    LEFT JOIN users u ON cp.created_by = u.id
    LEFT JOIN users uv ON cp.verified_by = uv.id
    LEFT JOIN users ur ON cp.reviewed_by = ur.id
    WHERE cp.id = ?`,
    [id]
  );

  if (!plan) {
    return res.status(404).json({ error: '护理计划单不存在' });
  }

  const items = query('SELECT * FROM care_plan_items WHERE care_plan_id = ? ORDER BY id', [id]);
  const attachments = query(
    `SELECT a.*, u.name as uploader_name
     FROM attachments a
     LEFT JOIN users u ON a.uploaded_by = u.id
     WHERE a.care_plan_id = ?
     ORDER BY a.uploaded_at DESC`,
    [id]
  );
  const auditTrails = query('SELECT * FROM audit_trails WHERE care_plan_id = ? ORDER BY created_at DESC', [id]);
  const appeals = query('SELECT * FROM appeals WHERE care_plan_id = ? ORDER BY submitted_at DESC', [id]);

  res.json({
    plan: {
      ...plan,
      status_label: STATUS_MAP[plan.status] || plan.status,
    },
    items,
    attachments,
    auditTrails,
    appeals,
  });
});

router.post('/', authMiddleware, roleMiddleware('registrar', 'admin'), (req, res) => {
  const {
    resident_name, resident_gender, resident_age, room_no, bed_no,
    admission_date, admission_assessment_id, nursing_level,
    primary_diagnosis, allergies, items = [],
  } = req.body;

  if (!resident_name) {
    return res.status(400).json({ error: '请输入老人姓名' });
  }

  const planNo = `CP-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

  const info = run(
    `INSERT INTO care_plans (
      plan_no, resident_name, resident_gender, resident_age,
      room_no, bed_no, admission_date, admission_assessment_id,
      nursing_level, primary_diagnosis, allergies, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      planNo, resident_name, resident_gender || '', resident_age || null,
      room_no || '', bed_no || '', admission_date || '', admission_assessment_id || '',
      nursing_level || '', primary_diagnosis || '', allergies || '', req.user.id
    ]
  );

  const planId = info.lastInsertRowid;

  if (items.length > 0) {
    items.forEach(item => {
      run(
        'INSERT INTO care_plan_items (care_plan_id, item_name, item_type, frequency, dosage, notes) VALUES (?, ?, ?, ?, ?, ?)',
        [planId, item.item_name, item.item_type || '', item.frequency || '', item.dosage || '', item.notes || '']
      );
    });
  }

  addAuditTrail(planId, 'create', null, 'pending_verification', req.user, '创单', '护理计划单创建');

  const plan = queryOne('SELECT * FROM care_plans WHERE id = ?', [planId]);
  res.status(201).json({ plan: { ...plan, status_label: STATUS_MAP[plan.status] } });
});

router.post('/:id/verify', authMiddleware, roleMiddleware('supervisor', 'admin'), (req, res) => {
  const { id } = req.params;
  const { pass, fail_reason, item_results = [] } = req.body;

  const plan = queryOne('SELECT * FROM care_plans WHERE id = ?', [id]);
  if (!plan) {
    return res.status(404).json({ error: '护理计划单不存在' });
  }
  if (plan.status !== 'pending_verification' && plan.status !== 'verification_failed') {
    return res.status(400).json({ error: '当前状态不支持核验操作' });
  }

  const now = new Date().toISOString();
  const oldStatus = plan.status;
  const newStatus = pass ? 'verifying' : 'verification_failed';

  run(
    `UPDATE care_plans
     SET status = ?, fail_reason = ?, verified_by = ?, verified_at = ?, updated_at = ?
     WHERE id = ?`,
    [newStatus, pass ? '' : (fail_reason || ''), req.user.id, now, now, id]
  );

  if (item_results.length > 0) {
    item_results.forEach(r => {
      run(
        'UPDATE care_plan_items SET status = ?, fail_reason = ? WHERE id = ?',
        [r.status || 'pending', r.fail_reason || '', r.id]
      );
    });
  }

  addAuditTrail(
    id,
    pass ? 'verify_pass' : 'verify_fail',
    oldStatus,
    newStatus,
    req.user,
    pass ? '核验通过' : (fail_reason || '核验不通过'),
    pass ? '进入复核阶段' : '核验不通过，待补正'
  );

  const updated = queryOne('SELECT * FROM care_plans WHERE id = ?', [id]);
  res.json({ plan: { ...updated, status_label: STATUS_MAP[updated.status] } });
});

router.post('/:id/review', authMiddleware, roleMiddleware('reviewer', 'admin'), (req, res) => {
  const { id } = req.params;
  const { pass, fail_reason } = req.body;

  const plan = queryOne('SELECT * FROM care_plans WHERE id = ?', [id]);
  if (!plan) {
    return res.status(404).json({ error: '护理计划单不存在' });
  }
  if (plan.status !== 'verifying') {
    return res.status(400).json({ error: '当前状态不支持复核操作' });
  }

  const now = new Date().toISOString();
  const oldStatus = plan.status;
  const newStatus = pass ? 'verification_completed' : 'verification_failed';

  run(
    `UPDATE care_plans
     SET status = ?, fail_reason = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ?`,
    [newStatus, pass ? '' : (fail_reason || ''), req.user.id, now, now, id]
  );

  addAuditTrail(
    id,
    pass ? 'review_pass' : 'review_fail',
    oldStatus,
    newStatus,
    req.user,
    pass ? '复核通过' : (fail_reason || '复核不通过'),
    pass ? '已归档' : '复核不通过，退回核验'
  );

  const updated = queryOne('SELECT * FROM care_plans WHERE id = ?', [id]);
  res.json({ plan: { ...updated, status_label: STATUS_MAP[updated.status] } });
});

router.post('/:id/correct', authMiddleware, roleMiddleware('registrar', 'admin'), (req, res) => {
  const { id } = req.params;
  const { items, remark } = req.body;

  const plan = queryOne('SELECT * FROM care_plans WHERE id = ?', [id]);
  if (!plan) {
    return res.status(404).json({ error: '护理计划单不存在' });
  }
  if (plan.status !== 'verification_failed') {
    return res.status(400).json({ error: '当前状态不支持补正操作' });
  }

  if (items && items.length > 0) {
    items.forEach(item => {
      run(
        `UPDATE care_plan_items
         SET item_name = ?, item_type = ?, frequency = ?, dosage = ?, notes = ?, status = 'pending'
         WHERE id = ?`,
        [item.item_name, item.item_type || '', item.frequency || '', item.dosage || '', item.notes || '', item.id]
      );
    });
  }

  const now = new Date().toISOString();
  run(
    `UPDATE care_plans SET status = 'pending_verification', fail_reason = '', updated_at = ?
     WHERE id = ?`,
    [now, id]
  );

  addAuditTrail(id, 'correct', 'verification_failed', 'pending_verification', req.user, remark || '补正完成', '已补正，重新提交核验');

  const updated = queryOne('SELECT * FROM care_plans WHERE id = ?', [id]);
  res.json({ plan: { ...updated, status_label: STATUS_MAP[updated.status] } });
});

router.post('/batch-verify', authMiddleware, roleMiddleware('supervisor', 'admin'), (req, res) => {
  const { ids, pass, fail_reason } = req.body;

  if (!ids || !ids.length) {
    return res.status(400).json({ error: '请选择要操作的护理计划单' });
  }

  const now = new Date().toISOString();
  const newStatus = pass ? 'verifying' : 'verification_failed';
  let count = 0;

  ids.forEach(id => {
    const plan = queryOne('SELECT * FROM care_plans WHERE id = ?', [id]);
    if (plan && (plan.status === 'pending_verification' || plan.status === 'verification_failed')) {
      const info = run(
        `UPDATE care_plans
         SET status = ?, fail_reason = ?, verified_by = ?, verified_at = ?, updated_at = ?
         WHERE id = ?`,
        [newStatus, pass ? '' : (fail_reason || ''), req.user.id, now, now, id]
      );
      if (info.changes > 0) {
        count++;
        addAuditTrail(
          id,
          pass ? 'batch_verify_pass' : 'batch_verify_fail',
          plan.status,
          newStatus,
          req.user,
          pass ? '批量核验通过' : (fail_reason || '批量核验不通过'),
          '批量操作'
        );
      }
    }
  });

  res.json({ success: true, count, message: `成功处理 ${count} 条` });
});

router.get('/:id/audit-trail', authMiddleware, (req, res) => {
  const { id } = req.params;
  const trails = query('SELECT * FROM audit_trails WHERE care_plan_id = ? ORDER BY created_at DESC', [id]);
  res.json({ trails });
});

module.exports = router;
