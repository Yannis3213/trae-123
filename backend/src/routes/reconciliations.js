const Router = require('koa-router');
const { db } = require('../db');
const { authMiddleware, roleMiddleware, STATUS_NAMES, LOG_TYPE_NAMES } = require('../auth');

const router = new Router({ prefix: '/api/reconciliations' });

router.get('/', authMiddleware, async (ctx) => {
  const { status, keyword, page = 1, pageSize = 10 } = ctx.query;
  let where = [];
  let params = [];

  if (status && status !== 'all') {
    where.push('r.status = ?');
    params.push(status);
  }
  if (keyword) {
    where.push('(r.reconciliation_no LIKE ? OR s.settlement_no LIKE ? OR s.carrier LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM reconciliations r LEFT JOIN freight_settlements s ON r.settlement_id = s.id ${whereSql}`).get(...params).cnt;

  const offset = (page - 1) * pageSize;
  const list = db.prepare(`
    SELECT r.*, s.settlement_no, s.carrier, s.total_amount, s.status as settlement_status,
      u.name as confirmer_name
    FROM reconciliations r
    LEFT JOIN freight_settlements s ON r.settlement_id = s.id
    LEFT JOIN users u ON r.confirmed_by = u.id
    ${whereSql}
    ORDER BY r.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(pageSize), offset);

  list.forEach(item => {
    item.status_name = STATUS_NAMES[item.status] || item.status;
    item.settlement_status_name = STATUS_NAMES[item.settlement_status] || item.settlement_status;
  });

  ctx.body = { list, total, page: Number(page), pageSize: Number(pageSize) };
});

router.get('/:id', authMiddleware, async (ctx) => {
  const reconciliation = db.prepare(`
    SELECT r.*, s.settlement_no, s.carrier, s.total_amount, s.status as settlement_status,
      u.name as confirmer_name
    FROM reconciliations r
    LEFT JOIN freight_settlements s ON r.settlement_id = s.id
    LEFT JOIN users u ON r.confirmed_by = u.id
    WHERE r.id = ?
  `).get(ctx.params.id);

  if (!reconciliation) {
    ctx.status = 404;
    ctx.body = { error: '对账确认单不存在' };
    return;
  }

  reconciliation.status_name = STATUS_NAMES[reconciliation.status] || reconciliation.status;
  reconciliation.settlement_status_name = STATUS_NAMES[reconciliation.settlement_status] || reconciliation.settlement_status;

  ctx.body = reconciliation;
});

router.post('/:id/confirm', authMiddleware, roleMiddleware('operations_manager', 'admin'), async (ctx) => {
  const { evidence, version } = ctx.request.body;
  const user = ctx.state.user;

  const recon = db.prepare('SELECT * FROM reconciliations WHERE id = ?').get(ctx.params.id);
  if (!recon) {
    ctx.status = 404;
    ctx.body = { error: '对账确认单不存在', error_type: 'not_found' };
    return;
  }

  if (recon.status !== 'pending_audit') {
    ctx.status = 400;
    ctx.body = { error: '状态冲突：只有待审核状态可以确认', error_type: 'status_conflict' };
    return;
  }

  if (recon.version !== version) {
    ctx.status = 409;
    ctx.body = { error: '版本冲突：请刷新后重试', error_type: 'version_conflict' };
    return;
  }

  const newVersion = recon.version + 1;
  db.prepare(`
    UPDATE reconciliations
    SET status = 'audited', evidence = COALESCE(?, evidence), confirmed_by = ?, confirmed_at = CURRENT_TIMESTAMP, version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(evidence || null, user.id, newVersion, ctx.params.id);

  const settlement = db.prepare('SELECT * FROM freight_settlements WHERE id = ?').get(recon.settlement_id);
  if (settlement) {
    db.prepare(`INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, 'audit', ?, ?, '对账确认通过', ?, 'audited')`).run(
      recon.settlement_id, user.id, user.name, recon.status
    );
  }

  const payment = db.prepare('SELECT * FROM payment_applications WHERE settlement_id = ? ORDER BY id DESC LIMIT 1').get(recon.settlement_id);
  if (!payment) {
    const payNo = 'FK' + Date.now().toString().slice(-8) + Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    db.prepare(`
      INSERT INTO payment_applications (payment_no, settlement_id, reconciliation_id, status, applied_by, applied_at)
      VALUES (?, ?, ?, 'pending_audit', ?, CURRENT_TIMESTAMP)
    `).run(payNo, recon.settlement_id, recon.id, user.id);
  }

  ctx.body = { success: true, version: newVersion };
});

router.post('/:id/sync', authMiddleware, roleMiddleware('admin'), async (ctx) => {
  const { version } = ctx.request.body;
  const user = ctx.state.user;

  const recon = db.prepare('SELECT * FROM reconciliations WHERE id = ?').get(ctx.params.id);
  if (!recon) {
    ctx.status = 404;
    ctx.body = { error: '对账确认单不存在', error_type: 'not_found' };
    return;
  }

  if (recon.status !== 'audited') {
    ctx.status = 400;
    ctx.body = { error: '状态冲突：只有审核通过状态可以同步', error_type: 'status_conflict' };
    return;
  }

  if (recon.version !== version) {
    ctx.status = 409;
    ctx.body = { error: '版本冲突：请刷新后重试', error_type: 'version_conflict' };
    return;
  }

  const newVersion = recon.version + 1;
  db.prepare(`
    UPDATE reconciliations
    SET status = 'synced', version = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(newVersion, ctx.params.id);

  ctx.body = { success: true, version: newVersion };
});

module.exports = router;
