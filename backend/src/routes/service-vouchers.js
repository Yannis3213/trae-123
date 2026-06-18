const { db } = require('../db');

function createAuditEntry(voucherId, action, oldStatus, newStatus, operatorId, operatorName, operatorRole, remark) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO voucher_audit_trail (voucher_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(voucherId, action, oldStatus, newStatus, operatorId, operatorName, operatorRole, remark, now);
}

async function voucherRoutes(fastify) {
  fastify.get('/api/service-vouchers', async (request) => {
    const { status, activity_id, created_by, exception_reason } = request.query || {};
    let sql = `
      SELECT v.*,
        a.title as activity_title,
        cu.display_name as creator_name,
        pu.display_name as processor_name,
        ru.display_name as reviewer_name
      FROM volunteer_service_vouchers v
      LEFT JOIN volunteer_activities a ON v.activity_id = a.id
      LEFT JOIN users cu ON v.created_by = cu.id
      LEFT JOIN users pu ON v.processed_by = pu.id
      LEFT JOIN users ru ON v.reviewed_by = ru.id
      WHERE 1=1
    `;
    const params = [];
    if (status) {
      sql += ' AND v.status = ?';
      params.push(status);
    }
    if (activity_id) {
      sql += ' AND v.activity_id = ?';
      params.push(activity_id);
    }
    if (created_by) {
      sql += ' AND v.created_by = ?';
      params.push(created_by);
    }
    if (exception_reason) {
      sql += ' AND v.exception_reason = ?';
      params.push(exception_reason);
    }
    sql += ' ORDER BY v.created_at DESC';

    const vouchers = db.prepare(sql).all(...params);

    const statusCounts = {};
    const countRows = db.prepare(`
      SELECT status, COUNT(*) as count FROM volunteer_service_vouchers GROUP BY status
    `).all();
    for (const row of countRows) {
      statusCounts[row.status] = row.count;
    }

    return { vouchers, statusCounts };
  });

  fastify.get('/api/service-vouchers/:id', async (request, reply) => {
    const { id } = request.params;
    const voucher = db.prepare(`
      SELECT v.*,
        a.title as activity_title,
        cu.display_name as creator_name,
        pu.display_name as processor_name,
        ru.display_name as reviewer_name,
        cou.display_name as corrector_name
      FROM volunteer_service_vouchers v
      LEFT JOIN volunteer_activities a ON v.activity_id = a.id
      LEFT JOIN users cu ON v.created_by = cu.id
      LEFT JOIN users pu ON v.processed_by = pu.id
      LEFT JOIN users ru ON v.reviewed_by = ru.id
      LEFT JOIN users cou ON v.corrected_by = cou.id
      WHERE v.id = ?
    `).get(id);
    if (!voucher) {
      return reply.status(404).send({ error: '服务单不存在' });
    }
    const attachments = db.prepare('SELECT * FROM voucher_attachments WHERE voucher_id = ?').all(id);
    const auditTrail = db.prepare('SELECT * FROM voucher_audit_trail WHERE voucher_id = ? ORDER BY created_at ASC').all(id);
    return { voucher, attachments, auditTrail };
  });

  fastify.post('/api/service-vouchers', async (request, reply) => {
    const { activity_id, registration_id, volunteer_name, volunteer_id_number, service_hours, service_date, created_by } = request.body || {};
    if (!activity_id || !volunteer_name || !volunteer_id_number || !service_hours || !service_date) {
      return reply.status(400).send({ error: '缺少必要字段' });
    }
    const now = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO volunteer_service_vouchers
      (activity_id, registration_id, volunteer_name, volunteer_id_number, service_hours, service_date, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, '待确认', ?, ?, ?)
    `).run(activity_id, registration_id || null, volunteer_name, volunteer_id_number, service_hours, service_date, created_by || null, now, now);

    const operator = db.prepare('SELECT display_name, role FROM users WHERE id = ?').get(created_by);
    if (operator) {
      createAuditEntry(result.lastInsertRowid, '创建', null, '待确认', created_by, operator.display_name, operator.role, '创建志愿服务单');
    }
    return { id: result.lastInsertRowid, message: '服务单创建成功' };
  });

  fastify.put('/api/service-vouchers/:id/status', async (request, reply) => {
    const { id } = request.params;
    const { status, exception_reason, operator_id, remark } = request.body || {};
    if (!status) {
      return reply.status(400).send({ error: '状态不能为空' });
    }
    const existing = db.prepare('SELECT * FROM volunteer_service_vouchers WHERE id = ?').get(id);
    if (!existing) {
      return reply.status(404).send({ error: '服务单不存在' });
    }
    const now = new Date().toISOString();
    const oldStatus = existing.status;
    db.prepare(`
      UPDATE volunteer_service_vouchers SET status = ?, exception_reason = ?, updated_at = ? WHERE id = ?
    `).run(status, exception_reason || null, now, id);

    const operator = db.prepare('SELECT display_name, role FROM users WHERE id = ?').get(operator_id);
    if (operator) {
      createAuditEntry(id, '状态变更', oldStatus, status, operator_id, operator.display_name, operator.role, remark || `状态从${oldStatus}变更为${status}`);
    }
    return { message: '状态更新成功' };
  });

  fastify.put('/api/service-vouchers/:id/correct', async (request, reply) => {
    const { id } = request.params;
    const { correction_note, volunteer_name, volunteer_id_number, service_hours, service_date, corrected_by } = request.body || {};
    if (!corrected_by) {
      return reply.status(400).send({ error: '补正人不能为空' });
    }
    const existing = db.prepare('SELECT * FROM volunteer_service_vouchers WHERE id = ?').get(id);
    if (!existing) {
      return reply.status(404).send({ error: '服务单不存在' });
    }
    const now = new Date().toISOString();
    const oldStatus = existing.status;
    db.prepare(`
      UPDATE volunteer_service_vouchers
      SET status = '已补正', correction_note = ?, volunteer_name = ?, volunteer_id_number = ?, service_hours = ?, service_date = ?, corrected_by = ?, corrected_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      correction_note || null,
      volunteer_name || existing.volunteer_name,
      volunteer_id_number || existing.volunteer_id_number,
      service_hours ?? existing.service_hours,
      service_date || existing.service_date,
      corrected_by,
      now,
      now,
      id
    );

    const operator = db.prepare('SELECT display_name, role FROM users WHERE id = ?').get(corrected_by);
    if (operator) {
      createAuditEntry(id, '补正', oldStatus, '已补正', corrected_by, operator.display_name, operator.role, correction_note || '补正提交');
    }
    return { message: '补正成功' };
  });

  fastify.put('/api/service-vouchers/:id/process', async (request, reply) => {
    const { id } = request.params;
    const { processed_by, remark, exception_reason } = request.body || {};
    if (!processed_by) {
      return reply.status(400).send({ error: '办理人不能为空' });
    }
    const existing = db.prepare('SELECT * FROM volunteer_service_vouchers WHERE id = ?').get(id);
    if (!existing) {
      return reply.status(404).send({ error: '服务单不存在' });
    }
    const now = new Date().toISOString();
    const oldStatus = existing.status;
    let newStatus = '已办理';
    let action = '办理';
    if (exception_reason) {
      newStatus = '异常';
      action = '标记异常';
    }
    db.prepare(`
      UPDATE volunteer_service_vouchers
      SET status = ?, exception_reason = ?, processed_by = ?, processed_at = ?, updated_at = ?
      WHERE id = ?
    `).run(newStatus, exception_reason || null, processed_by, now, now, id);

    const operator = db.prepare('SELECT display_name, role FROM users WHERE id = ?').get(processed_by);
    if (operator) {
      createAuditEntry(id, action, oldStatus, newStatus, processed_by, operator.display_name, operator.role, remark || (action === '标记异常' ? exception_reason : '审核办理'));
    }
    return { message: action + '成功' };
  });

  fastify.put('/api/service-vouchers/:id/review', async (request, reply) => {
    const { id } = request.params;
    const { reviewed_by, remark, approved } = request.body || {};
    if (!reviewed_by) {
      return reply.status(400).send({ error: '复核人不能为空' });
    }
    const existing = db.prepare('SELECT * FROM volunteer_service_vouchers WHERE id = ?').get(id);
    if (!existing) {
      return reply.status(404).send({ error: '服务单不存在' });
    }
    const now = new Date().toISOString();
    const oldStatus = existing.status;
    const newStatus = approved ? '已复核' : '已退回';
    const action = approved ? '复核通过' : '复核退回';
    const exceptionReason = approved ? null : (existing.exception_reason || '信息不完整');

    db.prepare(`
      UPDATE volunteer_service_vouchers
      SET status = ?, reviewed_by = ?, reviewed_at = ?, exception_reason = ?, updated_at = ?
      WHERE id = ?
    `).run(newStatus, reviewed_by, now, exceptionReason, now, id);

    const operator = db.prepare('SELECT display_name, role FROM users WHERE id = ?').get(reviewed_by);
    if (operator) {
      createAuditEntry(id, action, oldStatus, newStatus, reviewed_by, operator.display_name, operator.role, remark || (approved ? '复核通过' : '退回补正'));
    }
    return { message: action + '成功' };
  });
}

module.exports = voucherRoutes;
