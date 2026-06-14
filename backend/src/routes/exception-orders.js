const Router = require('@koa/router');
const dayjs = require('dayjs');
const { getDb } = require('../db');
const {
  authMiddleware,
  permissionMiddleware,
  validateStatusTransition,
  validateRoleForAction,
  validateEvidenceComplete
} = require('../middleware/auth');
const {
  STATUS,
  ROLES,
  ACTIONS,
  ROLE_NAMES,
  STATUS_NAMES
} = require('../utils/constants');
const { enrichOrder, buildOrderQuery } = require('../utils/order-utils');

const router = new Router({ prefix: '/api/exception-orders' });

function generateOrderNo() {
  const dateStr = dayjs().format('YYYYMMDD');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `EXC${dateStr}${random}`;
}

function validateOrderData(data) {
  const errors = [];
  if (!data.transport_order_no) errors.push('运输单号不能为空');
  if (!data.customer_name) errors.push('客户名称不能为空');
  if (!data.exception_type) errors.push('异常类型不能为空');
  if (!data.description) errors.push('异常描述不能为空');
  if (!data.due_date) errors.push('要求完成日期不能为空');
  return errors;
}

router.get('/', authMiddleware, permissionMiddleware('view'), async (ctx) => {
  const { user } = ctx.state;
  const {
    page = 1,
    page_size = 20,
    keyword = '',
    status = '',
    exception_type = '',
    exception_level = '',
    due_status = '',
    date_from = '',
    date_to = '',
    sort_by = 'created_at',
    sort_order = 'desc'
  } = ctx.query;

  const { conditions, params } = buildOrderQuery(
    { keyword, status, exception_type, exception_level, due_status, date_from, date_to },
    user.role,
    user.id
  );

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const validSortColumns = ['created_at', 'updated_at', 'due_date', 'exception_level', 'status'];
  const validSortBy = validSortColumns.includes(sort_by) ? sort_by : 'created_at';
  const validSortOrder = sort_order === 'asc' ? 'ASC' : 'DESC';

  const db = getDb();

  const countSql = `SELECT COUNT(*) as total FROM exception_orders ${whereClause}`;
  const { total } = db.prepare(countSql).get(...params);

  const offset = (page - 1) * page_size;
  const listSql = `
    SELECT * FROM exception_orders 
    ${whereClause}
    ORDER BY ${validSortBy} ${validSortOrder}
    LIMIT ? OFFSET ?
  `;
  const orders = db.prepare(listSql).all(...params, parseInt(page_size), offset);

  const statusCounts = db.prepare(`
    SELECT status, COUNT(*) as count 
    FROM exception_orders 
    ${whereClause}
    GROUP BY status
  `).all(...params);

  const levelCounts = db.prepare(`
    SELECT exception_level, COUNT(*) as count 
    FROM exception_orders 
    ${whereClause}
    GROUP BY exception_level
  `).all(...params);

  ctx.body = {
    data: orders.map(enrichOrder),
    pagination: {
      page: parseInt(page),
      page_size: parseInt(page_size),
      total,
      total_pages: Math.ceil(total / page_size)
    },
    statistics: {
      by_status: statusCounts.reduce((acc, item) => {
        acc[item.status] = item.count;
        return acc;
      }, {}),
      by_level: levelCounts.reduce((acc, item) => {
        acc[item.exception_level] = item.count;
        return acc;
      }, {})
    }
  };
});

