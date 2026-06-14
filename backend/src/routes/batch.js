const Router = require('@koa/router');
const dayjs = require('dayjs');
const { getDb } = require('../db');
const {
  authMiddleware,
  validateStatusTransition,
  validateRoleForAction,
  validateEvidenceComplete
} = require('../middleware/auth');
const {
  STATUS,
  ACTIONS,
  ROLE_NAMES,
  STATUS_NAMES
} = require('../utils/constants');
const { enrichOrder, buildOrderQuery } = require('../utils/order-utils');

const router = new Router({ prefix: '/api/batch' });

function validateSingleOrder(db, order, action, to_status, version, user, remark) {
  const errors = [];

  if (version === undefined) {
    errors.push('缺少版本号');
  } else if (version !== order.version) {
    errors.push(`版本冲突：当前版本 ${order.version}，提交版本 ${version}`);
  }

  if (!validateRoleForAction(user.role, action, order.status)) {
    errors.push(`角色 [${ROLE_NAMES[user.role]}] 无法在 [${STATUS_NAMES[order.status]}] 状态下执行此操作`);
  }

  if (to_status && to_status !== order.status) {
    if (!validateStatusTransition(order.status, to_status)) {
      errors.push(`无法从 [${STATUS_NAMES[order.status]}] 转换到 [${STATUS_NAMES[to_status]}]`);
    }
  }

  if ((action === ACTIONS.CLOSE || action === ACTIONS.REVIEW) && order.status !== STATUS.CLOSED) {
    const evidenceCheck = validateEvidenceComplete(order.id);
    if (!evidenceCheck.complete) {
      errors.push(`证据链不完整，缺少: ${evidenceCheck.missing.join('、')}`);
    }
  }

  if (action === ACTIONS.RETURN && (!remark || remark.length < 10)) {
    errors.push('退回原因至少需要10个字符');
  }

  if (order.status === STATUS.CLOSED) {
    errors.push('已关闭的异常单无法再操作');
  }

  return errors;
}

router.post('/process', authMiddleware, async (ctx) => {
  const { user } = ctx.state;
  const { items, action, to_status, remark, evidence, reasons } = ctx.request.body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    ctx.status = 400;
    ctx.body = { error: '请选择要批量处理的单据' };
    return;
  }

  if (!action) {
    ctx.status = 400;
    ctx.body = { error: '请指定操作类型' };
    return;
  }

  const db = getDb();
  const results = [];
  let successCount = 0;
  let failCount = 0;

  const ids = items.map((item) => item.id);
  const placeholders = ids.map(() => '?').join(',');
  const orders = db.prepare(`
    SELECT * FROM exception_orders 
    WHERE id IN (${placeholders})
  `).all(...ids);

  const orderMap = new Map(orders.map((o) => [o.id, o]));

  const { conditions, params } = buildOrderQuery({}, user.role, user.id);
  const accessCheckSql = `
    SELECT id FROM exception_orders 
    WHERE id = ? ${conditions.length > 0 ? 'AND ' + conditions.join(' AND ') : ''}
  `;

  for (const item of items) {
    const order = orderMap.get(item.id);
    const result = {
      id: item.id,
      order_no: order?.order_no || `ID:${item.id}`,
      success: false,
      errors: [],
      message: ''
    };

    if (!order) {
      result.errors.push('异常单不存在');
      result.message = '处理失败：异常单不存在';
      failCount++;
      results.push(result);
      continue;
    }

    const hasAccess = db.prepare(accessCheckSql).get(item.id, ...params);
    if (!hasAccess) {
      result.errors.push('您无权处理此单据');
      result.message = '处理失败：权限不足';
      failCount++;
      results.push(result);
      continue;
    }

    const validationErrors = validateSingleOrder(
      db, order, action, to_status, item.version, user, remark
    );

    if (validationErrors.length > 0) {
      result.errors = validationErrors;
      result.message = `处理失败：${validationErrors[0]}`;
      failCount++;
      results.push(result);
      continue;
    }

    const itemEvidence = item.evidence || evidence;
    const itemReasons = item.reasons || reasons;

    try {
      const transaction = db.transaction(() => {
        const newVersion = order.version + 1;
        const newStatus = to_status || order.status;

        let currentHandler = order.current_handler;
        if (action === ACTIONS.DISPATCH) {
          currentHandler = user.real_name;
        } else if (action === ACTIONS.RETURN && order.creator_name) {
          currentHandler = order.creator_name;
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
        `).run(newStatus, currentHandler, newVersion, actualCloseDate, order.id, item.version);

        db.prepare(`
          INSERT INTO processing_records (
            exception_order_id, action, from_status, to_status,
            handler_id, handler_name, handler_role, remark,
            previous_version, new_version
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          order.id, action, order.status, newStatus,
          user.id, user.real_name, user.role,
          (item.remark || remark || ''),
          item.version, newVersion
        );

        if (itemEvidence && itemEvidence.stage) {
          const existing = db.prepare(`
            SELECT id FROM evidence_chain 
            WHERE exception_order_id = ? AND stage = ?
          `).get(order.id, itemEvidence.stage);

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
              itemEvidence.type || 'note',
              itemEvidence.content,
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
              order.id, itemEvidence.stage,
              itemEvidence.type || 'note',
              itemEvidence.content,
              dayjs().format('YYYY-MM-DD HH:mm:ss'),
              user.id,
              user.real_name
            );
          }
        }

        if (itemReasons && itemReasons.length > 0) {
          db.prepare('DELETE FROM exception_reasons WHERE exception_order_id = ?').run(order.id);
          const insertReason = db.prepare(`
            INSERT INTO exception_reasons (
              exception_order_id, reason_type, reason_detail,
              responsible_party, identified_by
            ) VALUES (?, ?, ?, ?, ?)
          `);
          itemReasons.forEach((r) => {
            insertReason.run(order.id, r.reason_type, r.reason_detail, r.responsible_party, user.id);
          });
        }

        if ((item.remark || remark) && (action === ACTIONS.REVIEW || action === ACTIONS.CLOSE || action === ACTIONS.RETURN)) {
          db.prepare(`
            INSERT INTO audit_notes (
              exception_order_id, note_type, content,
              author_id, author_name
            ) VALUES (?, ?, ?, ?, ?)
          `).run(order.id, `${action}_note`, (item.remark || remark), user.id, user.real_name);
        }
      });

      transaction();

      const updatedOrder = db.prepare('SELECT * FROM exception_orders WHERE id = ?').get(order.id);
      result.success = true;
      result.message = '处理成功';
      result.data = enrichOrder(updatedOrder);
      successCount++;
    } catch (error) {
      result.errors.push(`系统错误: ${error.message}`);
      result.message = '处理失败：系统异常';
      failCount++;
    }

    results.push(result);
  }

  ctx.body = {
    success: true,
    summary: {
      total: items.length,
      success: successCount,
      failed: failCount
    },
    results
  };
});

module.exports = router;
