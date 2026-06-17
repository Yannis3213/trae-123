const Router = require('koa-router');
const { db } = require('../db');
const { authMiddleware, roleMiddleware, STATUS_NAMES, LOG_TYPE_NAMES } = require('../auth');

const router = new Router({ prefix: '/api/settlements' });

router.get('/', authMiddleware, async (ctx) => {
  const { status, keyword, page = 1, pageSize = 10 } = ctx.query;
  let where = [];
  let params = [];

  if (status && status !== 'all') {
    where.push('s.status = ?');
    params.push(status);
  }
  if (keyword) {
    where.push('(s.settlement_no LIKE ? OR s.carrier LIKE ? OR s.vehicle_no LIKE ? OR s.driver LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw, kw);
  }

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM freight_settlements s ${whereSql}`).get(...params).cnt;

  const offset = (page - 1) * pageSize;
  const list = db.prepare(`
    SELECT s.*, u.name as creator_name,
      r.status as reconciliation_status,
      r.exception_reason as reconciliation_exception,
      p.status as payment_status,
      p.exception_reason as payment_exception
    FROM freight_settlements s
    LEFT JOIN users u ON s.created_by = u.id
    LEFT JOIN (
      SELECT settlement_id, status, exception_reason
      FROM reconciliations r1
      WHERE id = (SELECT MAX(id) FROM reconciliations r2 WHERE r2.settlement_id = r1.settlement_id)
    ) r ON r.settlement_id = s.id
    LEFT JOIN (
      SELECT settlement_id, status, exception_reason
      FROM payment_applications p1
      WHERE id = (SELECT MAX(id) FROM payment_applications p2 WHERE p2.settlement_id = p1.settlement_id)
    ) p ON p.settlement_id = s.id
    ${whereSql}
    ORDER BY s.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(pageSize), offset);

  list.forEach(item => {
    item.status_name = STATUS_NAMES[item.status] || item.status;
    if (item.reconciliation_status) {
      item.reconciliation_status_name = STATUS_NAMES[item.reconciliation_status] || item.reconciliation_status;
    }
    if (item.payment_status) {
      item.payment_status_name = STATUS_NAMES[item.payment_status] || item.payment_status;
    }
  });

  ctx.body = { list, total, page: Number(page), pageSize: Number(pageSize) };
});

router.get('/:id', authMiddleware, async (ctx) => {
  const settlement = db.prepare(`
    SELECT s.*, u.name as creator_name
    FROM freight_settlements s
    LEFT JOIN users u ON s.created_by = u.id
    WHERE s.id = ?
  `).get(ctx.params.id);

  if (!settlement) {
    ctx.status = 404;
    ctx.body = { error: '结算单不存在' };
    return;
  }

  settlement.status_name = STATUS_NAMES[settlement.status] || settlement.status;

  const reconciliation = db.prepare(`
    SELECT r.*, u.name as confirmer_name
    FROM reconciliations r
    LEFT JOIN users u ON r.confirmed_by = u.id
    WHERE r.settlement_id = ?
    ORDER BY r.id DESC
    LIMIT 1
  `).get(settlement.id);
  if (reconciliation) {
    reconciliation.status_name = STATUS_NAMES[reconciliation.status] || reconciliation.status;
  }

  const payment = db.prepare(`
    SELECT p.*, u1.name as applier_name, u2.name as archiver_name
    FROM payment_applications p
    LEFT JOIN users u1 ON p.applied_by = u1.id
    LEFT JOIN users u2 ON p.archived_by = u2.id
    WHERE p.settlement_id = ?
    ORDER BY p.id DESC
    LIMIT 1
  `).get(settlement.id);
  if (payment) {
    payment.status_name = STATUS_NAMES[payment.status] || payment.status;
  }

  const logs = db.prepare(`
    SELECT * FROM operation_logs
    WHERE settlement_id = ?
    ORDER BY created_at DESC
  `).all(settlement.id);
  logs.forEach(l => {
    l.type_name = LOG_TYPE_NAMES[l.type] || l.type;
  });

  ctx.body = { settlement, reconciliation, payment, logs };
});

