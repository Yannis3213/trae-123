const { getDB } = require('../lib/db');
const { authHook, requireRole } = require('../lib/auth');
const { getVisibilityClause } = require('../lib/visibility');

function addAudit(db, complaintId, user, action, oldStatus, newStatus, detail) {
  db.prepare(`
    INSERT INTO audit_trails (complaint_id, user_id, username, action, old_status, new_status, detail)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    complaintId, user ? user.id : null, user ? user.username : 'system',
    action, oldStatus || null, newStatus || null, detail || null
  );
}

function validateRow(row) {
  const errors = [];
  if (!row.customer_name || !row.customer_name.trim()) errors.push('顾客姓名不能为空');
  if (!row.customer_phone || !/^\d{11}$/.test(String(row.customer_phone).trim())) errors.push('顾客手机号格式不正确（11位数字）');
  if (!row.complaint_type || !row.complaint_type.trim()) errors.push('投诉类型不能为空');
  if (!row.product_name || !row.product_name.trim()) errors.push('商品名称不能为空');
  if (!row.purchase_date) errors.push('购买日期不能为空');
  if (!row.complaint_content || !String(row.complaint_content).trim()) errors.push('投诉内容不能为空');
  return errors;
}

async function batchRoutes(fastify, options) {
  const db = getDB();
  fastify.addHook('preHandler', authHook);

  fastify.post('/api/batch/import', { preHandler: [requireRole('registrar')] }, async (request, reply) => {
    const { filename, rows } = request.body || {};
    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return reply.status(400).send({ error: '导入数据不能为空' });
    }

    const batch_no = `BATCH${new Date().toISOString().slice(0, 10).replace(/-/g, '')}` + String(Date.now()).slice(-6);

    const insertBatch = db.prepare(`
      INSERT INTO batch_imports (batch_no, filename, total_count, success_count, fail_count, imported_by)
      VALUES (?, ?, ?, 0, 0, ?)
    `);
    const info = insertBatch.run(batch_no, filename || 'manual.csv', rows.length, request.user.id);
    const batch_id = info.lastInsertRowid;

    const insertDetail = db.prepare(`
      INSERT INTO batch_import_details (batch_id, row_number, success, error_message, complaint_id, raw_data)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertComplaint = db.prepare(`
      INSERT INTO complaints (
        complaint_no, customer_name, customer_phone, complaint_type,
        product_name, purchase_date, complaint_content, amount,
        status, evidence_count, has_evidence, is_overdue,
        registrar_id, register_time, deadline, batch_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateBatchStats = db.prepare(`
      UPDATE batch_imports SET success_count = ?, fail_count = ? WHERE id = ?
    `);

    let successCount = 0;
    let failCount = 0;

    const raw = db._raw();
    raw.run('BEGIN');

    try {
      rows.forEach((row, idx) => {
        const rowNum = idx + 1;
        const errors = validateRow(row);

        if (errors.length > 0) {
          failCount++;
          insertDetail.run(batch_id, rowNum, 0, errors.join('；'), null, JSON.stringify(row));
          return;
        }

        try {
          const complaint_no = `TS${Date.now().toString().slice(-8)}${String(rowNum).padStart(3, '0')}`;
          const deadline = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
          const amount = parseFloat(row.amount) || 0;
          const evidence_count = parseInt(row.evidence_count) || 0;
          const is_overdue = row.purchase_date && new Date(row.purchase_date) < new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) ? 1 : 0;

          const cInfo = insertComplaint.run(
            complaint_no, row.customer_name.trim(), String(row.customer_phone).trim(),
            row.complaint_type.trim(), row.product_name.trim(), row.purchase_date,
            String(row.complaint_content).trim(), amount, '待分派',
            evidence_count, evidence_count > 0 ? 1 : 0, is_overdue,
            request.user.id, new Date().toISOString(), deadline.toISOString(), batch_id
          );

          successCount++;
          insertDetail.run(batch_id, rowNum, 1, null, cInfo.lastInsertRowid, JSON.stringify(row));
          addAudit(db, cInfo.lastInsertRowid, request.user, '批量导入创建', null, '待分派',
            `通过批次${batch_no}第${rowNum}行导入创建`);
        } catch (e) {
          failCount++;
          insertDetail.run(batch_id, rowNum, 0, '数据库错误: ' + e.message, null, JSON.stringify(row));
        }
      });

      updateBatchStats.run(successCount, failCount, batch_id);
      raw.run('COMMIT');
      db._save();
    } catch (e) {
      raw.run('ROLLBACK');
      return reply.status(500).send({ error: '批量导入事务失败：' + e.message });
    }

    return {
      batch_id, batch_no,
      total: rows.length, success: successCount, fail: failCount
    };
  });

  fastify.get('/api/batch/list', async (request, reply) => {
    const { page = 1, pageSize = 20 } = request.query;
    const p = Math.max(1, parseInt(page) || 1);
    const ps = Math.min(100, parseInt(pageSize) || 20);
    const offset = (p - 1) * ps;

    const total = db.prepare('SELECT COUNT(*) as cnt FROM batch_imports').get().cnt;
    const list = db.prepare(`
      SELECT b.*, u.full_name as imported_by_name
      FROM batch_imports b
      LEFT JOIN users u ON b.imported_by = u.id
      ORDER BY b.created_at DESC
      LIMIT ? OFFSET ?
    `).all(ps, offset);

    return { total, page: p, pageSize: ps, list };
  });

  fastify.get('/api/batch/:id', async (request, reply) => {
    const id = parseInt(request.params.id);
    const batch = db.prepare(`
      SELECT b.*, u.full_name as imported_by_name
      FROM batch_imports b
      LEFT JOIN users u ON b.imported_by = u.id
      WHERE b.id = ?
    `).get(id);
    if (!batch) return reply.status(404).send({ error: '批量导入记录不存在' });

    const vis = getVisibilityClause(request.user.role, request.user.id);
    const details = db.prepare(`
      SELECT d.*, c.complaint_no, c.status, c.customer_name
      FROM batch_import_details d
      LEFT JOIN complaints c ON d.complaint_id = c.id
      WHERE d.batch_id = ?
        AND (d.success = 0 OR c.id IS NULL OR (c.id IS NOT NULL AND (
          SELECT COUNT(*) FROM complaints WHERE id = c.id AND ${vis.clause}
        ) > 0))
      ORDER BY d.row_number
    `).all(id, ...vis.params);

    return { batch, details };
  });
}

module.exports = batchRoutes;
