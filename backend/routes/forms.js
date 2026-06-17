import db from '../database.js';
import { checkFormAccess } from '../middleware/access.js';

const statusMap = {
  pending_assign: '待派发',
  processing: '处理中',
  closed: '已关闭'
};

const actionMap = {
  registrar: ['supplement', 'request_supplement'],
  supervisor: ['verify_pass', 'verify_fail', 'valuation_pass', 'valuation_fail', 'request_supplement'],
  reviewer: ['archive_pass', 'archive_fail']
};

const roleListFilter = {
  credit_officer: null,
  risk_control: null,
  loan_supervisor: null,
  registrar: (user) => `current_handler = ${user.id} AND status IN ('pending_assign', 'processing')`,
  supervisor: (user) => `current_handler = ${user.id} AND status = 'processing'`,
  reviewer: (user) => `current_handler = ${user.id} AND status IN ('pending_assign', 'processing', 'closed')`
};

function parseForm(form) {
  if (!form) return null;
  return {
    ...form,
    status_label: statusMap[form.status] || form.status,
    diff_fields: form.diff_fields ? JSON.parse(form.diff_fields) : null,
    online_data: form.online_data ? JSON.parse(form.online_data) : null,
    import_data: form.import_data ? JSON.parse(form.import_data) : null,
    has_diff: form.has_diff === 1
  };
}

async function addProcessRecord(formId, action, prevStatus, nextStatus, operator, remark) {
  await db.run(
    'INSERT INTO process_records (form_id, action, prev_status, next_status, operator_id, operator_name, operator_role, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [formId, action, prevStatus, nextStatus, operator?.id, operator?.name, operator?.role, remark]
  );
}

async function addAuditNote(formId, content, operator, batchId = null) {
  await db.run(
    'INSERT INTO audit_notes (form_id, batch_id, content, operator_id, operator_name) VALUES (?, ?, ?, ?, ?)',
    [formId, batchId, content, operator?.id, operator?.name]
  );
}

async function addException(formId, type, description, missingFields) {
  await db.run(
    'INSERT INTO exception_reasons (form_id, type, description, missing_fields) VALUES (?, ?, ?, ?)',
    [formId, type, description, missingFields ? JSON.stringify(missingFields) : null]
  );
}

async function resolveExceptions(formId, userId) {
  await db.run(
    'UPDATE exception_reasons SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ? WHERE form_id = ? AND resolved = 0',
    [userId, formId]
  );
}

async function findUserByRole(role) {
  return db.queryOne("SELECT id FROM users WHERE role = ? LIMIT 1", [role]);
}

