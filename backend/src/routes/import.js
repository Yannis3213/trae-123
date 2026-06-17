const Router = require('koa-router');
const { db } = require('../db');
const { authMiddleware, roleMiddleware } = require('../auth');
const { parse } = require('csv-parse/sync');
const { v4: uuidv4 } = require('uuid');

const router = new Router({ prefix: '/api/import' });

router.get('/records', authMiddleware, async (ctx) => {
  const { page = 1, pageSize = 10 } = ctx.query;
  const offset = (page - 1) * pageSize;

  const total = db.prepare('SELECT COUNT(*) as cnt FROM import_records').get().cnt;
  const list = db.prepare(`
    SELECT ir.*, u.name as importer_name
    FROM import_records ir
    LEFT JOIN users u ON ir.imported_by = u.id
    ORDER BY ir.created_at DESC
    LIMIT ? OFFSET ?
  `).all(Number(pageSize), offset);

  ctx.body = { list, total, page: Number(page), pageSize: Number(pageSize) };
});

router.get('/records/:id/errors', authMiddleware, async (ctx) => {
  const errors = db.prepare(`
    SELECT * FROM import_errors
    WHERE import_record_id = ?
    ORDER BY row_no ASC
  `).all(ctx.params.id);

  ctx.body = errors;
});

