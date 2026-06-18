const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');

function createAuditEntry(voucherId, action, oldStatus, newStatus, operatorId, operatorName, operatorRole, remark) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO voucher_audit_trail (voucher_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(voucherId, action, oldStatus, newStatus, operatorId, operatorName, operatorRole, remark, now);
}

async function batchImportRoutes(fastify) {
  fastify.post('/api/service-vouchers/batch-import', async (request, reply) => {
    const { vouchers, created_by, file_name } = request.body || {};
    if (!vouchers || !Array.isArray(vouchers) || vouchers.length === 0) {
      return reply.status(400).send({ error: '导入数据不能为空' });
    }
    if (!created_by) {
      return reply.status(400).send({ error: '操作人不能为空' });
    }

    const operator = db.prepare('SELECT id, display_name, role FROM users WHERE id = ?').get(created_by);
    if (!operator) {
      return reply.status(403).send({ error: '操作人不存在' });
    }
    if (operator.role !== '社区专干') {
      return reply.status(403).send({ error: `当前角色「${operator.role}」无权批量导入，需要：社区专干` });
    }

    const batchId = uuidv4();
    const now = new Date().toISOString();

    let successCount = 0;
    let failCount = 0;
    let conflictCount = 0;
    let overwriteCount = 0;
    let newCount = 0;
    const details = [];

    const insertVoucher = db.prepare(`
      INSERT INTO volunteer_service_vouchers
      (activity_id, registration_id, volunteer_name, volunteer_id_number, service_hours, service_date, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, '待确认', ?, ?, ?)
    `);

    const updateVoucher = db.prepare(`
      UPDATE volunteer_service_vouchers
      SET volunteer_name = ?, service_hours = ?, service_date = ?, updated_at = ?
      WHERE id = ?
    `);

    for (let i = 0; i < vouchers.length; i++) {
      const v = vouchers[i];
      const rowData = JSON.stringify(v);
      let importType = '新增';
      let detailStatus = '成功';
      let failureReason = null;
      let voucherId = null;

      try {
        if (!v.activity_id || !v.volunteer_name || !v.volunteer_id_number || !v.service_hours || !v.service_date) {
          importType = '冲突';
          detailStatus = '失败';
          failureReason = '缺少必要字段（activity_id, volunteer_name, volunteer_id_number, service_hours, service_date）';
          failCount++;
          details.push({
            batch_id: batchId, row_number: i + 1, voucher_data: rowData,
            volunteer_name: v.volunteer_name || '', volunteer_id_number: v.volunteer_id_number || '',
            import_type: importType, status: detailStatus, failure_reason: failureReason,
          });
          continue;
        }

        const existing = db.prepare(
          'SELECT * FROM volunteer_service_vouchers WHERE volunteer_id_number = ? AND activity_id = ?'
        ).get(v.volunteer_id_number, v.activity_id);

        if (!existing) {
          const result = insertVoucher.run(
            v.activity_id, v.registration_id || null, v.volunteer_name,
            v.volunteer_id_number, v.service_hours, v.service_date,
            created_by, now, now
          );
          importType = '新增';
          newCount++;
          voucherId = result.lastInsertRowid;
          createAuditEntry(voucherId, '批量导入-新增', null, '待确认', created_by, operator.display_name, operator.role, `批量导入新增，行号${i + 1}`);
        } else {
          const timeSinceUpdate = Date.now() - new Date(existing.updated_at).getTime();
          if (timeSinceUpdate < 5000 && existing.status !== '待确认') {
            importType = '冲突';
            detailStatus = '失败';
            failureReason = '检测到并发修改，数据已被其他用户更改';
            conflictCount++;
            voucherId = existing.id;
          } else {
            importType = '覆盖';
            updateVoucher.run(v.volunteer_name, v.service_hours, v.service_date, now, existing.id);
            overwriteCount++;
            voucherId = existing.id;
            createAuditEntry(existing.id, '批量导入-覆盖', existing.status, existing.status, created_by, operator.display_name, operator.role, `批量导入覆盖，行号${i + 1}`);
          }
        }

        if (detailStatus === '成功') successCount++;
      } catch (err) {
        importType = '冲突';
        detailStatus = '失败';
        failureReason = err.message;
        failCount++;
      }

      details.push({
        batch_id: batchId, row_number: i + 1, voucher_data: rowData,
        volunteer_name: v.volunteer_name || '', volunteer_id_number: v.volunteer_id_number || '',
        import_type: importType, status: detailStatus, failure_reason: failureReason,
      });
    }

    const totalCount = vouchers.length;
    const batchStatus = failCount === 0 && conflictCount === 0 ? '已完成' :
      successCount === 0 ? '失败' : '部分成功';

    db.prepare(`
      INSERT INTO batch_import_records (batch_id, file_name, total_count, success_count, fail_count, conflict_count, overwrite_count, new_count, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(batchId, file_name || null, totalCount, successCount, failCount, conflictCount, overwriteCount, newCount, batchStatus, created_by, now, now);

    const insertDetail = db.prepare(`
      INSERT INTO batch_import_details (batch_id, row_number, voucher_data, volunteer_name, volunteer_id_number, import_type, status, failure_reason, retry_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `);
    for (const d of details) {
      insertDetail.run(d.batch_id, d.row_number, d.voucher_data, d.volunteer_name, d.volunteer_id_number, d.import_type, d.status, d.failure_reason, now, now);
    }

    return {
      batch_id: batchId,
      total_count: totalCount,
      success_count: successCount,
      fail_count: failCount,
      conflict_count: conflictCount,
      overwrite_count: overwriteCount,
      new_count: newCount,
      status: batchStatus,
      details,
    };
  });

  fastify.get('/api/service-vouchers/batch/:batchId', async (request, reply) => {
    const { batchId } = request.params;
    const record = db.prepare('SELECT * FROM batch_import_records WHERE batch_id = ?').get(batchId);
    if (!record) {
      return reply.status(404).send({ error: '批次记录不存在' });
    }
    const details = db.prepare('SELECT * FROM batch_import_details WHERE batch_id = ? ORDER BY row_number').all(batchId);
    return { record, details };
  });

  fastify.post('/api/service-vouchers/batch/:batchId/retry', async (request, reply) => {
    const { batchId } = request.params;
    const { retried_by } = request.body || {};
    const record = db.prepare('SELECT * FROM batch_import_records WHERE batch_id = ?').get(batchId);
    if (!record) {
      return reply.status(404).send({ error: '批次记录不存在' });
    }

    const operator = db.prepare('SELECT id, display_name, role FROM users WHERE id = ?').get(retried_by || record.created_by);
    if (!operator) {
      return reply.status(403).send({ error: '操作人不存在' });
    }
    if (operator.role !== '社区专干') {
      return reply.status(403).send({ error: `当前角色「${operator.role}」无权重试，需要：社区专干` });
    }

    const now = new Date().toISOString();
    const failedDetails = db.prepare(
      "SELECT * FROM batch_import_details WHERE batch_id = ? AND status IN ('失败', '冲突') AND retry_count < 3"
    ).all(batchId);

    if (failedDetails.length === 0) {
      return { retried: 0, success: 0, message: '没有可重试的失败项' };
    }

    let retriedCount = 0;
    let reSuccessCount = 0;

    const insertVoucher = db.prepare(`
      INSERT INTO volunteer_service_vouchers
      (activity_id, registration_id, volunteer_name, volunteer_id_number, service_hours, service_date, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, '待确认', ?, ?, ?)
    `);

    for (const detail of failedDetails) {
      let v;
      try {
        v = JSON.parse(detail.voucher_data);
      } catch {
        db.prepare(`
          UPDATE batch_import_details SET retry_count = retry_count + 1, last_retry_at = ?, updated_at = ?, failure_reason = '数据解析失败' WHERE id = ?
        `).run(now, now, detail.id);
        retriedCount++;
        continue;
      }

      let newStatus = '成功';
      let newFailureReason = null;
      let importType = detail.import_type;
      let voucherId = null;

      try {
        if (!v.activity_id || !v.volunteer_name || !v.volunteer_id_number || !v.service_hours || !v.service_date) {
          newStatus = '失败';
          newFailureReason = '缺少必要字段';
          importType = '冲突';
        } else {
          const existing = db.prepare(
            'SELECT * FROM volunteer_service_vouchers WHERE volunteer_id_number = ? AND activity_id = ?'
          ).get(v.volunteer_id_number, v.activity_id);

          if (!existing) {
            const result = insertVoucher.run(
              v.activity_id, v.registration_id || null, v.volunteer_name,
              v.volunteer_id_number, v.service_hours, v.service_date,
              record.created_by, now, now
            );
            importType = '新增';
            voucherId = result.lastInsertRowid;
            createAuditEntry(voucherId, '批量重试-新增', null, '待确认', operator.id, operator.display_name, operator.role, `重试导入，行号${detail.row_number}，第${detail.retry_count + 1}次重试`);
          } else {
            if (existing.status === '待确认') {
              db.prepare(`
                UPDATE volunteer_service_vouchers SET volunteer_name = ?, service_hours = ?, service_date = ?, updated_at = ? WHERE id = ?
              `).run(v.volunteer_name, v.service_hours, v.service_date, now, existing.id);
              importType = '覆盖';
              voucherId = existing.id;
              createAuditEntry(existing.id, '批量重试-覆盖', existing.status, existing.status, operator.id, operator.display_name, operator.role, `重试覆盖，行号${detail.row_number}`);
            } else {
              importType = '冲突';
              newStatus = '失败';
              newFailureReason = '数据已被处理，无法覆盖';
              voucherId = existing.id;
            }
          }
        }
      } catch (err) {
        newStatus = '失败';
        newFailureReason = err.message;
        importType = '冲突';
      }

      if (newStatus === '成功') reSuccessCount++;
      retriedCount++;

      if (voucherId && newStatus === '失败') {
        createAuditEntry(voucherId, '批量重试-失败', null, null, operator.id, operator.display_name, operator.role, `重试失败，行号${detail.row_number}，原因：${newFailureReason}`);
      }

      db.prepare(`
        UPDATE batch_import_details SET status = ?, failure_reason = ?, import_type = ?, retry_count = retry_count + 1, last_retry_at = ?, updated_at = ? WHERE id = ?
      `).run(newStatus, newFailureReason, importType, now, now, detail.id);
    }

    const counts = db.prepare(`
      SELECT
        status, import_type, COUNT(*) as cnt
      FROM batch_import_details
      WHERE batch_id = ?
      GROUP BY status, import_type
    `).all(batchId);

    let totalCount = 0, successCount = 0, failCount = 0, conflictCount = 0, overwriteCount = 0, newCount = 0;
    for (const c of counts) {
      totalCount += c.cnt;
      if (c.status === '成功') {
        successCount += c.cnt;
        if (c.import_type === '覆盖') overwriteCount += c.cnt;
        if (c.import_type === '新增') newCount += c.cnt;
      } else if (c.status === '失败') {
        failCount += c.cnt;
        if (c.import_type === '冲突') conflictCount += c.cnt;
      }
    }

    const newBatchStatus = failCount === 0 ? '已完成' : (successCount === 0 ? '失败' : '部分成功');
    db.prepare(`
      UPDATE batch_import_records
      SET status = ?, total_count = ?, success_count = ?, fail_count = ?, conflict_count = ?, overwrite_count = ?, new_count = ?, updated_at = ?
      WHERE batch_id = ?
    `).run(newBatchStatus, totalCount, successCount, failCount, conflictCount, overwriteCount, newCount, now, batchId);

    db.prepare(`
      INSERT INTO voucher_audit_trail (batch_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(batchId, '批量重试', null, null, operator.id, operator.display_name, operator.role, `重试${retriedCount}项，成功${reSuccessCount}项`, now);

    return {
      retried: retriedCount,
      success: reSuccessCount,
      batch_status: newBatchStatus,
      total_count: totalCount,
      success_count: successCount,
      fail_count: failCount,
      conflict_count: conflictCount,
      overwrite_count: overwriteCount,
      new_count: newCount,
    };
  });
}

module.exports = batchImportRoutes;