function addLog(settlementId, type, operatorId, operatorName, detail, oldStatus, newStatus) {
  db.prepare(`
    INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(settlementId, type, operatorId, operatorName, detail, oldStatus, newStatus);
}

router.post('/:id/audit', authMiddleware, roleMiddleware('operations_manager', 'admin'), async (ctx) => {
  const { evidence, version } = ctx.request.body;
  const user = ctx.state.user;

  const settlement = db.prepare('SELECT * FROM freight_settlements WHERE id = ?').get(ctx.params.id);
  if (!settlement) {
    ctx.status = 404;
    ctx.body = { error: '结算单不存在', error_type: 'not_found' };
    return;
  }

  if (settlement.status !== 'pending_audit') {
    ctx.status = 400;
    ctx.body = { error: '状态冲突：只有待审核状态可以审核', error_type: 'status_conflict' };
    return;
  }

  if (settlement.version !== version) {
    ctx.status = 409;
    ctx.body = { error: '版本冲突：请刷新后重试', error_type: 'version_conflict' };
    return;
  }

  if (!evidence && !settlement.evidence) {
    ctx.status = 400;
    ctx.body = { error: '缺少证据：审核通过需要上传凭证', error_type: 'missing_evidence' };
    return;
  }

  const newVersion = settlement.version + 1;
  db.prepare(`
    UPDATE freight_settlements
    SET status = 'audited', evidence = COALESCE(?, evidence), version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(evidence || null, newVersion, ctx.params.id);

  addLog(settlement.id, 'audit', user.id, user.name, '审核通过', settlement.status, 'audited');

  const reconciliation = db.prepare('SELECT * FROM reconciliations WHERE settlement_id = ? ORDER BY id DESC LIMIT 1').get(settlement.id);
  if (!reconciliation) {
    const reconNo = 'DZ' + Date.now().toString().slice(-8) + Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    db.prepare(`
      INSERT INTO reconciliations (reconciliation_no, settlement_id, status, evidence, confirmed_by, confirmed_at)
      VALUES (?, ?, 'pending_audit', ?, ?, CURRENT_TIMESTAMP)
    `).run(reconNo, settlement.id, evidence || '', user.id);
  }

  ctx.body = { success: true, version: newVersion };
});

