const Router = require('koa-router');
const db = require('../config/database');
const { authMiddleware, roleMiddleware, getRoleName, getStageName, getStatusName } = require('../middleware/auth');
const { writeAuditLog, writeProcessRecord } = require('../utils/audit');
const { generateOrderNo, generateBatchNo } = require('../utils/generator');

const router = new Router({ prefix: '/api/imports' });

router.use(authMiddleware);
router.use(roleMiddleware('customer_service'));

router.post('/preview', async (ctx) => {
  const { records, import_type = 'new' } = ctx.request.body || {};
  if (!Array.isArray(records) || records.length === 0) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '导入数据不能为空' };
    return;
  }

  const results = [];
  let newCount = 0;
  let overwriteCount = 0;
  let conflictCount = 0;
  let failCount = 0;

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const orderNo = row.order_no || generateOrderNo();
    const rowIndex = i + 1;

    if (!row.enterprise_name || !row.park_name || !row.construction_type) {
      failCount++;
      results.push({
        row_index: rowIndex,
        order_no: orderNo,
        result: 'failed',
        error_message: '缺少必填字段：企业名称、园区名称或施工类型',
        raw_data: row
      });
      continue;
    }

    const existing = db.prepare('SELECT id, order_no, status FROM decoration_orders WHERE order_no = ?').get(orderNo);

    if (existing) {
      if (import_type === 'overwrite') {
        overwriteCount++;
        results.push({
          row_index: rowIndex,
          order_no: orderNo,
          result: 'overwrite',
          existing_id: existing.id,
          error_message: `施工单已存在（当前状态：${getStatusName(existing.status)}），将覆盖`,
          raw_data: row
        });
      } else if (import_type === 'skip_conflict') {
        conflictCount++;
        results.push({
          row_index: rowIndex,
          order_no: orderNo,
          result: 'conflict',
          existing_id: existing.id,
          error_message: `施工单已存在（当前状态：${getStatusName(existing.status)}），已跳过`,
          raw_data: row
        });
      } else {
        conflictCount++;
        results.push({
          row_index: rowIndex,
          order_no: orderNo,
          result: 'conflict',
          existing_id: existing.id,
          error_message: `施工单已存在（当前状态：${getStatusName(existing.status)}），请选择覆盖模式或修改单号`,
          raw_data: row
        });
      }
    } else {
      newCount++;
      results.push({
        row_index: rowIndex,
        order_no: orderNo,
        result: 'new',
        raw_data: row
      });
    }
  }

  ctx.body = {
    code: 200,
    data: {
      preview_results: results,
      summary: {
        total: records.length,
        new: newCount,
        overwrite: overwriteCount,
        conflict: conflictCount,
        failed: failCount
      }
    }
  };
});

