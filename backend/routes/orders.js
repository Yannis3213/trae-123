const Router = require('koa-router');
const { query, queryOne, run, transaction } = require('../db/database');

const router = new Router({ prefix: '/api/orders' });

const VALID_STATUSES = ['待签收', '异常回传', '签收完成'];
const VALID_RECORD_TYPES = ['正常', '缺材料', '逾期', '退回补正', '状态冲突'];

const ROLE_OPERATIONS = {
  '运营专员': ['订单登记', '信息更新'],
  '仓配主管': ['过程核验'],
  '店铺负责人': ['复核归档'],
};

const STATUS_TRANSITIONS = {
  '运营专员': {
    '订单登记': { from: [null, '待签收'], to: ['待签收', '异常回传'] },
    '信息更新': { from: ['待签收', '异常回传'], to: ['待签收', '异常回传'] },
  },
  '仓配主管': {
    '过程核验': { from: ['待签收', '异常回传'], to: ['待签收', '异常回传'] },
  },
  '店铺负责人': {
    '复核归档': { from: ['待签收', '异常回传'], to: ['待签收', '签收完成'] },
  },
};

const RECORD_TYPE_MAPPING = {
  '异常回传': {
    '缺材料': '缺少必要清关材料',
    '逾期': '物流配送逾期',
    '状态冲突': '系统与物流状态不一致',
    '退回补正': '材料不全需补正',
  },
};

function getOrderStage(order, appeals = []) {
  if (order.status === '签收完成') {
    return '已归档';
  }

  const activeAppeal = appeals.find(a => a.status !== '已完成');
  if (activeAppeal) {
    const stageMap = {
      '待受理': '申诉待受理',
      '受理中': '申诉处理中',
      '驳回补正': '待补正重提',
    };
    return stageMap[activeAppeal.status] || '申诉处理中';
  }

  if (order.record_type === '退回补正') {
    return '待补正重提';
  }
  if (order.status === '异常回传') {
    return '异常待处理';
  }
  if (order.status === '待签收') {
    if (order.verified_by) {
      return '待复核归档';
    }
    return '待过程核验';
  }
  return '待登记';
}

function getResponsiblePerson(order, appeals = []) {
  if (order.status === '签收完成') {
    return order.reviewed_by || order.verified_by || order.created_by;
  }

  const activeAppeal = appeals.find(a => a.status !== '已完成');
  if (activeAppeal) {
    const { getAppealResponsible } = require('./appeals');
    return getAppealResponsible(activeAppeal);
  }

  if (order.record_type === '退回补正') {
    return order.created_by || '运营专员';
  }
  if (order.status === '异常回传') {
    return order.verified_by || '仓配主管';
  }
  if (order.status === '待签收') {
    if (order.verified_by) {
      return order.reviewed_by || '店铺负责人';
    }
    return order.verified_by || '仓配主管';
  }
  return order.created_by || '运营专员';
}

function getRecordTypeSummary(record_type) {
  const summaryMap = {
    '正常': '正常流转',
    '缺材料': '缺少清关材料',
    '逾期': '物流配送逾期',
    '退回补正': '退回待补正',
    '状态冲突': '系统状态冲突',
  };
  return summaryMap[record_type] || record_type;
}

function getCorrectionEntry(order, appeals = []) {
  const pendingAppeal = appeals.find(a => a.status === '驳回补正');
  if (pendingAppeal) {
    return {
      available: true,
      appeal_id: pendingAppeal.id,
      appeal_status: pendingAppeal.status,
      reject_reason: pendingAppeal.reject_reason,
    };
  }
  return {
    available: false,
    appeal_id: null,
    appeal_status: null,
    reject_reason: null,
  };
}

function decorateOrder(order, appeals = []) {
  const correction = getCorrectionEntry(order, appeals);
  return {
    ...order,
    current_stage: getOrderStage(order, appeals),
    responsible_person: getResponsiblePerson(order, appeals),
    record_type_summary: getRecordTypeSummary(order.record_type),
    correction_available: correction.available,
    correction_appeal_id: correction.appeal_id,
    correction_reject_reason: correction.reject_reason,
    appeal_count: appeals.length,
  };
}

function validateRolePermission(operator_role, operation_type) {
  const allowedOps = ROLE_OPERATIONS[operator_role];
  if (!allowedOps || !allowedOps.includes(operation_type)) {
    return {
      valid: false,
      message: `${operator_role}无权执行「${operation_type}」操作`
    };
  }
  return { valid: true };
}