router.post('/:id/reject', authMiddleware, roleMiddleware('operations_manager', 'admin'), async (ctx) => {
  const { reason, version } = ctx.request.body;
  const user = ctx.state.user;

  const settlement = db.prepare('SELECT * FROM freight_settlements WHERE id = ?').get(ctx.params.id);
  if (!settlement) {
    ctx.status = 404;
    ctx.body = { error: '结算单不存在', error_type: 'not_found' };
    return;
  }

  if (settlement.status !== 'pending_audit') {
    ctx.status = 400;
    ctx.body = { error: '状态冲突：只有待审核状态可以驳回', error_type: 'status_conflict' };
    return;
  }

  if (settlement.version !== version) {
    ctx.status = 409;
    ctx.body = { error: '版本冲突：请刷新后重试', error_type: 'version_conflict' };
    return;
  }

  const newVersion = settlement.version + 1;
  db.prepare(`
    UPDATE freight_settlements
    SET exception_reason = ?, version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(reason, newVersion, ctx.params.id);

  addLog(settlement.id, 'exception', user.id, user.name, `驳回：${reason}`, settlement.status, settlement.status);

  ctx.body = { success: true, version: newVersion };
});

router.post('/:id/sync', authMiddleware, roleMiddleware('admin'), async (ctx) => {
  const { version } = ctx.request.body;
  const user = ctx.state.user;

  const settlement = db.prepare('SELECT * FROM freight_settlements WHERE id = ?').get(ctx.params.id);
  if (!settlement) {
    ctx.status = 404;
    ctx.body = { error: '结算单不存在', error_type: 'not_found' };
    return;
  }

  if (settlement.status !== 'audited') {
    ctx.status = 400;
    ctx.body = { error: '状态冲突：只有审核通过状态可以同步', error_type: 'status_conflict' };
    return;
  }

  if (settlement.version !== version) {
    ctx.status = 409;
    ctx.body = { error: '版本冲突：请刷新后重试', error_type: 'version_conflict' };
    return;
  }

  const newVersion = settlement.version + 1;
  db.prepare(`
    UPDATE freight_settlements
    SET status = 'synced', version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(newVersion, ctx.params.id);

  addLog(settlement.id, 'sync', user.id, user.name, '同步到财务系统', settlement.status, 'synced');

  const reconciliation = db.prepare('SELECT * FROM reconciliations WHERE settlement_id = ? ORDER BY id DESC LIMIT 1').get(settlement.id);
  if (reconciliation) {
    db.prepare(`UPDATE reconciliations SET status = 'synced', version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(reconciliation.id);
  }

  const payment = db.prepare('SELECT * FROM payment_applications WHERE settlement_id = ? ORDER BY id DESC LIMIT 1').get(settlement.id);
  if (payment) {
    db.prepare(`UPDATE payment_applications SET status = 'synced', version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(payment.id);
  }

  ctx.body = { success: true, version: newVersion };
});

router.post('/:id/correct', authMiddleware, async (ctx) => {
  const { carrier, vehicle_no, driver, total_amount, evidence, version } = ctx.request.body;
  const user = ctx.state.user;

  const settlement = db.prepare('SELECT * FROM freight_settlements WHERE id = ?').get(ctx.params.id);
  if (!settlement) {
    ctx.status = 404;
    ctx.body = { error: '结算单不存在', error_type: 'not_found' };
    return;
  }

  if (settlement.status === 'synced' || settlement.status === 'archived') {
    ctx.status = 400;
    ctx.body = { error: '状态冲突：已同步或已归档的结算单不能补正', error_type: 'status_conflict' };
    return;
  }

  if (settlement.version !== version) {
    ctx.status = 409;
    ctx.body = { error: '版本冲突：请刷新后重试', error_type: 'version_conflict' };
    return;
  }

  const newVersion = settlement.version + 1;
  db.prepare(`
    UPDATE freight_settlements
    SET carrier = ?, vehicle_no = ?, driver = ?, total_amount = ?,
        evidence = COALESCE(?, evidence), exception_reason = '', version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(carrier, vehicle_no, driver, total_amount, evidence || null, newVersion, ctx.params.id);

  addLog(settlement.id, 'correction', user.id, user.name, '补正结算单信息', settlement.status, settlement.status);

  ctx.body = { success: true, version: newVersion };
});

router.post('/', authMiddleware, roleMiddleware('dispatch_supervisor', 'customer_service', 'admin'), async (ctx) => {
  const { settlement_no, carrier, vehicle_no, driver, total_amount, evidence } = ctx.request.body;
  const user = ctx.state.user;

  const exists = db.prepare('SELECT id FROM freight_settlements WHERE settlement_no = ?').get(settlement_no);
  if (exists) {
    ctx.status = 400;
    ctx.body = { error: '结算单号已存在', error_type: 'conflict' };
    return;
  }

  const result = db.prepare(`
    INSERT INTO freight_settlements (settlement_no, carrier, vehicle_no, driver, total_amount, evidence, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(settlement_no, carrier, vehicle_no, driver, total_amount, evidence || '', user.id);

  addLog(result.lastInsertRowid, 'create', user.id, user.name, '创建运费结算单', null, 'pending_audit');

  ctx.body = { success: true, id: result.lastInsertRowid };
});

router.get('/:id/logs', authMiddleware, async (ctx) => {
  const logs = db.prepare(`
    SELECT * FROM operation_logs
    WHERE settlement_id = ?
    ORDER BY created_at DESC
  `).all(ctx.params.id);
  logs.forEach(l => {
    l.type_name = LOG_TYPE_NAMES[l.type] || l.type;
  });
  ctx.body = logs;
});

module.exports = router;