router.get('/statistics', authMiddleware, permissionMiddleware('view'), async (ctx) => {
  const { user } = ctx.state;
  const db = getDb();

  const { conditions, params } = buildOrderQuery({}, user.role, user.id);
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const stats = db.prepare(`
    SELECT 
      status,
      exception_level,
      COUNT(*) as count
    FROM exception_orders
    ${whereClause}
    GROUP BY status, exception_level
  `).all(...params);

  const now = dayjs();
  const overdueCount = db.prepare(`
    SELECT COUNT(*) as count FROM exception_orders
    ${whereClause}
    AND due_date < ?
    AND status != ?
  `).get(...params, now.format('YYYY-MM-DD HH:mm:ss'), STATUS.CLOSED).count;

  const warningCount = db.prepare(`
    SELECT COUNT(*) as count FROM exception_orders
    ${whereClause}
    AND due_date >= ? AND due_date <= ?
    AND status != ?
  `).get(
    ...params,
    now.format('YYYY-MM-DD HH:mm:ss'),
    now.add(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    STATUS.CLOSED
  ).count;

  const normalCount = db.prepare(`
    SELECT COUNT(*) as count FROM exception_orders
    ${whereClause}
    AND due_date > ?
    AND status != ?
  `).get(
    ...params,
    now.add(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
    STATUS.CLOSED
  ).count;

  ctx.body = {
    by_status: stats.reduce((acc, s) => {
      acc[s.status] = (acc[s.status] || 0) + s.count;
      return acc;
    }, {}),
    by_level: stats.reduce((acc, s) => {
      acc[s.exception_level] = (acc[s.exception_level] || 0) + s.count;
      return acc;
    }, {}),
    by_due: {
      normal: normalCount,
      warning: warningCount,
      overdue: overdueCount
    },
    total: stats.reduce((acc, s) => acc + s.count, 0)
  };
});

router.get('/:id', authMiddleware, permissionMiddleware('view'), async (ctx) => {
  const { id } = ctx.params;
  const { user } = ctx.state;
  const db = getDb();

  const order = db.prepare('SELECT * FROM exception_orders WHERE id = ?').get(id);
  if (!order) {
    ctx.status = 404;
    ctx.body = { error: '异常单不存在' };
    return;
  }

  const { conditions, params } = buildOrderQuery({}, user.role, user.id);
  const checkSql = `SELECT id FROM exception_orders WHERE id = ? ${conditions.length > 0 ? 'AND ' + conditions.join(' AND ') : ''}`;
  const hasAccess = db.prepare(checkSql).get(id, ...params);

  if (!hasAccess) {
    ctx.status = 403;
    ctx.body = { error: '您无权查看此异常单' };
    return;
  }

  const reasons = db.prepare(`
    SELECT r.*, u.real_name as identified_by_name
    FROM exception_reasons r
    LEFT JOIN users u ON r.identified_by = u.id
    WHERE r.exception_order_id = ?
    ORDER BY r.identified_at DESC
  `).all(id);

  const attachments = db.prepare(`
    SELECT a.*, u.real_name as uploaded_by_name
    FROM attachments a
    LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.exception_order_id = ?
    ORDER BY a.uploaded_at DESC
  `).all(id);

  const processingRecords = db.prepare(`
    SELECT * FROM processing_records
    WHERE exception_order_id = ?
    ORDER BY created_at DESC
  `).all(id).map((r) => ({
    ...r,
    from_status_name: r.from_status ? STATUS_NAMES[r.from_status] : '',
    to_status_name: r.to_status ? STATUS_NAMES[r.to_status] : '',
    handler_role_name: ROLE_NAMES[r.handler_role] || r.handler_role
  }));

  const auditNotes = db.prepare(`
    SELECT * FROM audit_notes
    WHERE exception_order_id = ?
    ORDER BY created_at DESC
  `).all(id);

  const evidenceChain = db.prepare(`
    SELECT * FROM evidence_chain
    WHERE exception_order_id = ?
    ORDER BY created_at ASC
  `).all(id);

  ctx.body = {
    ...enrichOrder(order),
    reasons,
    attachments,
    processing_records: processingRecords,
    audit_notes: auditNotes,
    evidence_chain: evidenceChain
  };
});

router.post('/', authMiddleware, permissionMiddleware('create'), async (ctx) => {
  const { user } = ctx.state;
  const data = ctx.request.body;

  const errors = validateOrderData(data);
  if (errors.length > 0) {
    ctx.status = 400;
    ctx.body = { error: '数据验证失败', details: errors };
    return;
  }

  const db = getDb();
  const orderNo = generateOrderNo();

  const result = db.prepare(`
    INSERT INTO exception_orders (
      order_no, transport_order_no, customer_name, exception_type,
      exception_level, description, status, current_handler,
      creator_id, creator_name, due_date, version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    orderNo,
    data.transport_order_no,
    data.customer_name,
    data.exception_type,
    data.exception_level || 'normal',
    data.description,
    STATUS.PENDING_DISPATCH,
    null,
    user.id,
    user.real_name,
    data.due_date
  );

  const orderId = result.lastInsertRowid;

  db.prepare(`
    INSERT INTO processing_records (
      exception_order_id, action, from_status, to_status,
      handler_id, handler_name, handler_role, remark,
      previous_version, new_version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId, ACTIONS.CREATE, null, STATUS.PENDING_DISPATCH,
    user.id, user.real_name, user.role, '创建运输异常单',
    null, 1
  );

  if (data.evidence_detention) {
    db.prepare(`
      INSERT INTO evidence_chain (
        exception_order_id, stage, evidence_type, evidence_content,
        is_complete, completed_at, operator_id, operator_name
      ) VALUES (?, 'detention', ?, ?, 1, ?, ?, ?)
    `).run(
      orderId,
      data.evidence_detention.type || 'detention_note',
      data.evidence_detention.content,
      dayjs().format('YYYY-MM-DD HH:mm:ss'),
      user.id,
      user.real_name
    );
  }

  if (data.reasons && data.reasons.length > 0) {
    const insertReason = db.prepare(`
      INSERT INTO exception_reasons (
        exception_order_id, reason_type, reason_detail,
        responsible_party, identified_by
      ) VALUES (?, ?, ?, ?, ?)
    `);
    data.reasons.forEach((r) => {
      insertReason.run(orderId, r.reason_type, r.reason_detail, r.responsible_party, user.id);
    });
  }

  const newOrder = db.prepare('SELECT * FROM exception_orders WHERE id = ?').get(orderId);
  ctx.status = 201;
  ctx.body = enrichOrder(newOrder);
});

router.put('/:id/action', authMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const { user } = ctx.state;
  const { action, to_status, remark, version, evidence, reasons } = ctx.request.body;

  const db = getDb();

  const order = db.prepare('SELECT * FROM exception_orders WHERE id = ?').get(id);
  if (!order) {
    ctx.status = 404;
    ctx.body = { error: '异常单不存在' };
    return;
  }

  if (version === undefined || version !== order.version) {
    ctx.status = 409;
    ctx.body = {
      error: '版本冲突',
      details: `当前版本为 ${order.version}，您提交的版本为 ${version}，请刷新页面后重试`
    };
    return;
  }

  if (!validateRoleForAction(user.role, action, order.status)) {
    ctx.status = 403;
    ctx.body = {
      error: '无权执行此操作',
      details: `当前角色 [${ROLE_NAMES[user.role]}] 无法在 [${STATUS_NAMES[order.status]}] 状态下执行此操作`
    };
    return;
  }

  if (to_status && to_status !== order.status) {
    if (!validateStatusTransition(order.status, to_status)) {
      ctx.status = 400;
      ctx.body = {
        error: '状态转换不合法',
        details: `无法从 [${STATUS_NAMES[order.status]}] 转换到 [${STATUS_NAMES[to_status]}]`
      };
      return;
    }
  }

  if ((action === ACTIONS.CLOSE || action === ACTIONS.REVIEW) && order.status !== STATUS.CLOSED) {
    const evidenceCheck = validateEvidenceComplete(order.id);
    if (!evidenceCheck.complete) {
      ctx.status = 400;
      ctx.body = {
        error: '证据链不完整，无法关闭',
        details: `缺少以下证据: ${evidenceCheck.missing.join('、')}`
      };
      return;
    }
  }

  if (action === ACTIONS.RETURN && (!remark || remark.length < 10)) {
    ctx.status = 400;
    ctx.body = {
      error: '退回原因不能为空',
      details: '退回原因至少需要10个字符，请详细说明需要补充的内容'
    };
    return;
  }

  if (order.status === STATUS.CLOSED) {
    ctx.status = 400;
    ctx.body = { error: '已关闭的异常单无法再进行操作' };
    return;
  }

  const newVersion = order.version + 1;
  const newStatus = to_status || order.status;

  const transaction = db.transaction(() => {
    let currentHandler = order.current_handler;
    if (action === ACTIONS.DISPATCH) {
      currentHandler = user.real_name;
    } else if (action === ACTIONS.RETURN && order.creator_name) {
      currentHandler = order.creator_name;
    } else if (action === ACTIONS.SUPPLEMENT) {
      currentHandler = user.real_name;
    }

    let actualCloseDate = null;
    if (newStatus === STATUS.CLOSED) {
      actualCloseDate = dayjs().format('YYYY-MM-DD HH:mm:ss');
    }

    db.prepare(`
      UPDATE exception_orders
      SET status = ?,
          current_handler = ?,
          version = ?,
          actual_close_date = COALESCE(?, actual_close_date),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND version = ?
    `).run(newStatus, currentHandler, newVersion, actualCloseDate, id, version);

    db.prepare(`
      INSERT INTO processing_records (
        exception_order_id, action, from_status, to_status,
        handler_id, handler_name, handler_role, remark,
        previous_version, new_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, action, order.status, newStatus,
      user.id, user.real_name, user.role, remark || '',
      version, newVersion
    );

    if (evidence && evidence.stage) {
      const existing = db.prepare(`
        SELECT id FROM evidence_chain 
        WHERE exception_order_id = ? AND stage = ?
      `).get(id, evidence.stage);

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
          evidence.type || 'note',
          evidence.content,
          dayjs().format('YYYY-MM-DD HH:mm:ss'),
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
          id, evidence.stage, evidence.type || 'note', evidence.content,
          dayjs().format('YYYY-MM-DD HH:mm:ss'),
          user.id, user.real_name
        );
      }
    }

    if (reasons && reasons.length > 0) {
      db.prepare('DELETE FROM exception_reasons WHERE exception_order_id = ?').run(id);
      const insertReason = db.prepare(`
        INSERT INTO exception_reasons (
          exception_order_id, reason_type, reason_detail,
          responsible_party, identified_by
        ) VALUES (?, ?, ?, ?, ?)
      `);
      reasons.forEach((r) => {
        insertReason.run(id, r.reason_type, r.reason_detail, r.responsible_party, user.id);
      });
    }

    if (remark && (action === ACTIONS.REVIEW || action === ACTIONS.CLOSE || action === ACTIONS.RETURN)) {
      db.prepare(`
        INSERT INTO audit_notes (
          exception_order_id, note_type, content,
          author_id, author_name
        ) VALUES (?, ?, ?, ?, ?)
      `).run(id, `${action}_note`, remark, user.id, user.real_name);
    }
  });

  try {
    transaction();
    const updatedOrder = db.prepare('SELECT * FROM exception_orders WHERE id = ?').get(id);
    ctx.body = {
      success: true,
      message: '操作成功',
      data: enrichOrder(updatedOrder)
    };
  } catch (error) {
    ctx.status = 500;
    ctx.body = { error: '操作失败', details: error.message };
  }
});

module.exports = router;
