const Router = require('@koa/router');
const dayjs = require('dayjs');
const { getDb } = require('../db');
const { authMiddleware, permissionMiddleware } = require('../middleware/auth');
const { EVIDENCE_STAGES, EVIDENCE_STAGE_NAMES, STATUS } = require('../utils/constants');
const { buildOrderQuery } = require('../utils/order-utils');

const router = new Router({ prefix: '/api/evidence' });

router.get('/:orderId', authMiddleware, permissionMiddleware('view'), async (ctx) => {
  const { orderId } = ctx.params;
  const { user } = ctx.state;
  const db = getDb();

  const order = db.prepare('SELECT * FROM exception_orders WHERE id = ?').get(orderId);
  if (!order) {
    ctx.status = 404;
    ctx.body = { error: '异常单不存在' };
    return;
  }

  const { conditions, params } = buildOrderQuery({}, user.role, user.id);
  const checkSql = `SELECT id FROM exception_orders WHERE id = ? ${conditions.length > 0 ? 'AND ' + conditions.join(' AND ') : ''}`;
  const hasAccess = db.prepare(checkSql).get(orderId, ...params);

  if (!hasAccess) {
    ctx.status = 403;
    ctx.body = { error: '您无权查看此单据的证据' };
    return;
  }

  const evidence = db.prepare(`
    SELECT * FROM evidence_chain
    WHERE exception_order_id = ?
    ORDER BY created_at ASC
  `).all(orderId).map((e) => ({
    ...e,
    stage_name: EVIDENCE_STAGE_NAMES[e.stage] || e.stage
  }));

  const stageStatus = {
    [EVIDENCE_STAGES.DETENTION]: evidence.find((e) => e.stage === EVIDENCE_STAGES.DETENTION),
    [EVIDENCE_STAGES.LIABILITY]: evidence.find((e) => e.stage === EVIDENCE_STAGES.LIABILITY),
    [EVIDENCE_STAGES.REMEDY]: evidence.find((e) => e.stage === EVIDENCE_STAGES.REMEDY)
  };

  const allComplete = Object.values(stageStatus).every((e) => e && e.is_complete);

  ctx.body = {
    evidence,
    stage_status: stageStatus,
    all_complete: allComplete,
    can_close: allComplete && order.status === STATUS.PROCESSING
  };
});

router.post('/:orderId', authMiddleware, permissionMiddleware('view'), async (ctx) => {
  const { orderId } = ctx.params;
  const { user } = ctx.state;
  const { stage, evidence_type, evidence_content } = ctx.request.body;
  const db = getDb();

  const order = db.prepare('SELECT * FROM exception_orders WHERE id = ?').get(orderId);
  if (!order) {
    ctx.status = 404;
    ctx.body = { error: '异常单不存在' };
    return;
  }

  if (order.status === STATUS.CLOSED) {
    ctx.status = 400;
    ctx.body = { error: '已关闭的单据无法补充证据' };
    return;
  }

  if (!stage || !Object.values(EVIDENCE_STAGES).includes(stage)) {
    ctx.status = 400;
    ctx.body = { error: '请指定有效的证据阶段' };
    return;
  }

  if (!evidence_content || evidence_content.trim().length < 5) {
    ctx.status = 400;
    ctx.body = { error: '证据内容不能为空，至少5个字符' };
    return;
  }

  const existing = db.prepare(`
    SELECT id FROM evidence_chain 
    WHERE exception_order_id = ? AND stage = ?
  `).get(orderId, stage);

  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  if (existing) {
    db.prepare(`
      UPDATE evidence_chain
      SET evidence_type = ?,
          evidence_content = ?,
          is_complete = 1,
          completed_at = ?,
          operator_id = ?,
          operator_name = ?
      WHERE id = ?
    `).run(
      evidence_type || 'note',
      evidence_content,
      now,
      user.id,
      user.real_name,
      existing.id
    );
  } else {
    db.prepare(`
      INSERT INTO evidence_chain (
        exception_order_id, stage, evidence_type, evidence_content,
        is_complete, completed_at, operator_id, operator_name
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?)
    `).run(
      orderId, stage,
      evidence_type || 'note',
      evidence_content,
      now,
      user.id,
      user.real_name
    );
  }

  db.prepare(`
    INSERT INTO processing_records (
      exception_order_id, action, from_status, to_status,
      handler_id, handler_name, handler_role, remark,
      previous_version, new_version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId, 'evidence', order.status, order.status,
    user.id, user.real_name, user.role,
    `补充${EVIDENCE_STAGE_NAMES[stage]}证据`,
    order.version, order.version
  );

  const evidence = db.prepare(`
    SELECT * FROM evidence_chain WHERE exception_order_id = ? ORDER BY created_at ASC
  `).all(orderId).map((e) => ({
    ...e,
    stage_name: EVIDENCE_STAGE_NAMES[e.stage] || e.stage
  }));

  ctx.body = {
    success: true,
    message: '证据保存成功',
    evidence
  };
});

module.exports = router;
