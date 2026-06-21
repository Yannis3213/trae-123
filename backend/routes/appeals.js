const Router = require('koa-router');
const { query, queryOne, run, transaction } = require('../db/database');

const router = new Router({ prefix: '/api/appeals' });

const APPEAL_STATUSES = ['待受理', '受理中', '驳回补正', '已完成'];
const ORDER_STATUSES = ['待签收', '异常回传', '签收完成'];

function getAppealStage(appeal) {
  const stageMap = {
    '待受理': '待仓配主管受理',
    '受理中': '待店铺负责人审批',
    '驳回补正': '待运营专员补正',
    '已完成': '申诉已完成',
  };
  return stageMap[appeal.status] || appeal.status;
}

function getAppealResponsible(appeal) {
  if (appeal.status === '待受理') {
    return '仓配主管';
  }
  if (appeal.status === '受理中') {
    return '店铺负责人';
  }
  if (appeal.status === '驳回补正') {
    return appeal.submitter || '运营专员';
  }
  if (appeal.status === '已完成') {
    return appeal.handler || appeal.submitter;
  }
  return appeal.submitter;
}

function decorateAppeal(appeal) {
  return {
    ...appeal,
    current_stage: getAppealStage(appeal),
    responsible_person: getAppealResponsible(appeal),
  };
}

const APPEAL_ROLE_PERMISSIONS = {
  '运营专员': ['submit', 'resubmit'],
  '仓配主管': ['accept'],
  '店铺负责人': ['reject', 'complete'],
};

const APPEAL_OPERATION_NAMES = {
  'submit': '提交申诉',
  'accept': '受理申诉',
  'reject': '驳回补正',
  'resubmit': '再次提交',
  'complete': '申诉完成',
};

function validateAppealPermission(operator_role, action) {
  const allowedActions = APPEAL_ROLE_PERMISSIONS[operator_role];
  if (!allowedActions || !allowedActions.includes(action)) {
    return {
      valid: false,
      message: `${operator_role}无权执行「${APPEAL_OPERATION_NAMES[action] || action}」操作`
    };
  }
  return { valid: true };
}