router.post('/retry/:errorId', authMiddleware, roleMiddleware('dispatch_supervisor', 'customer_service', 'admin'), async (ctx) => {
  const error = db.prepare('SELECT * FROM import_errors WHERE id = ?').get(ctx.params.errorId);
  if (!error) {
    ctx.status = 404;
    ctx.body = { error: '错误记录不存在' };
    return;
  }

  let rawData;
  try {
    rawData = JSON.parse(error.raw_data || '{}');
  } catch (e) {
    rawData = {};
  }

  const { settlement_no, carrier, vehicle_no, driver, total_amount, evidence } = rawData;
  const user = ctx.state.user;

  if (!settlement_no || !carrier || !vehicle_no || !driver || !total_amount) {
    ctx.status = 400;
    ctx.body = { error: '数据不完整，无法重试' };
    return;
  }

  const existing = db.prepare('SELECT * FROM freight_settlements WHERE settlement_no = ?').get(settlement_no);

  try {
    if (existing) {
      const newVersion = existing.version + 1;
      db.prepare(`
        UPDATE freight_settlements
        SET carrier = ?, vehicle_no = ?, driver = ?, total_amount = COALESCE(?, total_amount),
            evidence = COALESCE(?, evidence), version = ?, updated_at = CURRENT_TIMESTAMP
        WHERE settlement_no = ?
      `).run(carrier, vehicle_no, driver, total_amount, evidence || null, newVersion, settlement_no);

      db.prepare(`INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, 'correction', ?, ?, '导入覆盖更新', ?, ?)`).run(
        existing.id, user.id, user.name, existing.status, existing.status
      );
    } else {
      const result = db.prepare(`
        INSERT INTO freight_settlements (settlement_no, carrier, vehicle_no, driver, total_amount, evidence, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(settlement_no, carrier, vehicle_no, driver, total_amount, evidence || '', user.id);

      db.prepare(`INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, 'create', ?, ?, '导入创建', NULL, 'pending_audit')`).run(
        result.lastInsertRowid, user.id, user.name
      );
    }

    db.prepare('UPDATE import_errors SET is_retried = 1 WHERE id = ?').run(ctx.params.errorId);

    const newErrorId = db.prepare(`
      INSERT INTO import_errors (import_record_id, row_no, settlement_no, error_type, error_message, raw_data, is_retried, retry_of)
      VALUES (?, ?, ?, 'retry_success', '重试成功', ?, 1, ?)
    `).run(error.import_record_id, error.row_no, settlement_no, error.raw_data, error.id).lastInsertRowid;

    db.prepare('UPDATE import_records SET success_count = success_count + 1, fail_count = fail_count - 1 WHERE id = ?').run(error.import_record_id);

    ctx.body = { success: true, newErrorId };
  } catch (e) {
    ctx.status = 400;
    ctx.body = { error: e.message };
  }
});

router.post('/settlements', authMiddleware, roleMiddleware('dispatch_supervisor', 'customer_service', 'admin'), async (ctx) => {
  const { data, filename } = ctx.request.body;
  const user = ctx.state.user;
  const batchNo = 'IMP' + Date.now().toString().slice(-8);

  const importRecord = db.prepare(`
    INSERT INTO import_records (batch_no, filename, total_count, success_count, fail_count, status, imported_by)
    VALUES (?, ?, ?, 0, 0, 'completed', ?)
  `).run(batchNo, filename || 'manual_import', data.length, user.id);

  const recordId = importRecord.lastInsertRowid;
  let successCount = 0;
  let failCount = 0;
  let results = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const rowNo = i + 1;

    try {
      if (!row.settlement_no) {
        throw { type: 'missing_field', message: '缺少结算单号' };
      }
      if (!row.carrier) {
        throw { type: 'missing_field', message: '缺少承运商' };
      }
      if (!row.vehicle_no) {
        throw { type: 'missing_field', message: '缺少车牌号' };
      }
      if (!row.driver) {
        throw { type: 'missing_field', message: '缺少司机' };
      }
      if (!row.total_amount || isNaN(Number(row.total_amount))) {
        throw { type: 'missing_field', message: '金额无效' };
      }

      const existing = db.prepare('SELECT * FROM freight_settlements WHERE settlement_no = ?').get(row.settlement_no);
      let action = '';

      if (existing) {
        if (existing.status === 'synced' || existing.status === 'archived') {
          throw { type: 'status_conflict', message: '已同步或已归档的结算单不能覆盖' };
        }
        if (row.override === true || row.action === 'override') {
          const newVersion = existing.version + 1;
          db.prepare(`
            UPDATE freight_settlements
            SET carrier = ?, vehicle_no = ?, driver = ?, total_amount = ?,
                evidence = COALESCE(?, evidence), version = ?, updated_at = CURRENT_TIMESTAMP
            WHERE settlement_no = ?
          `).run(row.carrier, row.vehicle_no, row.driver, Number(row.total_amount), row.evidence || null, newVersion, row.settlement_no);

          db.prepare(`INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, 'correction', ?, ?, '导入覆盖', ?, ?)`).run(
            existing.id, user.id, user.name, existing.status, existing.status
          );
          action = 'override';
          successCount++;
        } else {
          throw { type: 'conflict', message: '结算单号已存在，请选择是否覆盖' };
        }
      } else {
        const result = db.prepare(`
          INSERT INTO freight_settlements (settlement_no, carrier, vehicle_no, driver, total_amount, evidence, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(row.settlement_no, row.carrier, row.vehicle_no, row.driver, Number(row.total_amount), row.evidence || '', user.id);

        db.prepare(`INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, 'create', ?, ?, '导入创建', NULL, 'pending_audit')`).run(
          result.lastInsertRowid, user.id, user.name
        );
        action = 'new';
        successCount++;
      }

      results.push({ rowNo, settlement_no: row.settlement_no, success: true, action });

    } catch (err) {
      failCount++;
      const errorType = err.type || 'unknown';
      const errorMessage = err.message || '未知错误';

      db.prepare(`
        INSERT INTO import_errors (import_record_id, row_no, settlement_no, error_type, error_message, raw_data)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(recordId, rowNo, row.settlement_no || '', errorType, errorMessage, JSON.stringify(row));

      results.push({ rowNo, settlement_no: row.settlement_no, success: false, error_type: errorType, error_message: errorMessage });
    }
  }

  db.prepare('UPDATE import_records SET success_count = ?, fail_count = ? WHERE id = ?').run(successCount, failCount, recordId);

  ctx.body = {
    success: true,
    recordId,
    batchNo,
    total: data.length,
    successCount,
    failCount,
    results
  };
});

module.exports = router;
