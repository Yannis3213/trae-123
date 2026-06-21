const Router = require('koa-router');
const { query, queryOne, run, transaction } = require('../db/database');

const router = new Router({ prefix: '/api/appeals' });

const APPEAL_STATUSES = ['待受理', '受理中', '驳回补正', '已完成'];

router.get('/', async (ctx) => {
  const { status, order_no, page = 1, pageSize = 10 } = ctx.query;
  const offset = (page - 1) * pageSize;

  let whereClauses = [];
  let params = [];

  if (status && status !== 'all') {
    whereClauses.push('status = ?');
    params.push(status);
  }
  if (order_no) {
    whereClauses.push('order_no LIKE ?');
    params.push(`%${order_no}%`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countResult = queryOne(`SELECT COUNT(*) as total FROM appeals ${whereSql}`, params);
  const total = countResult ? countResult.total : 0;

  const list = query(
    `SELECT * FROM appeals ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, parseInt(pageSize), offset]
  );

  ctx.body = {
    success: true,
    data: {
      list,
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    }
  };
});

router.get('/:id', async (ctx) => {
  const { id } = ctx.params;

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  const logs = query(
    'SELECT * FROM appeal_logs WHERE appeal_id = ? ORDER BY created_at ASC',
    [id]
  );

  const order = queryOne('SELECT * FROM orders WHERE id = ?', [appeal.order_id]);

  ctx.body = {
    success: true,
    data: {
      appeal,
      logs,
      order
    }
  };
});

router.post('/', async (ctx) => {
  const {
    order_id, reason, evidence,
    submitter = '张运营', submitter_role = '运营专员'
  } = ctx.request.body;

  if (!order_id || !reason) {
    ctx.status = 400;
    ctx.body = { success: false, message: '缺少必要参数' };
    return;
  }

  const order = queryOne('SELECT * FROM orders WHERE id = ?', [order_id]);

  if (!order) {
    ctx.status = 404;
    ctx.body = { success: false, message: '订单不存在' };
    return;
  }

  const info = run(
    `INSERT INTO appeals (
      order_id, order_no, status, reason, evidence, submitter
    ) VALUES (?, ?, '待受理', ?, ?, ?)`,
    [order_id, order.order_no, reason, evidence, submitter]
  );

  const appealId = info.lastInsertRowid;

  run(
    `INSERT INTO appeal_logs (
      appeal_id, order_id, action, operator, operator_role, remark
    ) VALUES (?, ?, '提交申诉', ?, ?, '申诉提交成功')`,
    [appealId, order_id, submitter, submitter_role]
  );

  ctx.status = 201;
  ctx.body = {
    success: true,
    data: { id: appealId },
    message: '申诉提交成功'
  };
});

router.put('/:id/accept', async (ctx) => {
  const { id } = ctx.params;
  const { handler = '李仓配', handler_role = '仓配主管', remark } = ctx.request.body;

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  run(
    `UPDATE appeals SET status = '受理中', handler = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [handler, id]
  );

  run(
    `INSERT INTO appeal_logs (
      appeal_id, order_id, action, operator, operator_role, remark
    ) VALUES (?, ?, '受理申诉', ?, ?, ?)`,
    [id, appeal.order_id, handler, handler_role, remark || '申诉已受理']
  );

  ctx.body = {
    success: true,
    message: '申诉受理成功'
  };
});

router.put('/:id/reject', async (ctx) => {
  const { id } = ctx.params;
  const { reject_reason, handler = '王店铺', handler_role = '店铺负责人' } = ctx.request.body;

  if (!reject_reason) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请填写驳回原因' };
    return;
  }

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  transaction(() => {
    run(
      `UPDATE appeals SET
        status = '驳回补正',
        handler = ?,
        reject_reason = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [handler, reject_reason, id]
    );

    run(
      `UPDATE orders SET record_type = '退回补正', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [appeal.order_id]
    );

    run(
      `INSERT INTO appeal_logs (
        appeal_id, order_id, action, operator, operator_role, remark
      ) VALUES (?, ?, '驳回补正', ?, ?, ?)`,
      [id, appeal.order_id, handler, handler_role, reject_reason]
    );

    const order = queryOne('SELECT * FROM orders WHERE id = ?', [appeal.order_id]);
    run(
      `INSERT INTO operation_logs (
        order_id, order_no, operation_type, from_status, to_status,
        operator, operator_role, evidence, exception_reason, remark
      ) VALUES (?, ?, '申诉驳回', ?, ?, ?, ?, ?, ?, ?)`,
      [appeal.order_id, order.order_no,
        order.status, order.status,
        handler, handler_role,
        order.evidence, order.exception_reason, reject_reason]
    );
  });

  ctx.body = {
    success: true,
    message: '申诉已驳回，需补正后重新提交'
  };
});

router.put('/:id/resubmit', async (ctx) => {
  const { id } = ctx.params;
  const { correction_content, evidence, submitter = '张运营', submitter_role = '运营专员' } = ctx.request.body;

  if (!correction_content) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请填写补正内容' };
    return;
  }

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  run(
    `UPDATE appeals SET
      status = '待受理',
      correction_content = ?,
      evidence = COALESCE(?, evidence),
      resubmit_count = resubmit_count + 1,
      reject_reason = NULL,
      handler = NULL,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?`,
    [correction_content, evidence || null, id]
  );

  run(
    `INSERT INTO appeal_logs (
      appeal_id, order_id, action, operator, operator_role, remark
    ) VALUES (?, ?, '再次提交', ?, ?, ?)`,
    [id, appeal.order_id, submitter, submitter_role, correction_content]
  );

  ctx.body = {
    success: true,
    message: '补正后重新提交成功'
  };
});

router.put('/:id/complete', async (ctx) => {
  const { id } = ctx.params;
  const { handler = '王店铺', handler_role = '店铺负责人', new_status = '签收完成' } = ctx.request.body;

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  transaction(() => {
    run(
      `UPDATE appeals SET status = '已完成', handler = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [handler, id]
    );

    run(
      `UPDATE orders SET
        status = ?,
        record_type = '正常',
        exception_reason = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [new_status, appeal.order_id]
    );

    run(
      `INSERT INTO appeal_logs (
        appeal_id, order_id, action, operator, operator_role, remark
      ) VALUES (?, ?, '申诉完成', ?, ?, '申诉处理完成，订单状态已更新')`,
      [id, appeal.order_id, handler, handler_role]
    );

    const order = queryOne('SELECT * FROM orders WHERE id = ?', [appeal.order_id]);
    run(
      `INSERT INTO operation_logs (
        order_id, order_no, operation_type, from_status, to_status,
        operator, operator_role, evidence, exception_reason, remark
      ) VALUES (?, ?, '申诉完成状态更新', ?, ?, ?, ?, ?, ?, '申诉通过，状态更新')`,
      [appeal.order_id, order.order_no,
        order.status, new_status,
        handler, handler_role,
        order.evidence, null, '申诉通过，状态更新']
    );
  });

  ctx.body = {
    success: true,
    message: '申诉处理完成，订单状态已更新'
  };
});

module.exports = router;