export default async function formRoutes(fastify) {
  fastify.decorate('checkFormAccess', checkFormAccess);

  fastify.get('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { status, keyword, source, page = 1, pageSize = 10 } = request.query;
    const user = request.user;

    let whereClauses = [];
    let params = [];

    const filter = roleListFilter[user.role];
    if (filter) {
      whereClauses.push(filter(user));
    }

    if (status) {
      whereClauses.push('status = ?');
      params.push(status);
    }

    if (keyword) {
      whereClauses.push('(form_no LIKE ? OR borrower_name LIKE ? OR property_address LIKE ?)');
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }

    if (source) {
      whereClauses.push('source = ?');
      params.push(source);
    }

    const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

    const total = (await db.queryOne(`SELECT COUNT(*) as total FROM mortgage_forms ${whereSql}`, params)).total;

    const offset = (page - 1) * pageSize;
    const forms = await db.query(
      `SELECT * FROM mortgage_forms ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return {
      data: forms.map(parseForm),
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    };
  });

  fastify.get('/stats', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const user = request.user;

    let whereClauses = [];
    let params = [];

    const filter = roleListFilter[user.role];
    if (filter) {
      whereClauses.push(filter(user));
    }

    const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

    const allStats = await db.queryOne(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending_assign' THEN 1 ELSE 0 END) as pending_assign,
        SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) as processing,
        SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
        SUM(CASE WHEN has_diff = 1 THEN 1 ELSE 0 END) as has_diff,
        SUM(CASE WHEN EXISTS (SELECT 1 FROM exception_reasons e WHERE e.form_id = mortgage_forms.id AND e.resolved = 0) THEN 1 ELSE 0 END) as exceptions
      FROM mortgage_forms
      ${whereSql}
    `, params);

    return {
      total: allStats.total || 0,
      pending_assign: allStats.pending_assign || 0,
      processing: allStats.processing || 0,
      closed: allStats.closed || 0,
      has_diff: allStats.has_diff || 0,
      exceptions: allStats.exceptions || 0
    };
  });

  fastify.post('/', { preHandler: [fastify.authenticate, fastify.requireRoles('registrar', 'credit_officer')] }, async (request, reply) => {
    const data = request.body;
    const user = request.user;

    const formNo = data.form_no || `DY-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

    const result = await db.run(
      `INSERT INTO mortgage_forms (
        form_no, loan_amount, property_address, property_type, property_area,
        borrower_name, borrower_id_card, borrower_phone,
        valuation_amount, valuation_date, valuation_company,
        archiving_no, archiving_date,
        status, source, import_batch_no,
        created_by, current_handler, remark
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        formNo, data.loan_amount, data.property_address, data.property_type, data.property_area,
        data.borrower_name, data.borrower_id_card, data.borrower_phone,
        data.valuation_amount, data.valuation_date, data.valuation_company,
        data.archiving_no, data.archiving_date,
        'pending_assign', data.source || 'online', data.import_batch_no,
        user.id, data.assigned_to || user.id, data.remark
      ]
    );

    const formId = result.lastID;

    await addProcessRecord(formId, 'create', null, 'pending_assign', user, '创建抵押资料单');

    if (data.attachments && data.attachments.length > 0) {
      for (const att of data.attachments) {
        await db.run(
          'INSERT INTO attachments (form_id, file_name, file_type, file_size, source, upload_by) VALUES (?, ?, ?, ?, ?, ?)',
          [formId, att.file_name, att.file_type, att.file_size, att.source || 'online', user.id]
        );
      }
    }

    reply.status(201);
    return { id: formId, form_no: formNo };
  });

  fastify.post('/batch', { preHandler: [fastify.authenticate, fastify.requireRoles('registrar')] }, async (request, reply) => {
    const { items } = request.body;
    const user = request.user;
    const batchNo = `PC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

    const batchResult = await db.run(
      'INSERT INTO batch_records (batch_no, total_count, created_by) VALUES (?, ?, ?)',
      [batchNo, items.length, user.id]
    );

    const batchId = batchResult.lastID;

    let successCount = 0;
    let failCount = 0;
    const results = [];

    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      try {
        if (!item.borrower_name || !item.property_address || !item.loan_amount) {
          throw { type: 'missing_evidence', message: '缺少必填字段：借款人姓名、房产地址、贷款金额' };
        }

        if (!item.borrower_id_card) {
          throw { type: 'missing_evidence', message: '缺少身份证号' };
        }

        if (item._version && item._version < 2) {
          throw { type: 'old_version', message: '数据版本过旧，请使用最新模板' };
        }

        const existing = await db.queryOne('SELECT id FROM mortgage_forms WHERE form_no = ?', [item.form_no]);
        if (existing) {
          throw { type: 'status_conflict', message: `单据号 ${item.form_no} 已存在` };
        }

        if (item.property_type === '受限资产' && user.role !== 'reviewer') {
          throw { type: 'unauthorized', message: '受限资产需复核负责人处理' };
        }

        const formNo = item.form_no || `DY-${new Date().getFullYear()}-${String(Date.now() + index).slice(-6)}`;
        const formResult = await db.run(
          `INSERT INTO mortgage_forms (
            form_no, loan_amount, property_address, property_type, property_area,
            borrower_name, borrower_id_card, borrower_phone,
            valuation_amount, valuation_date, valuation_company,
            status, source, import_batch_no, created_by, current_handler, remark
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            formNo, item.loan_amount, item.property_address, item.property_type || '住宅', item.property_area,
            item.borrower_name, item.borrower_id_card, item.borrower_phone,
            item.valuation_amount, item.valuation_date, item.valuation_company,
            'pending_assign', 'import', batchNo, user.id, user.id, item.remark
          ]
        );

        const formId = formResult.lastID;
        successCount++;

        await addProcessRecord(formId, 'batch_import', null, 'pending_assign', user, `批量导入（批次：${batchNo}）`);

        await db.run(
          'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [batchId, formId, index + 1, 'success', null, null, JSON.stringify(item)]
        );
        results.push({ row_index: index + 1, status: 'success', form_no: formNo, form_id: formId, raw_data: item });

      } catch (err) {
        failCount++;
        const errorType = err.type || 'unknown';
        const errorMessage = err.message || '未知错误';
        await db.run(
          'INSERT INTO batch_items (batch_id, form_id, row_index, status, error_type, error_message, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [batchId, null, index + 1, 'fail', errorType, errorMessage, JSON.stringify(item)]
        );
        results.push({ row_index: index + 1, status: 'fail', error_type: errorType, error_message: errorMessage, raw_data: item, form_no: item.form_no || null });
      }
    }

    await db.run(
      'UPDATE batch_records SET success_count = ?, fail_count = ? WHERE id = ?',
      [successCount, failCount, batchId]
    );

    return {
      batch_id: batchId,
      batch_no: batchNo,
      total_count: items.length,
      success_count: successCount,
      fail_count: failCount,
      items: results
    };
  });

  fastify.get('/batch/:batchId', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { batchId } = request.params;
    const user = request.user;

    let batch;
    if (/^\d+$/.test(batchId)) {
      batch = await db.queryOne('SELECT * FROM batch_records WHERE id = ?', [batchId]);
    } else {
      batch = await db.queryOne('SELECT * FROM batch_records WHERE batch_no = ?', [batchId]);
    }

    if (!batch) {
      return reply.status(404).send({ error: '批次不存在' });
    }

    if (!['credit_officer', 'risk_control', 'loan_supervisor'].includes(user.role)) {
      if (batch.created_by !== user.id) {
        return reply.status(403).send({ error: '无权查看该批次' });
      }
    }

    const items = await db.query(`
      SELECT bi.id, bi.batch_id, bi.form_id, bi.row_index, bi.status AS item_status,
             bi.error_type, bi.error_message, bi.raw_data, bi.created_at,
             mf.form_no, mf.status AS form_status
      FROM batch_items bi
      LEFT JOIN mortgage_forms mf ON bi.form_id = mf.id
      WHERE bi.batch_id = ?
      ORDER BY bi.row_index
    `, [batch.id]);

    return {
      ...batch,
      items: items.map(item => ({
        ...item,
        status: item.item_status,
        raw_data: item.raw_data ? JSON.parse(item.raw_data) : null
      }))
    };
  });

  fastify.get('/:id', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const form = await db.queryOne('SELECT * FROM mortgage_forms WHERE id = ?', [request.params.id]);
    return parseForm(form);
  });

  fastify.patch('/:id/status', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const { action, remark } = request.body;
    const form = request.form;
    const user = request.user;

    const allowedActions = actionMap[user.role] || [];
    if (!allowedActions.includes(action)) {
      return reply.status(403).send({ error: '无权执行该操作' });
    }

    let nextStatus = form.status;
    let nextHandlerId = form.current_handler;
    let actionRemark = remark || '';

    switch (action) {
      case 'supplement': {
        if (!['pending_assign', 'processing'].includes(form.status)) {
          return reply.status(400).send({ error: '当前状态不允许补正' });
        }
        nextStatus = 'pending_assign';
        await resolveExceptions(form.id, user.id);
        nextHandlerId = user.id;
        actionRemark = actionRemark || '提交补正材料，异常已解决';
        break;
      }

      case 'request_supplement': {
        if (form.status === 'closed') {
          return reply.status(400).send({ error: '已关闭单据不允许发起补正' });
        }
        nextStatus = 'processing';
        await addException(form.id, 'missing_evidence', actionRemark || '需要补充相关证明材料');
        const registrar = await findUserByRole('registrar');
        nextHandlerId = registrar?.id || user.id;
        actionRemark = actionRemark || '发起补正要求';
        break;
      }

      case 'verify_pass': {
        if (form.status !== 'processing') {
          return reply.status(400).send({ error: '当前状态不允许办理' });
        }
        nextStatus = 'processing';
        nextHandlerId = form.current_handler;
        actionRemark = actionRemark || '抵押资料审核通过，待估值复核';
        break;
      }

      case 'verify_fail': {
        if (form.status !== 'processing') {
          return reply.status(400).send({ error: '当前状态不允许办理' });
        }
        nextStatus = 'processing';
        await addException(form.id, 'missing_evidence', actionRemark || '抵押资料审核不通过，需要补正');
        const registrar = await findUserByRole('registrar');
        nextHandlerId = registrar?.id || form.current_handler;
        actionRemark = actionRemark || '抵押资料审核不通过，退回补正';
        break;
      }

      case 'valuation_pass': {
        if (form.status !== 'processing') {
          return reply.status(400).send({ error: '当前状态不允许估值复核' });
        }
        nextStatus = 'processing';
        const reviewer = await findUserByRole('reviewer');
        nextHandlerId = reviewer?.id || form.current_handler;
        actionRemark = actionRemark || '估值复核通过，进入归档确认';
        break;
      }

      case 'valuation_fail': {
        if (form.status !== 'processing') {
          return reply.status(400).send({ error: '当前状态不允许估值复核' });
        }
        nextStatus = 'processing';
        await addException(form.id, 'data_conflict', actionRemark || '估值复核不通过，需要重新评估');
        const registrar = await findUserByRole('registrar');
        nextHandlerId = registrar?.id || form.current_handler;
        actionRemark = actionRemark || '估值复核不通过，退回补正';
        break;
      }

      case 'archive_pass': {
        if (form.status !== 'processing') {
          return reply.status(400).send({ error: '当前状态不允许归档确认' });
        }
        nextStatus = 'closed';
        nextHandlerId = form.current_handler;
        actionRemark = actionRemark || '归档确认完成';
        break;
      }

      case 'archive_fail': {
        if (form.status !== 'processing') {
          return reply.status(400).send({ error: '当前状态不允许归档确认' });
        }
        nextStatus = 'processing';
        await addException(form.id, 'data_conflict', actionRemark || '归档确认不通过');
        const registrar = await findUserByRole('registrar');
        nextHandlerId = registrar?.id || form.current_handler;
        actionRemark = actionRemark || '归档确认不通过，退回补正';
        break;
      }

      default:
        return reply.status(400).send({ error: '未知操作类型' });
    }

    await db.run(
      'UPDATE mortgage_forms SET status = ?, current_handler = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [nextStatus, nextHandlerId, form.id]
    );

    await addProcessRecord(form.id, action, form.status, nextStatus, user, actionRemark);

    if (remark) {
      await addAuditNote(form.id, remark, user);
    }

    return { success: true, status: nextStatus, status_label: statusMap[nextStatus] };
  });

  fastify.put('/:id/supplement', { preHandler: [fastify.authenticate, fastify.checkFormAccess, fastify.requireRoles('registrar')] }, async (request, reply) => {
    const { remark, attachments } = request.body;
    const form = request.form;
    const user = request.user;

    if (!['pending_assign', 'processing'].includes(form.status)) {
      return reply.status(400).send({ error: '当前状态不允许补正' });
    }

    const unresolved = await db.queryOne('SELECT COUNT(*) as cnt FROM exception_reasons WHERE form_id = ? AND resolved = 0', [form.id]);
    if (unresolved.cnt === 0 && !remark) {
      return reply.status(400).send({ error: '没有需要补正的异常' });
    }

    if (attachments && attachments.length > 0) {
      for (const att of attachments) {
        await db.run(
          'INSERT INTO attachments (form_id, file_name, file_type, file_size, source, upload_by) VALUES (?, ?, ?, ?, ?, ?)',
          [form.id, att.file_name, att.file_type, att.file_size, att.source || 'online', user.id]
        );
      }
    }

    await resolveExceptions(form.id, user.id);

    await addProcessRecord(form.id, 'supplement', form.status, 'pending_assign', user, remark || '提交补正材料');
    if (remark) {
      await addAuditNote(form.id, '补正说明：' + remark, user);
    }

    await db.run(
      'UPDATE mortgage_forms SET status = ?, current_handler = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      ['pending_assign', user.id, form.id]
    );

    return { success: true, message: '补正提交成功，异常已解决' };
  });

  fastify.get('/:id/attachments', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const attachments = await db.query('SELECT * FROM attachments WHERE form_id = ? ORDER BY created_at DESC', [request.params.id]);
    return { data: attachments, total: attachments.length };
  });

  fastify.post('/:id/attachments', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const { file_name, file_type, file_size, source } = request.body;
    const user = request.user;

    const result = await db.run(
      'INSERT INTO attachments (form_id, file_name, file_type, file_size, source, upload_by) VALUES (?, ?, ?, ?, ?, ?)',
      [request.params.id, file_name, file_type, file_size, source || 'online', user.id]
    );

    return { id: result.lastID };
  });

  fastify.get('/:id/process-records', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const records = await db.query(
      'SELECT * FROM process_records WHERE form_id = ? ORDER BY created_at DESC',
      [request.params.id]
    );
    return { data: records, total: records.length };
  });

  fastify.get('/:id/audit-notes', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const notes = await db.query(
      'SELECT * FROM audit_notes WHERE form_id = ? ORDER BY created_at DESC',
      [request.params.id]
    );
    return { data: notes, total: notes.length };
  });

  fastify.post('/:id/audit-notes', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const { content } = request.body;
    const user = request.user;

    const result = await db.run(
      'INSERT INTO audit_notes (form_id, batch_id, content, operator_id, operator_name) VALUES (?, ?, ?, ?, ?)',
      [request.params.id, null, content, user.id, user.name]
    );

    return { id: result.lastID };
  });

  fastify.get('/batch/:batchId/audit-notes', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { batchId } = request.params;
    const user = request.user;

    let batch;
    if (/^\d+$/.test(batchId)) {
      batch = await db.queryOne('SELECT * FROM batch_records WHERE id = ?', [batchId]);
    } else {
      batch = await db.queryOne('SELECT * FROM batch_records WHERE batch_no = ?', [batchId]);
    }

    if (!batch) {
      return reply.status(404).send({ error: '批次不存在' });
    }

    if (!['credit_officer', 'risk_control', 'loan_supervisor'].includes(user.role)) {
      if (batch.created_by !== user.id) {
        return reply.status(403).send({ error: '无权查看该批次' });
      }
    }

    const notes = await db.query(
      'SELECT * FROM audit_notes WHERE batch_id = ? ORDER BY created_at DESC',
      [batch.id]
    );
    return { data: notes, total: notes.length };
  });

  fastify.get('/:id/exceptions', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const exceptions = await db.query(`
      SELECT e.*, u.name as resolved_by_name
      FROM exception_reasons e
      LEFT JOIN users u ON e.resolved_by = u.id
      WHERE e.form_id = ?
      ORDER BY e.created_at DESC
    `, [request.params.id]);

    return {
      data: exceptions.map(e => ({
        ...e,
        missing_fields: e.missing_fields ? JSON.parse(e.missing_fields) : null,
        resolved: e.resolved === 1
      })),
      total: exceptions.length
    };
  });

  fastify.patch('/:id/exceptions/:exId/resolve', { preHandler: [fastify.authenticate, fastify.checkFormAccess] }, async (request, reply) => {
    const { exId } = request.params;
    const user = request.user;

    await db.run(
      'UPDATE exception_reasons SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ? WHERE id = ? AND form_id = ?',
      [user.id, exId, request.params.id]
    );

    return { success: true };
  });
}