function determineRecordTypeByException(exception_reason) {
  if (!exception_reason) return '异常回传';
  if (exception_reason.includes('材料') || exception_reason.includes('证明') || exception_reason.includes('认证')) {
    return '缺材料';
  }
  if (exception_reason.includes('逾期') || exception_reason.includes('超时') || exception_reason.includes('延误')) {
    return '逾期';
  }
  if (exception_reason.includes('冲突') || exception_reason.includes('不一致') || exception_reason.includes('不同步')) {
    return '状态冲突';
  }
  if (exception_reason.includes('补正') || exception_reason.includes('退回') || exception_reason.includes('驳回')) {
    return '退回补正';
  }
  return '缺材料';
}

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
  ).map(decorateAppeal);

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

  let appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  appeal = decorateAppeal(appeal);

  const logs = query(
    'SELECT * FROM appeal_logs WHERE appeal_id = ? ORDER BY created_at ASC',
    [id]
  );

  let order = queryOne('SELECT * FROM orders WHERE id = ?', [appeal.order_id]);
  if (order) {
    const orderAppeals = query(
      'SELECT * FROM appeals WHERE order_id = ? ORDER BY created_at DESC',
      [appeal.order_id]
    ).map(a => decorateAppeal(a));
    const { decorateOrder } = require('./orders');
    order = decorateOrder(order, orderAppeals);
  }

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

  const permCheck = validateAppealPermission(submitter_role, 'submit');
  if (!permCheck.valid) {
    ctx.status = 403;
    ctx.body = { success: false, message: permCheck.message };
    return;
  }

  const order = queryOne('SELECT * FROM orders WHERE id = ?', [order_id]);

  if (!order) {
    ctx.status = 404;
    ctx.body = { success: false, message: '订单不存在' };
    return;
  }

  const newRecordType = determineRecordTypeByException(reason);

  transaction(() => {
    const info = run(
      `INSERT INTO appeals (
        order_id, order_no, status, reason, evidence, submitter
      ) VALUES (?, ?, '待受理', ?, ?, ?)`,
      [order_id, order.order_no, reason, evidence, submitter]
    );

    const appealId = info.lastInsertRowid;

    run(
      `UPDATE orders SET
        status = '异常回传',
        record_type = ?,
        exception_reason = COALESCE(?, exception_reason),
        evidence = COALESCE(?, evidence),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [newRecordType, reason, evidence || null, order_id]
    );

    run(
      `INSERT INTO appeal_logs (
        appeal_id, order_id, action, operator, operator_role, remark
      ) VALUES (?, ?, '提交申诉', ?, ?, '申诉提交成功，订单状态已更新为异常回传')`,
      [appealId, order_id, submitter, submitter_role]
    );

    run(
      `INSERT INTO operation_logs (
        order_id, order_no, operation_type, from_status, to_status,
        operator, operator_role, evidence, exception_reason, remark
      ) VALUES (?, ?, '申诉提交', ?, ?, ?, ?, ?, ?, ?)`,
      [order_id, order.order_no,
        order.status, '异常回传',
        submitter, submitter_role,
        evidence || order.evidence,
        reason,
        '提交异常申诉，订单状态变更为异常回传']
    );
  });

  ctx.status = 201;
  ctx.body = {
    success: true,
    message: '申诉提交成功，订单状态已更新为异常回传'
  };
});

router.put('/:id/accept', async (ctx) => {
  const { id } = ctx.params;
  const { handler = '李仓配', handler_role = '仓配主管', remark } = ctx.request.body;

  const permCheck = validateAppealPermission(handler_role, 'accept');
  if (!permCheck.valid) {
    ctx.status = 403;
    ctx.body = { success: false, message: permCheck.message };
    return;
  }

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  if (appeal.status !== '待受理') {
    ctx.status = 400;
    ctx.body = { success: false, message: '当前申诉状态不允许受理' };
    return;
  }

  const order = queryOne('SELECT * FROM orders WHERE id = ?', [appeal.order_id]);

  transaction(() => {
    run(
      `UPDATE appeals SET status = '受理中', handler = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [handler, id]
    );

    run(
      `UPDATE orders SET remark = COALESCE(?, remark), updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [remark || `申诉已受理，处理人：${handler}`, appeal.order_id]
    );

    run(
      `INSERT INTO appeal_logs (
        appeal_id, order_id, action, operator, operator_role, remark
      ) VALUES (?, ?, '受理申诉', ?, ?, ?)`,
      [id, appeal.order_id, handler, handler_role, remark || '申诉已受理，正在处理中']
    );

    run(
      `INSERT INTO operation_logs (
        order_id, order_no, operation_type, from_status, to_status,
        operator, operator_role, evidence, exception_reason, remark
      ) VALUES (?, ?, '申诉受理', ?, ?, ?, ?, ?, ?, ?)`,
      [appeal.order_id, order.order_no,
        order.status, order.status,
        handler, handler_role,
        order.evidence,
        order.exception_reason,
        remark || '申诉已受理，正在处理中']
    );
  });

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

  const permCheck = validateAppealPermission(handler_role, 'reject');
  if (!permCheck.valid) {
    ctx.status = 403;
    ctx.body = { success: false, message: permCheck.message };
    return;
  }

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  if (appeal.status !== '受理中') {
    ctx.status = 400;
    ctx.body = { success: false, message: '当前申诉状态不允许驳回' };
    return;
  }

  const order = queryOne('SELECT * FROM orders WHERE id = ?', [appeal.order_id]);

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
      `UPDATE orders SET
        record_type = '退回补正',
        exception_reason = ?,
        remark = '申诉被驳回，需补正后重新提交',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [reject_reason, appeal.order_id]
    );

    run(
      `INSERT INTO appeal_logs (
        appeal_id, order_id, action, operator, operator_role, remark
      ) VALUES (?, ?, '驳回补正', ?, ?, ?)`,
      [id, appeal.order_id, handler, handler_role, reject_reason]
    );

    run(
      `INSERT INTO operation_logs (
        order_id, order_no, operation_type, from_status, to_status,
        operator, operator_role, evidence, exception_reason, remark
      ) VALUES (?, ?, '申诉驳回', ?, ?, ?, ?, ?, ?, ?)`,
      [appeal.order_id, order.order_no,
        order.status, order.status,
        handler, handler_role,
        order.evidence,
        reject_reason,
        '申诉被驳回，需补正后重新提交']
    );
  });

  ctx.body = {
    success: true,
    message: '申诉已驳回，订单标记为退回补正'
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

  const permCheck = validateAppealPermission(submitter_role, 'resubmit');
  if (!permCheck.valid) {
    ctx.status = 403;
    ctx.body = { success: false, message: permCheck.message };
    return;
  }

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  if (appeal.status !== '驳回补正') {
    ctx.status = 400;
    ctx.body = { success: false, message: '当前申诉状态不允许重新提交' };
    return;
  }

  const newRecordType = determineRecordTypeByException(correction_content);
  const order = queryOne('SELECT * FROM orders WHERE id = ?', [appeal.order_id]);

  transaction(() => {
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
      `UPDATE orders SET
        status = '异常回传',
        record_type = ?,
        exception_reason = ?,
        evidence = COALESCE(?, evidence),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [newRecordType, correction_content, evidence || null, appeal.order_id]
    );

    run(
      `INSERT INTO appeal_logs (
        appeal_id, order_id, action, operator, operator_role, remark
      ) VALUES (?, ?, '再次提交', ?, ?, ?)`,
      [id, appeal.order_id, submitter, submitter_role, correction_content]
    );

    run(
      `INSERT INTO operation_logs (
        order_id, order_no, operation_type, from_status, to_status,
        operator, operator_role, evidence, exception_reason, remark
      ) VALUES (?, ?, '申诉再次提交', ?, ?, ?, ?, ?, ?, ?)`,
      [appeal.order_id, order.order_no,
        order.status, '异常回传',
        submitter, submitter_role,
        evidence || order.evidence,
        correction_content,
        '申诉补正后重新提交，等待受理']
    );
  });

  ctx.body = {
    success: true,
    message: '补正后重新提交成功，订单状态已更新'
  };
});

router.put('/:id/complete', async (ctx) => {
  const { id } = ctx.params;
  const { handler = '王店铺', handler_role = '店铺负责人' } = ctx.request.body;
  const new_status = '签收完成';

  const permCheck = validateAppealPermission(handler_role, 'complete');
  if (!permCheck.valid) {
    ctx.status = 403;
    ctx.body = { success: false, message: permCheck.message };
    return;
  }

  const appeal = queryOne('SELECT * FROM appeals WHERE id = ?', [id]);

  if (!appeal) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申诉不存在' };
    return;
  }

  if (appeal.status !== '受理中') {
    ctx.status = 400;
    ctx.body = { success: false, message: '当前申诉状态不允许完成' };
    return;
  }

  if (!ORDER_STATUSES.includes(new_status)) {
    ctx.status = 400;
    ctx.body = { success: false, message: '订单状态不合法' };
    return;
  }

  const order = queryOne('SELECT * FROM orders WHERE id = ?', [appeal.order_id]);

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
        remark = '申诉处理完成，已恢复正常',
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

    run(
      `INSERT INTO operation_logs (
        order_id, order_no, operation_type, from_status, to_status,
        operator, operator_id, operator_role, evidence, exception_reason, remark,
        operation_stage, ip_address
      ) VALUES (?, ?, '申诉完成', ?, ?, ?,
        (SELECT id FROM users WHERE name = ? LIMIT 1), ?, ?, ?, ?, ?, ?)`,
      [appeal.order_id, order.order_no,
        order.status, new_status,
        handler, handler, handler_role,
        order.evidence,
        null,
        '申诉通过，订单状态已更新为正常',
        '归档',
        '192.168.1.103']
    );
  });

  ctx.body = {
    success: true,
    message: '申诉处理完成，订单状态已更新为签收完成'
  };
});

module.exports = router;
module.exports.decorateAppeal = decorateAppeal;
module.exports.getAppealStage = getAppealStage;
module.exports.getAppealResponsible = getAppealResponsible;