function validateStatusTransition(operator_role, operation_type, from_status, to_status) {
  const transitions = STATUS_TRANSITIONS[operator_role]?.[operation_type];
  if (!transitions) {
    return {
      valid: false,
      message: `未定义的操作类型：${operation_type}`
    };
  }

  const fromValid = transitions.from.includes(from_status);
  const toValid = transitions.to.includes(to_status);

  if (!fromValid || !toValid) {
    return {
      valid: false,
      message: `${operator_role}执行「${operation_type}」时，无法从「${from_status || '空'}」变更为「${to_status}」。允许的流转：${transitions.from.join('/')} → ${transitions.to.join('/')}`
    };
  }

  return { valid: true };
}

function generateOrderNo() {
  const date = new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const rand = Math.floor(Math.random() * 9000 + 1000);
  return `CB${y}${m}${d}${rand}`;
}

router.get('/', async (ctx) => {
  const { status, record_type, keyword, page = 1, pageSize = 10 } = ctx.query;
  const offset = (page - 1) * pageSize;

  let whereClauses = [];
  let params = [];

  if (status && status !== 'all') {
    whereClauses.push('status = ?');
    params.push(status);
  }
  if (record_type && record_type !== 'all') {
    whereClauses.push('record_type = ?');
    params.push(record_type);
  }
  if (keyword) {
    whereClauses.push('(order_no LIKE ? OR product_name LIKE ? OR tracking_no LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const countResult = queryOne(`SELECT COUNT(*) as total FROM orders ${whereSql}`, params);
  const total = countResult ? countResult.total : 0;

  const list = query(
    `SELECT * FROM orders ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, parseInt(pageSize), offset]
  );

  let decoratedList = list;
  if (list.length > 0) {
    const orderIds = list.map(o => o.id);
    const placeholders = orderIds.map(() => '?').join(',');
    const allAppeals = query(
      `SELECT * FROM appeals WHERE order_id IN (${placeholders}) ORDER BY created_at DESC`,
      orderIds
    );
    const appealsMap = {};
    allAppeals.forEach(a => {
      if (!appealsMap[a.order_id]) {
        appealsMap[a.order_id] = [a];
      } else {
        appealsMap[a.order_id].push(a);
      }
    });
    const { decorateAppeal } = require('./appeals');
    Object.keys(appealsMap).forEach(oid => {
      appealsMap[oid] = appealsMap[oid].map(decorateAppeal);
    });
    decoratedList = list.map(order => decorateOrder(order, appealsMap[order.id] || []));
  }

  ctx.body = {
    success: true,
    data: {
      list: decoratedList,
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    }
  };
});

router.get('/:id', async (ctx) => {
  const { id } = ctx.params;
  const order = queryOne('SELECT * FROM orders WHERE id = ?', [id]);

  if (!order) {
    ctx.status = 404;
    ctx.body = { success: false, message: '订单不存在' };
    return;
  }

  const logs = query(
    'SELECT * FROM operation_logs WHERE order_id = ? ORDER BY created_at ASC',
    [id]
  );

  const appeals = query(
    'SELECT * FROM appeals WHERE order_id = ? ORDER BY created_at DESC',
    [id]
  ).map(appeal => {
    const { decorateAppeal } = require('./appeals');
    return decorateAppeal(appeal);
  });

  const decoratedOrder = decorateOrder(order, appeals);

  ctx.body = {
    success: true,
    data: {
      order: decoratedOrder,
      logs,
      appeals
    }
  };
});

router.post('/', async (ctx) => {
  const body = ctx.request.body;
  const {
    sku, product_name, quantity, amount, destination_country,
    tracking_no, evidence, remark, operator = '张运营', operator_role = '运营专员'
  } = body;

  const permCheck = validateRolePermission(operator_role, '订单登记');
  if (!permCheck.valid) {
    ctx.status = 403;
    ctx.body = { success: false, message: permCheck.message };
    return;
  }

  const statusCheck = validateStatusTransition(operator_role, '订单登记', null, '待签收');
  if (!statusCheck.valid) {
    ctx.status = 400;
    ctx.body = { success: false, message: statusCheck.message };
    return;
  }

  const order_no = generateOrderNo();
  const record_type = '正常';
  const status = '待签收';

  const info = run(
    `INSERT INTO orders (
      order_no, sku, product_name, quantity, amount,
      destination_country, tracking_no, status, record_type,
      evidence, remark, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [order_no, sku, product_name, quantity || 1, amount || 0,
      destination_country, tracking_no, status, record_type,
      evidence, remark, operator]
  );

  run(
    `INSERT INTO operation_logs (
      order_id, order_no, operation_type, from_status, to_status,
      operator, operator_role, evidence, exception_reason, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [info.lastInsertRowid, order_no, '订单登记', null, status,
      operator, operator_role, evidence, null, remark || '订单登记创建']
  );

  ctx.status = 201;
  ctx.body = {
    success: true,
    data: {
      id: info.lastInsertRowid,
      order_no
    },
    message: '订单创建成功'
  };
});

router.put('/:id/status', async (ctx) => {
  const { id } = ctx.params;
  const {
    status, operation_type, evidence, exception_reason, remark,
    record_type, operator = '李仓配', operator_role = '仓配主管'
  } = ctx.request.body;

  if (!VALID_STATUSES.includes(status)) {
    ctx.status = 400;
    ctx.body = { success: false, message: '无效的订单状态' };
    return;
  }

  if (!operation_type) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请指定操作类型（订单登记/过程核验/复核归档）' };
    return;
  }

  const permCheck = validateRolePermission(operator_role, operation_type);
  if (!permCheck.valid) {
    ctx.status = 403;
    ctx.body = { success: false, message: permCheck.message };
    return;
  }

  const order = queryOne('SELECT * FROM orders WHERE id = ?', [id]);

  if (!order) {
    ctx.status = 404;
    ctx.body = { success: false, message: '订单不存在' };
    return;
  }

  const from_status = order.status;
  const to_status = status;

  const statusCheck = validateStatusTransition(operator_role, operation_type, from_status, to_status);
  if (!statusCheck.valid) {
    ctx.status = 400;
    ctx.body = { success: false, message: statusCheck.message };
    return;
  }

  const updateFields = ['status = ?', 'updated_at = CURRENT_TIMESTAMP'];
  const updateParams = [status];

  if (evidence !== undefined) {
    updateFields.push('evidence = ?');
    updateParams.push(evidence);
  }
  if (exception_reason !== undefined) {
    updateFields.push('exception_reason = ?');
    updateParams.push(exception_reason);
  }
  if (record_type && VALID_RECORD_TYPES.includes(record_type)) {
    updateFields.push('record_type = ?');
    updateParams.push(record_type);
  }
  if (remark !== undefined) {
    updateFields.push('remark = ?');
    updateParams.push(remark);
  }

  updateParams.push(id);

  run(`UPDATE orders SET ${updateFields.join(', ')} WHERE id = ?`, updateParams);

  run(
    `INSERT INTO operation_logs (
      order_id, order_no, operation_type, from_status, to_status,
      operator, operator_role, evidence, exception_reason, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, order.order_no, operation_type,
      from_status, to_status,
      operator, operator_role,
      evidence || order.evidence,
      exception_reason || order.exception_reason,
      remark || '']
  );

  ctx.body = {
    success: true,
    message: `${operation_type}完成，状态更新成功`
  };
});

router.put('/:id', async (ctx) => {
  const { id } = ctx.params;
  const body = ctx.request.body;
  const {
    sku, product_name, quantity, amount, destination_country,
    tracking_no, evidence, exception_reason, remark,
    status, record_type,
    operator = '张运营', operator_role = '运营专员', operation_type = '信息更新'
  } = body;

  const permCheck = validateRolePermission(operator_role, operation_type);
  if (!permCheck.valid) {
    ctx.status = 403;
    ctx.body = { success: false, message: permCheck.message };
    return;
  }

  const order = queryOne('SELECT * FROM orders WHERE id = ?', [id]);

  if (!order) {
    ctx.status = 404;
    ctx.body = { success: false, message: '订单不存在' };
    return;
  }

  const from_status = order.status;
  let to_status = from_status;

  if (status && status !== from_status) {
    if (!VALID_STATUSES.includes(status)) {
      ctx.status = 400;
      ctx.body = { success: false, message: '无效的订单状态' };
      return;
    }
    const statusCheck = validateStatusTransition(operator_role, operation_type, from_status, status);
    if (!statusCheck.valid) {
      ctx.status = 400;
      ctx.body = { success: false, message: statusCheck.message };
      return;
    }
    to_status = status;
  }

  if (record_type && !VALID_RECORD_TYPES.includes(record_type)) {
    ctx.status = 400;
    ctx.body = { success: false, message: '无效的记录类型' };
    return;
  }

  const updateFields = [];
  const updateParams = [];

  if (sku !== undefined) { updateFields.push('sku = ?'); updateParams.push(sku); }
  if (product_name !== undefined) { updateFields.push('product_name = ?'); updateParams.push(product_name); }
  if (quantity !== undefined) { updateFields.push('quantity = ?'); updateParams.push(quantity); }
  if (amount !== undefined) { updateFields.push('amount = ?'); updateParams.push(amount); }
  if (destination_country !== undefined) { updateFields.push('destination_country = ?'); updateParams.push(destination_country); }
  if (tracking_no !== undefined) { updateFields.push('tracking_no = ?'); updateParams.push(tracking_no); }
  if (evidence !== undefined) { updateFields.push('evidence = ?'); updateParams.push(evidence); }
  if (exception_reason !== undefined) { updateFields.push('exception_reason = ?'); updateParams.push(exception_reason); }
  if (remark !== undefined) { updateFields.push('remark = ?'); updateParams.push(remark); }
  if (status !== undefined && status !== from_status) { updateFields.push('status = ?'); updateParams.push(status); }
  if (record_type !== undefined) { updateFields.push('record_type = ?'); updateParams.push(record_type); }

  if (updateFields.length === 0) {
    ctx.body = { success: true, message: '无更新内容' };
    return;
  }

  updateFields.push('updated_at = CURRENT_TIMESTAMP');
  updateParams.push(id);

  run(`UPDATE orders SET ${updateFields.join(', ')} WHERE id = ?`, updateParams);

  run(
    `INSERT INTO operation_logs (
      order_id, order_no, operation_type, from_status, to_status,
      operator, operator_id, operator_role, evidence, exception_reason, remark,
      operation_stage, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, (SELECT id FROM users WHERE name = ? LIMIT 1), ?, ?, ?, ?, ?, ?)`,
    [id, order.order_no, operation_type,
      from_status, to_status,
      operator, operator, operator_role,
      evidence !== undefined ? evidence : order.evidence,
      exception_reason !== undefined ? exception_reason : order.exception_reason,
      remark || (to_status !== from_status ? '订单登记：状态已更新' : '订单信息更新'),
      '登记',
      '192.168.1.101']
  );

  ctx.body = {
    success: true,
    message: '订单更新成功'
  };
});

router.post('/batch-status', async (ctx) => {
  const { ids, status, operation_type, evidence, exception_reason, remark, record_type, operator, operator_role } = ctx.request.body;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请选择要操作的订单' };
    return;
  }

  if (!VALID_STATUSES.includes(status)) {
    ctx.status = 400;
    ctx.body = { success: false, message: '无效的订单状态' };
    return;
  }

  if (operator_role) {
    const permCheck = validateRolePermission(operator_role, operation_type || '批量状态变更');
    if (!permCheck.valid) {
      ctx.status = 403;
      ctx.body = { success: false, message: permCheck.message };
      return;
    }
  }

  const placeholders = ids.map(() => '?').join(',');
  const orders = query(`SELECT * FROM orders WHERE id IN (${placeholders})`, ids);

  const failedOrders = [];
  const successOrders = [];

  transaction(() => {
    orders.forEach(order => {
      if (operator_role && operation_type) {
        const statusCheck = validateStatusTransition(operator_role, operation_type, order.status, status);
        if (!statusCheck.valid) {
          failedOrders.push({
            order_no: order.order_no,
            reason: statusCheck.message
          });
          return;
        }
      }

      run(
        `UPDATE orders SET
          status = ?,
          evidence = COALESCE(?, evidence),
          exception_reason = COALESCE(?, exception_reason),
          record_type = COALESCE(?, record_type),
          remark = COALESCE(?, remark),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [status, evidence || null, exception_reason || null,
          record_type || null, remark || null, order.id]
      );

      run(
        `INSERT INTO operation_logs (
          order_id, order_no, operation_type, from_status, to_status,
          operator, operator_role, evidence, exception_reason, remark
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [order.id, order.order_no, operation_type || '批量状态变更',
          order.status, status,
          operator || '系统', operator_role || '系统',
          evidence, exception_reason, remark]
      );

      successOrders.push(order.order_no);
    });
  });

  if (failedOrders.length > 0) {
    ctx.body = {
      success: false,
      message: `部分订单更新失败`,
      data: {
        success: successOrders,
        failed: failedOrders
      }
    };
  } else {
    ctx.body = {
      success: true,
      message: `批量更新成功，共 ${successOrders.length} 条订单`
    };
  }
});

module.exports = router;
module.exports.decorateOrder = decorateOrder;
module.exports.getOrderStage = getOrderStage;
module.exports.getResponsiblePerson = getResponsiblePerson;
module.exports.getRecordTypeSummary = getRecordTypeSummary;
