const Router = require('koa-router');
const db = require('../database/db');
const dayjs = require('dayjs');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');
const { getStatusName } = require('../utils/stateMachine');

const router = new Router({ prefix: '/api/import' });

router.get('/batches', authMiddleware, async (ctx) => {
  const { page = 1, pageSize = 10, source, keyword } = ctx.query;

  let where = [];
  let params = [];

  if (source) {
    where.push('source = ?');
    params.push(source);
  }

  if (keyword) {
    where.push('(batch_no LIKE ? OR remark LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw);
  }

  const whereSql = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) as total FROM import_batches ${whereSql}`).get(...params).total;

  const offset = (page - 1) * pageSize;
  const list = db.prepare(`
    SELECT * FROM import_batches
    ${whereSql}
    ORDER BY import_time DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(pageSize), offset);

  ctx.body = {
    code: 200,
    data: {
      list,
      total,
      page: Number(page),
      pageSize: Number(pageSize)
    }
  };
});

router.get('/batches/:batchNo/orders', authMiddleware, async (ctx) => {
  const { batchNo } = ctx.params;

  const orders = db.prepare(`
    SELECT * FROM equipment_orders
    WHERE batch_no = ?
    ORDER BY created_at DESC
  `).all(batchNo);

  const formattedOrders = orders.map(o => ({
    ...o,
    statusName: getStatusName(o.status)
  }));

  const batch = db.prepare('SELECT * FROM import_batches WHERE batch_no = ?').get(batchNo);

  ctx.body = {
    code: 200,
    data: {
      batch,
      orders: formattedOrders
    }
  };
});