router.post('/execute', async (ctx) => {
  const { records, import_type = 'new', file_name = '批量导入', import_details = [] } = ctx.request.body || {};
  const { currentUser } = ctx.state;

  if (!Array.isArray(records) || records.length === 0) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '导入数据不能为空' };
    return;
  }

  const batchNo = generateBatchNo();

  const insertImportRecord = db.prepare(`
    INSERT INTO import_records (
      batch_no, file_name, total_count, import_type, status, imported_by
    ) VALUES (?, ?, ?, ?, 'processing', ?)
  `);
  const importRec = insertImportRecord.run(
    batchNo, file_name, records.length, import_type, currentUser.id
  );
  const importRecordId = importRec.lastInsertRowid;

  const insertDetail = db.prepare(`
    INSERT INTO import_details (
      import_record_id, row_index, order_no, result, error_message, raw_data
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertOrder = db.prepare(`
    INSERT INTO decoration_orders (
      order_no, enterprise_name, park_name, building_no, floor_no, room_no,
      decoration_area, construction_type, applicant_name, applicant_phone,
      planned_start_date, planned_end_date, status, current_stage,
      current_handler_role, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_accept', 'registration', 'customer_service', ?)
  `);

  const updateOrder = db.prepare(`
    UPDATE decoration_orders SET
      enterprise_name = ?,
      park_name = ?,
      building_no = ?,
      floor_no = ?,
      room_no = ?,
      decoration_area = ?,
      construction_type = ?,
      applicant_name = ?,
      applicant_phone = ?,
      planned_start_date = ?,
      planned_end_date = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE order_no = ?
  `);

  let successCount = 0;
  let failCount = 0;
  let conflictCount = 0;
  let overwriteCount = 0;
  let newCount = 0;

  const detailsToInsert = [];

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const rowIndex = i + 1;
    const orderNo = row.order_no || generateOrderNo();
    const rawData = JSON.stringify(row);

    let detailResult = 'failed';
    let errorMessage = null;

    if (!row.enterprise_name || !row.park_name || !row.construction_type) {
      errorMessage = '缺少必填字段：企业名称、园区名称或施工类型';
      failCount++;
    } else {
      const existing = db.prepare('SELECT id FROM decoration_orders WHERE order_no = ?').get(orderNo);

      try {
        if (existing) {
          if (import_type === 'overwrite') {
            updateOrder.run(
              row.enterprise_name, row.park_name,
              row.building_no || null, row.floor_no || null, row.room_no || null,
              row.decoration_area || null, row.construction_type,
              row.applicant_name || null, row.applicant_phone || null,
              row.planned_start_date || null, row.planned_end_date || null,
              orderNo
            );
            detailResult = 'overwrite';
            overwriteCount++;
            successCount++;

            writeProcessRecord({
              orderId: existing.id,
              stage: 'registration',
              action: '批量导入-覆盖更新',
              actionType: 'update',
              user: currentUser,
              content: `批量导入批次 ${batchNo}，覆盖更新施工单信息`
            });

            writeAuditLog({
              orderId: existing.id,
              user: currentUser,
              action: '批量导入覆盖',
              actionDetail: `批次号 ${batchNo}，第 ${rowIndex} 行`
            });
          } else {
            detailResult = 'conflict';
            errorMessage = '施工单已存在，已跳过';
            conflictCount++;
          }
        } else {
          const result = insertOrder.run(
            orderNo, row.enterprise_name, row.park_name,
            row.building_no || null, row.floor_no || null, row.room_no || null,
            row.decoration_area || null, row.construction_type,
            row.applicant_name || null, row.applicant_phone || null,
            row.planned_start_date || null, row.planned_end_date || null,
            currentUser.id
          );
          detailResult = 'new';
          newCount++;
          successCount++;

          writeProcessRecord({
            orderId: result.lastInsertRowid,
            stage: 'registration',
            action: '批量导入-创建',
            actionType: 'create',
            user: currentUser,
            content: `批量导入批次 ${batchNo}，第 ${rowIndex} 行创建成功`
          });

          writeAuditLog({
            orderId: result.lastInsertRowid,
            user: currentUser,
            action: '批量导入创建',
            actionDetail: `批次号 ${batchNo}，施工单 ${orderNo} 创建成功`,
            newStatus: 'pending_accept',
            newStage: 'registration'
          });
        }
      } catch (err) {
        errorMessage = err.message;
        failCount++;
      }
    }

    detailsToInsert.push([
      importRecordId, rowIndex, orderNo, detailResult, errorMessage, rawData
    ]);
  }

  const insertTx = db.transaction((details) => {
    for (const d of details) {
      insertDetail.run(...d);
    }
  });
  insertTx(detailsToInsert);

  let finalStatus = 'completed';
  if (failCount > 0 && successCount > 0) {
    finalStatus = 'partial_failed';
  } else if (failCount > 0 && successCount === 0) {
    finalStatus = 'failed';
  }

  db.prepare(`
    UPDATE import_records SET
      success_count = ?,
      fail_count = ?,
      conflict_count = ?,
      overwrite_count = ?,
      new_count = ?,
      status = ?
    WHERE id = ?
  `).run(
    successCount, failCount, conflictCount,
    overwriteCount, newCount, finalStatus, importRecordId
  );

  writeAuditLog({
    user: currentUser,
    action: '批量导入装修施工单',
    actionDetail: `批次号 ${batchNo}，共 ${records.length} 条：新增 ${newCount}，覆盖 ${overwriteCount}，冲突 ${conflictCount}，失败 ${failCount}`
  });

  ctx.body = {
    code: 200,
    message: finalStatus === 'failed' ? '导入失败' : (finalStatus === 'partial_failed' ? '部分导入成功' : '导入成功'),
    data: {
      batch_no: batchNo,
      import_record_id: importRecordId,
      status: finalStatus,
      summary: {
        total: records.length,
        success: successCount,
        failed: failCount,
        conflict: conflictCount,
        overwrite: overwriteCount,
        new: newCount
      }
    }
  };
});

router.get('/records', async (ctx) => {
  const { page = 1, page_size = 20 } = ctx.query;
  const offset = (Number(page) - 1) * Number(page_size);

  const { count: total } = db.prepare('SELECT COUNT(*) as count FROM import_records').get();

  const records = db.prepare(`
    SELECT ir.*, u.name as imported_by_name
    FROM import_records ir
    LEFT JOIN users u ON ir.imported_by = u.id
    ORDER BY ir.created_at DESC
    LIMIT ? OFFSET ?
  `).all(Number(page_size), offset);

  ctx.body = {
    code: 200,
    data: {
      list: records,
      total,
      page: Number(page),
      page_size: Number(page_size)
    }
  };
});

router.get('/records/:id/details', async (ctx) => {
  const { id } = ctx.params;

  const record = db.prepare(`
    SELECT ir.*, u.name as imported_by_name
    FROM import_records ir
    LEFT JOIN users u ON ir.imported_by = u.id
    WHERE ir.id = ?
  `).get(id);

  if (!record) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '导入记录不存在' };
    return;
  }

  const details = db.prepare(`
    SELECT * FROM import_details
    WHERE import_record_id = ?
    ORDER BY row_index ASC
  `).all(id);

  ctx.body = {
    code: 200,
    data: {
      ...record,
      details: details.map(d => ({
        ...d,
        raw_data: d.raw_data ? JSON.parse(d.raw_data) : null
      }))
    }
  };
});

router.post('/retry/:detail_id', async (ctx) => {
  const { detail_id } = ctx.params;
  const { currentUser } = ctx.state;

  const detail = db.prepare('SELECT * FROM import_details WHERE id = ?').get(detail_id);
  if (!detail) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '重试记录不存在' };
    return;
  }

  if (detail.result === 'new' || detail.result === 'overwrite') {
    ctx.status = 400;
    ctx.body = { code: 400, message: '该记录已成功，无需重试' };
    return;
  }

  let rawData = null;
  try {
    rawData = JSON.parse(detail.raw_data);
  } catch {
    ctx.status = 400;
    ctx.body = { code: 400, message: '原始数据解析失败' };
    return;
  }

  const { import_type = 'new' } = ctx.request.body || {};
  let result = 'failed';
  let errorMessage = null;

  try {
    const orderNo = rawData.order_no || detail.order_no || generateOrderNo();

    if (!rawData.enterprise_name || !rawData.park_name || !rawData.construction_type) {
      throw new Error('缺少必填字段');
    }

    const existing = db.prepare('SELECT id FROM decoration_orders WHERE order_no = ?').get(orderNo);

    if (existing && import_type !== 'overwrite') {
      result = 'conflict';
      errorMessage = '施工单已存在，可选择覆盖模式重试';
    } else if (existing && import_type === 'overwrite') {
      db.prepare(`
        UPDATE decoration_orders SET
          enterprise_name = ?, park_name = ?, building_no = ?, floor_no = ?, room_no = ?,
          decoration_area = ?, construction_type = ?, applicant_name = ?, applicant_phone = ?,
          planned_start_date = ?, planned_end_date = ?, updated_at = CURRENT_TIMESTAMP
        WHERE order_no = ?
      `).run(
        rawData.enterprise_name, rawData.park_name,
        rawData.building_no || null, rawData.floor_no || null, rawData.room_no || null,
        rawData.decoration_area || null, rawData.construction_type,
        rawData.applicant_name || null, rawData.applicant_phone || null,
        rawData.planned_start_date || null, rawData.planned_end_date || null,
        orderNo
      );
      result = 'overwrite';

      writeProcessRecord({
        orderId: existing.id,
        stage: 'registration',
        action: '重试导入-覆盖更新',
        actionType: 'update',
        user: currentUser,
        content: `导入记录ID ${detail.import_record_id}，第 ${detail.row_index} 行重试覆盖成功`
      });

      writeAuditLog({
        orderId: existing.id,
        user: currentUser,
        action: '重试导入覆盖',
        actionDetail: `导入记录ID ${detail.import_record_id}，第 ${detail.row_index} 行重试覆盖成功`
      });
    } else {
      const insertRes = db.prepare(`
        INSERT INTO decoration_orders (
          order_no, enterprise_name, park_name, building_no, floor_no, room_no,
          decoration_area, construction_type, applicant_name, applicant_phone,
          planned_start_date, planned_end_date, status, current_stage,
          current_handler_role, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_accept', 'registration', 'customer_service', ?)
      `).run(
        orderNo, rawData.enterprise_name, rawData.park_name,
        rawData.building_no || null, rawData.floor_no || null, rawData.room_no || null,
        rawData.decoration_area || null, rawData.construction_type,
        rawData.applicant_name || null, rawData.applicant_phone || null,
        rawData.planned_start_date || null, rawData.planned_end_date || null,
        currentUser.id
      );
      result = 'new';

      writeProcessRecord({
        orderId: insertRes.lastInsertRowid,
        stage: 'registration',
        action: '重试导入-创建成功',
        actionType: 'create',
        user: currentUser,
        content: `导入记录ID ${detail.import_record_id}，第 ${detail.row_index} 行重试成功`
      });

      writeAuditLog({
        orderId: insertRes.lastInsertRowid,
        user: currentUser,
        action: '重试导入创建',
        actionDetail: `导入记录ID ${detail.import_record_id}，施工单 ${orderNo} 重试创建成功`,
        newStatus: 'pending_accept',
        newStage: 'registration'
      });
    }
  } catch (err) {
    errorMessage = err.message;
  }

  db.prepare(`
    UPDATE import_details SET
      result = ?,
      error_message = ?,
      retry_count = retry_count + 1,
      last_retry_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(result, errorMessage, detail_id);

  const importRec = db.prepare('SELECT * FROM import_records WHERE id = ?').get(detail.import_record_id);
  if (importRec) {
    const allDetails = db.prepare('SELECT result FROM import_details WHERE import_record_id = ?').all(detail.import_record_id);
    const success = allDetails.filter(d => d.result === 'new' || d.result === 'overwrite').length;
    const failed = allDetails.filter(d => d.result === 'failed').length;
    const conflict = allDetails.filter(d => d.result === 'conflict').length;
    const overwrite = allDetails.filter(d => d.result === 'overwrite').length;
    const newC = allDetails.filter(d => d.result === 'new').length;

    let newStatus = 'completed';
    if (failed > 0 && success > 0) newStatus = 'partial_failed';
    else if (failed > 0 && success === 0) newStatus = 'failed';

    db.prepare(`
      UPDATE import_records SET
        success_count = ?, fail_count = ?, conflict_count = ?,
        overwrite_count = ?, new_count = ?, status = ?
      WHERE id = ?
    `).run(success, failed, conflict, overwrite, newC, newStatus, detail.import_record_id);
  }

  ctx.body = {
    code: 200,
    message: result === 'failed' || result === 'conflict' ? '重试失败' : '重试成功',
    data: { result, error_message: errorMessage }
  };
});

module.exports = router;
