const Router = require('koa-router');
const db = require('../database/db');
const dayjs = require('dayjs');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');
const { getStatusName } = require('../utils/stateMachine');
const { addProcessingRecord, addAuditLog, addExceptionLog } = require('../services/orderService');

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
  const { orders, source = 'offline_import', batchRemark = '', allowOverwrite = false } = ctx.request.body;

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

  const logImportFailure = (orderId, orderNo, type, code, message, evidence) => {
    addExceptionLog(orderId, orderNo, type, code, message, user.realName, user.role, evidence, batchNo);

    addProcessingRecord(
      orderId, orderNo, '导入失败', null, null,
      user.realName, user.role,
      `${code}: ${message}`, 1
    );

    addAuditLog(
      orderId, orderNo, '导入异常',
      user.realName, user.role, message, batchNo
    );
  };

  for (let i = 0; i < orders.length; i++) {
    const orderData = orders[i];
    const rowNo = i + 1;
    
    try {
      if (!orderData.title || !orderData.applicant || !orderData.venue || !orderData.borrow_date) {
        logImportFailure(null, orderData.order_no || `ROW${rowNo}`, 'validation_error', 'E003', 
          `第${rowNo}行：必填项缺失（标题/申请人/场馆/借用日期）`, 'import_validation');
        results.push({ 
          index: i, 
          rowNo,
          success: false, 
          message: '必填项缺失',
          errorCode: 'E003',
          errorType: 'validation_error'
        });
        failCount++;
        continue;
      }

      if (orderData.offline_ledger_no) {
        const existingAll = db.prepare(`
          SELECT * FROM equipment_orders 
          WHERE offline_ledger_no = ?
        `).all(orderData.offline_ledger_no);

        if (existingAll.length > 0) {
          const existingSameSource = existingAll.filter(e => e.source === source);
          const existingDiffSource = existingAll.filter(e => e.source !== source);

          if (existingSameSource.length > 0) {
            const existing = existingSameSource[0];
            logImportFailure(existing.id, existing.order_no, 'duplicate_import', 'E005', 
              `第${rowNo}行：重复回填，离线台账${orderData.offline_ledger_no}已通过${source === 'offline_import' ? '离线导入' : '线上录入'}创建`, 
              'duplicate_check');
            results.push({ 
              index: i, 
              rowNo,
              success: false, 
              message: `离线台账编号重复，已存在相同来源记录（单据号：${existing.order_no}）`,
              offlineLedgerNo: orderData.offline_ledger_no,
              existingOrderNo: existing.order_no,
              errorCode: 'E005',
              errorType: 'duplicate_import'
            });
            failCount++;
            continue;
          }

          if (existingDiffSource.length > 0) {
            const existing = existingDiffSource[0];
            logImportFailure(existing.id, existing.order_no, 'online_offline_conflict', 'E002', 
              `第${rowNo}行：线上线下冲突，台账${orderData.offline_ledger_no}已通过${existing.source === 'manual_create' ? '线上手工' : '其他渠道'}创建，来源：${existing.source}`, 
              'conflict_report');
            results.push({ 
              index: i, 
              rowNo,
              success: false, 
              message: `线上线下数据冲突，已存在不同来源记录（单据号：${existing.order_no}，来源：${existing.source}）`,
              offlineLedgerNo: orderData.offline_ledger_no,
              existingOrderNo: existing.order_no,
              existingSource: existing.source,
              errorCode: 'E002',
              errorType: 'online_offline_conflict'
            });
            failCount++;
            continue;
          }
        }
      }

      if (orderData.order_no) {
        const existingOrder = db.prepare(`
          SELECT * FROM equipment_orders 
          WHERE order_no = ?
        `).get(orderData.order_no);

        if (existingOrder) {
          if (!allowOverwrite) {
            logImportFailure(existingOrder.id, existingOrder.order_no, 'overwrite_blocked', 'E006', 
              `第${rowNo}行：覆盖请求被拦截，单据号${orderData.order_no}已存在，如需覆盖请勾选"允许覆盖"`, 
              'overwrite_protection');
            results.push({ 
              index: i, 
              rowNo,
              success: false, 
              message: `覆盖请求被拦截，单据号已存在（单据号：${existingOrder.order_no}），如需覆盖请启用覆盖选项`,
              existingOrderNo: existingOrder.order_no,
              errorCode: 'E006',
              errorType: 'overwrite_blocked'
            });
            failCount++;
            continue;
          } else {
            db.prepare('DELETE FROM equipment_orders WHERE id = ?').run(existingOrder.id);
            db.prepare('DELETE FROM equipment_items WHERE order_id = ?').run(existingOrder.id);
            db.prepare('DELETE FROM processing_records WHERE order_id = ?').run(existingOrder.id);
            db.prepare('DELETE FROM attachments WHERE order_id = ?').run(existingOrder.id);
            logImportFailure(existingOrder.id, existingOrder.order_no, 'overwrite_performed', 'E007', 
              `第${rowNo}行：已覆盖原有单据${existingOrder.order_no}`, 
              'overwrite_execution');
          }
        }
      }

      if (orderData.borrow_date && orderData.return_date) {
        if (dayjs(orderData.return_date).isBefore(orderData.borrow_date)) {
          logImportFailure(null, orderData.order_no || `ROW${rowNo}`, 'validation_error', 'E003', 
            `第${rowNo}行：归还日期不能早于借用日期`, 
            'date_validation');
          results.push({ 
            index: i, 
            rowNo,
            success: false, 
            message: '归还日期不能早于借用日期',
            errorCode: 'E003',
            errorType: 'date_validation'
          });
          failCount++;
          continue;
        }
      }

      const orderNo = orderData.order_no || 'EQ' + dayjs().format('YYYYMMDD') + Math.floor(Math.random() * 10000).toString().padStart(4, '0') + i;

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
      let itemIndex = 0;

      if (orderData.items && orderData.items.length > 0) {
        for (const item of orderData.items) {
          itemIndex++;
          if (!item.equipment_name || !item.quantity) {
            logImportFailure(orderId, orderNo, 'validation_error', 'E003', 
              `第${rowNo}行第${itemIndex}条器材：器材名称或数量缺失`, 
              'item_validation');
          }
          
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
        }

        db.prepare('UPDATE equipment_orders SET equipment_count = ?, total_value = ? WHERE id = ?')
          .run(totalQty, totalValue, orderId);
      }

      addAuditLog(orderId, orderNo, '批量导入', user.realName, user.role, '导入创建', batchNo);

      addProcessingRecord(
        orderId, orderNo, '创建单据', null, 'draft',
        user.realName, user.role, '批量导入创建', 1
      );

      db.prepare('UPDATE equipment_orders SET audit_remark = ? WHERE id = ?')
        .run('草稿', orderId);

      results.push({
        index: i,
        rowNo,
        success: true,
        orderNo,
        orderId,
        message: '导入成功',
        offlineLedgerNo: orderData.offline_ledger_no
      });
      successCount++;

    } catch (err) {
      logImportFailure(null, orderData?.order_no || `ROW${rowNo}`, 'system_error', 'E999', 
        `第${rowNo}行：${err.message}`, 
        'exception');
      results.push({ 
        index: i, 
        rowNo,
        success: false, 
        message: err.message || '系统错误',
        errorCode: 'E999',
        errorType: 'system_error'
      });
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