router.post('/equipment-orders', authMiddleware, roleMiddleware('registrar'), async (ctx) => {
  const user = ctx.state.user;
  const { orders, source = 'offline_import', batchRemark = '' } = ctx.request.body;

  if (!orders || !Array.isArray(orders) || orders.length === 0) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '导入数据不能为空' };
    return;
  }

  const batchNo = 'IMP' + dayjs().format('YYYYMMDDHHmmss');

  const insertBatch = db.prepare(`
    INSERT INTO import_batches 
    (batch_no, source, import_type, total_count, success_count, fail_count, import_user, remark)
    VALUES (?, ?, 'equipment_order', ?, 0, 0, ?, ?)
  `);

  insertBatch.run(batchNo, source, orders.length, user.realName, batchRemark);

  const results = [];
  let successCount = 0;
  let failCount = 0;

  const insertOrder = db.prepare(`
    INSERT INTO equipment_orders 
    (order_no, title, applicant, applicant_dept, applicant_phone, venue, borrow_date, return_date, deadline, priority, status, current_handler, responsible_person, registrar, borrow_purpose, equipment_count, total_value, batch_no, source, offline_ledger_no, created_by, updated_by)
    VALUES 
    (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertItem = db.prepare(`
    INSERT INTO equipment_items 
    (order_id, order_no, equipment_name, equipment_code, specification, quantity, unit, unit_price, total_price, borrow_condition, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < orders.length; i++) {
    const orderData = orders[i];
    
    try {
      if (!orderData.title || !orderData.applicant || !orderData.venue || !orderData.borrow_date) {
        results.push({ index: i, success: false, message: '必填项缺失' });
        failCount++;
        continue;
      }

      if (orderData.offline_ledger_no) {
        const existing = db.prepare(`
          SELECT * FROM equipment_orders 
          WHERE offline_ledger_no = ? AND source = 'offline_import'
        `).get(orderData.offline_ledger_no);

        if (existing) {
          const exception = {
            order_id: existing.id,
            order_no: existing.order_no,
            exception_type: 'duplicate_import',
            exception_code: 'E005',
            exception_message: `离线台账编号重复：${orderData.offline_ledger_no}`,
            operator: user.realName,
            operator_role: user.role,
            evidence_type: 'duplicate_check'
          };
          db.prepare(`
            INSERT INTO exception_logs 
            (order_id, order_no, exception_type, exception_code, exception_message, operator, operator_role, evidence_type)
            VALUES (@order_id, @order_no, @exception_type, @exception_code, @exception_message, @operator, @operator_role, @evidence_type)
          `).run(exception);

          results.push({ 
            index: i, 
            success: false, 
            message: '离线台账编号重复，已存在相同记录',
            offlineLedgerNo: orderData.offline_ledger_no
          });
          failCount++;
          continue;
        }
      }

      if (orderData.offline_ledger_no) {
        const conflictCheck = db.prepare(`
          SELECT * FROM equipment_orders 
          WHERE offline_ledger_no = ?
        `).get(orderData.offline_ledger_no);

        if (conflictCheck && conflictCheck.source === 'manual_create') {
          const exception = {
            order_id: conflictCheck.id,
            order_no: conflictCheck.order_no,
            exception_type: 'online_offline_conflict',
            exception_code: 'E002',
            exception_message: `线上线下数据冲突：台账${orderData.offline_ledger_no}`,
            operator: user.realName,
            operator_role: user.role,
            evidence_type: 'conflict_report'
          };
          db.prepare(`
            INSERT INTO exception_logs 
            (order_id, order_no, exception_type, exception_code, exception_message, operator, operator_role, evidence_type)
            VALUES (@order_id, @order_no, @exception_type, @exception_code, @exception_message, @operator, @operator_role, @evidence_type)
          `).run(exception);

          results.push({ 
            index: i, 
            success: false, 
            message: '线上线下数据冲突，已记录异常',
            offlineLedgerNo: orderData.offline_ledger_no
          });
          failCount++;
          continue;
        }
      }

      const orderNo = 'EQ' + dayjs().format('YYYYMMDD') + Math.floor(Math.random() * 10000).toString().padStart(4, '0') + i;

      const result = insertOrder.run(
        orderNo,
        orderData.title,
        orderData.applicant,
        orderData.applicant_dept || '',
        orderData.applicant_phone || '',
        orderData.venue,
        orderData.borrow_date,
        orderData.return_date || null,
        orderData.deadline || null,
        orderData.priority || 'normal',
        null,
        user.realName,
        user.realName,
        orderData.borrow_purpose || '',
        0,
        0,
        batchNo,
        source,
        orderData.offline_ledger_no || '',
        user.realName,
        user.realName
      );

      const orderId = result.lastInsertRowid;

      let totalQty = 0;
      let totalValue = 0;

      if (orderData.items && orderData.items.length > 0) {
        orderData.items.forEach(item => {
          const unitPrice = Number(item.unit_price) || 0;
          const qty = Number(item.quantity) || 0;
          const totalPrice = unitPrice * qty;
          
          insertItem.run(
            orderId,
            orderNo,
            item.equipment_name,
            item.equipment_code || '',
            item.specification || '',
            qty,
            item.unit || '',
            unitPrice,
            totalPrice,
            item.borrow_condition || '',
            item.remark || ''
          );
          
          totalQty += qty;
          totalValue += totalPrice;
        });

        db.prepare('UPDATE equipment_orders SET equipment_count = ?, total_value = ? WHERE id = ?')
          .run(totalQty, totalValue, orderId);
      }

      db.prepare(`
        INSERT INTO audit_logs 
        (order_id, order_no, action, operator, operator_role, audit_remark)
        VALUES (?, ?, '批量导入', ?, 'registrar', '导入创建')
      `).run(orderId, orderNo, user.realName);

      results.push({
        index: i,
        success: true,
        orderNo,
        message: '导入成功'
      });
      successCount++;

    } catch (err) {
      results.push({ index: i, success: false, message: err.message });
      failCount++;
    }
  }

  db.prepare(`
    UPDATE import_batches 
    SET success_count = ?, fail_count = ?
    WHERE batch_no = ?
  `).run(successCount, failCount, batchNo);

  ctx.body = {
    code: 200,
    message: `批量导入完成：成功${successCount}条，失败${failCount}条`,
    data: {
      batchNo,
      total: orders.length,
      successCount,
      failCount,
      results
    }
  };
});

module.exports = router;
