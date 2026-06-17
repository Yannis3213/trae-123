const Router = require('koa-router');
const { db } = require('../db');
const { authMiddleware, roleMiddleware, STATUS_NAMES } = require('../auth');

const router = new Router({ prefix: '/api/payments' });

router.get('/', authMiddleware, async (ctx) => {
  const { status, keyword, page = 1, pageSize = 10 } = ctx.query;
  let where = [];
  let params = [];

  if (status && status !== 'all') {
    where.push('p.status = ?');
    params.push(status);
  }
  if (keyword) {
    where.push('(p.payment_no LIKE ? OR s.settlement_no LIKE ? OR s.carrier LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM payment_applications p LEFT JOIN freight_settlements s ON p.settlement_id = s.id ${whereSql}`).get(...params).cnt;

  const offset = (page - 1) * pageSize;
  const list = db.prepare(`
    SELECT p.*, s.settlement_no, s.carrier, s.total_amount, s.status as settlement_status,
      r.reconciliation_no, r.status as reconciliation_status,
      u1.name as applier_name, u2.name as archiver_name
    FROM payment_applications p
    LEFT JOIN freight_settlements s ON p.settlement_id = s.id
    LEFT JOIN reconciliations r ON p.reconciliation_id = r.id
    LEFT JOIN users u1 ON p.applied_by = u1.id
    LEFT JOIN users u2 ON p.archived_by = u2.id
    ${whereSql}
    ORDER BY p.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(pageSize), offset);

  list.forEach(item => {
    item.status_name = STATUS_NAMES[item.status] || item.status;
    item.settlement_status_name = STATUS_NAMES[item.settlement_status] || item.settlement_status;
    item.reconciliation_status_name = item.reconciliation_status ? (STATUS_NAMES[item.reconciliation_status] || item.reconciliation_status) : '';
  });

  ctx.body = { list, total, page: Number(page), pageSize: Number(pageSize) };
});

router.get('/:id', authMiddleware, async (ctx) => {
  const payment = db.prepare(`
    SELECT p.*, s.settlement_no, s.carrier, s.total_amount, s.status as settlement_status,
      r.reconciliation_no, r.status as reconciliation_status,
      u1.name as applier_name, u2.name as archiver_name
    FROM payment_applications p
    LEFT JOIN freight_settlements s ON p.settlement_id = s.id
    LEFT JOIN reconciliations r ON p.reconciliation_id = r.id
    LEFT JOIN users u1 ON p.applied_by = u1.id
    LEFT JOIN users u2 ON p.archived_by = u2.id
    WHERE p.id = ?
  `).get(ctx.params.id);

  if (!payment) {
    ctx.status = 404;
    ctx.body = { error: '付款申请单不存在' };
    return;
  }

  payment.status_name = STATUS_NAMES[payment.status] || payment.status;
  payment.settlement_status_name = STATUS_NAMES[payment.settlement_status] || payment.settlement_status;
  payment.reconciliation_status_name = payment.reconciliation_status ? (STATUS_NAMES[payment.reconciliation_status] || payment.reconciliation_status) : '';

  ctx.body = payment;
});

router.post('/:id/audit', authMiddleware, roleMiddleware('operations_manager', 'admin'), async (ctx) => {
  const { evidence, version } = ctx.request.body;
  const user = ctx.state.user;

  const payment = db.prepare('SELECT * FROM payment_applications WHERE id = ?').get(ctx.params.id);
  if (!payment) {
    ctx.status = 404;
    ctx.body = { error: '付款申请单不存在', error_type: 'not_found' };
    return;
  }

  if (payment.status !== 'pending_audit') {
    ctx.status = 400;
    ctx.body = { error: '状态冲突：只有待审核状态可以审核', error_type: 'status_conflict' };
    return;
  }

  if (payment.version !== version) {
    ctx.status = 409;
    ctx.body = { error: '版本冲突：请刷新后重试', error_type: 'version_conflict' };
    return;
  }

  const newVersion = payment.version + 1;
  db.prepare(`
    UPDATE payment_applications
    SET status = 'audited', evidence = COALESCE(?, evidence), applied_by = ?, applied_at = CURRENT_TIMESTAMP, version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(evidence || null, user.id, newVersion, ctx.params.id);

  db.prepare(`
    INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status)
    VALUES (?, 'audit', ?, ?, '付款申请审核通过', ?, 'audited')
  `).run(payment.settlement_id, user.id, user.name, payment.status);

  ctx.body = { success: true, version: newVersion };
});

router.post('/:id/archive', authMiddleware, roleMiddleware('operations_manager', 'admin'), async (ctx) => {
  const { version } = ctx.request.body;
  const user = ctx.state.user;

  const payment = db.prepare('SELECT * FROM payment_applications WHERE id = ?').get(ctx.params.id);
  if (!payment) {
    ctx.status = 404;
    ctx.body = { error: '付款申请单不存在', error_type: 'not_found' };
    return;
  }

  if (payment.status !== 'audited') {
    ctx.status = 400;
    ctx.body = { error: '状态冲突：只有审核通过状态可以归档', error_type: 'status_conflict' };
    return;
  }

  if (payment.version !== version) {
    ctx.status = 409;
    ctx.body = { error: '版本冲突：请刷新后重试', error_type: 'version_conflict' };
    return;
  }

  const newVersion = payment.version + 1;
  db.prepare(`
    UPDATE payment_applications
    SET status = 'archived', archived_by = ?, archived_at = CURRENT_TIMESTAMP, version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(user.id, newVersion, ctx.params.id);

  db.prepare(`
    INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status)
    VALUES (?, 'archive', ?, ?, '付款申请归档', ?, 'archived')
  `).run(payment.settlement_id, user.id, user.name, payment.status);

  ctx.body = { success: true, version: newVersion };
});

module.exports = router;
