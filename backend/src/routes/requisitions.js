const Router = require('koa-router');

const router = new Router();

const STATUS_MAP = {
  pending: '待签收',
  abnormal: '异常回传',
  completed: '签收完成'
};

const addProcessTrace = async (db, requisitionId, action, fromStatus, toStatus, operatorId, operatorName, operatorRole, extra = {}) => {
  const result = await db.execute(`
    INSERT INTO process_traces (
      requisition_id, action, from_status, to_status,
      operator_id, operator_name, operator_role, comment,
      correction_reason, return_opinion, audit_remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    requisitionId, action, fromStatus, toStatus,
    operatorId, operatorName, operatorRole,
    extra.comment || null,
    extra.correction_reason || null,
    extra.return_opinion || null,
    extra.audit_remark || null
  ]);
  return result.lastInsertRowid;
};

const addAuditNote = async (db, requisitionId, traceId, type, content, operatorId, operatorName) => {
  await db.execute(`
    INSERT INTO audit_notes (requisition_id, trace_id, type, content, operator_id, operator_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `, [requisitionId, traceId, type, content, operatorId, operatorName]);
};

const addBlockedAudit = async (db, requisitionId, action, fromStatus, toStatus,
  operatorId, operatorName, operatorRole, blockType, blockReason, extra = {}) => {
  const traceId = await addProcessTrace(
    db, requisitionId, action, fromStatus, toStatus,
    operatorId, operatorName, operatorRole,
    { ...extra, comment: `[拦截-${blockType}] ${blockReason}`, audit_remark: blockReason }
  );
  await addAuditNote(db, requisitionId, traceId, blockType, blockReason, operatorId, operatorName);
  return traceId;
};

router.get('/', async (ctx) => {
  const db = ctx.state.db;
  const {
    status, keyword, campus, grade, source,
    submitter, handler, page = 1, pageSize = 20
  } = ctx.query;

  const offset = (page - 1) * pageSize;
  let whereSql = 'WHERE 1=1';
  const params = [];

  if (status) {
    whereSql += ' AND status = ?';
    params.push(status);
  }
  if (keyword) {
    whereSql += ' AND (requisition_no LIKE ? OR title LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  if (campus) {
    whereSql += ' AND campus = ?';
    params.push(campus);
  }
  if (grade) {
    whereSql += ' AND grade = ?';
    params.push(grade);
  }
  if (source) {
    whereSql += ' AND source = ?';
    params.push(source);
  }
  if (submitter) {
    whereSql += ' AND submitter_name LIKE ?';
    params.push(`%${submitter}%`);
  }
  if (handler) {
    whereSql += ' AND handler_name LIKE ?';
    params.push(`%${handler}%`);
  }

  const countSql = `SELECT COUNT(*) as total FROM requisitions ${whereSql}`;
  const { total } = await db.queryOne(countSql, params);

  const listSql = `SELECT * FROM requisitions ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`;
  const listParams = [...params, parseInt(pageSize), parseInt(offset)];
  const list = await db.query(listSql, listParams);

  const listWithStatusLabel = list.map(item => ({
    ...item,
    status_label: STATUS_MAP[item.status] || item.status
  }));

  ctx.body = {
    success: true,
    data: {
      list: listWithStatusLabel,
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    }
  };
});

router.get('/:id', async (ctx) => {
  const db = ctx.state.db;
  const { id } = ctx.params;

  const requisition = await db.queryOne('SELECT * FROM requisitions WHERE id = ?', [id]);
  if (!requisition) {
    ctx.status = 404;
    ctx.body = { success: false, message: '领用单不存在' };
    return;
  }

  requisition.status_label = STATUS_MAP[requisition.status] || requisition.status;

  if (requisition.diff_fields) {
    try {
      requisition.diff_fields = JSON.parse(requisition.diff_fields);
    } catch (e) {
      requisition.diff_fields = null;
    }
  }
  if (requisition.import_source_data) {
    try {
      requisition.import_source_data = JSON.parse(requisition.import_source_data);
    } catch (e) {
      requisition.import_source_data = null;
    }
  }

  const items = await db.query('SELECT * FROM requisition_items WHERE requisition_id = ? ORDER BY id', [id]);
  const itemsWithDiff = items.map(item => {
    const result = { ...item };
    if (item.diff_fields) {
      try { result.diff_fields = JSON.parse(item.diff_fields); } catch (e) { result.diff_fields = null; }
    }
    if (item.import_data) {
      try { result.import_data = JSON.parse(item.import_data); } catch (e) { result.import_data = null; }
    }
    result.status_label = STATUS_MAP[item.status] || item.status;
    return result;
  });

  const traces = await db.query(`
    SELECT * FROM process_traces
    WHERE requisition_id = ?
    ORDER BY id DESC
  `, [id]);

  const auditNotes = await db.query(`
    SELECT * FROM audit_notes
    WHERE requisition_id = ?
    ORDER BY id DESC
  `, [id]);

  const attachments = await db.query(`
    SELECT * FROM attachments
    WHERE requisition_id = ?
    ORDER BY id DESC
  `, [id]);

  const backorders = await db.query(`
    SELECT * FROM backorders
    WHERE requisition_id = ?
    ORDER BY id DESC
  `, [id]);

  ctx.body = {
    success: true,
    data: {
      requisition,
      items: itemsWithDiff,
      traces,
      audit_notes: auditNotes,
      attachments,
      backorders
    }
  };
});

router.post('/', async (ctx) => {
  const db = ctx.state.db;
  const userId = ctx.state.userId;
  const userRole = ctx.state.userRole;

  if (!userId || userRole !== 'teacher') {
    ctx.status = 403;
    ctx.body = { success: false, message: '只有教务老师可以创建领用单' };
    return;
  }

  const {
    title, campus, grade, class_name, student_count,
    handler_id, due_date, items, remark, evidence, source = 'manual', batch_no = null,
    attachments, diff_fields, audit_remark
  } = ctx.request.body;

  if (!items || items.length === 0) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请添加教材明细' };
    return;
  }

  const user = await db.queryOne('SELECT name FROM users WHERE id = ?', [userId]);
  const handler = handler_id ? await db.queryOne('SELECT name, role FROM users WHERE id = ?', [handler_id]) : null;

  const date = new Date();
  const reqNo = 'REQ' + date.getFullYear() + String(date.getMonth() + 1).padStart(2, '0') +
    String(Math.floor(Math.random() * 1000)).padStart(3, '0');

  const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 0), 0);

  let reqDiffFields = diff_fields || null;
  let reqAuditRemark = audit_remark || null;
  const itemDiffSummaries = [];

  for (const item of items) {
    if (item.diff_fields && item.diff_fields.length > 0) {
      itemDiffSummaries.push({
        item: item.textbook_name || '',
        diffs: item.diff_fields
      });
      if (!reqDiffFields) {
        reqDiffFields = [];
      }
    }
  }

  if (itemDiffSummaries.length > 0) {
    reqDiffFields = JSON.stringify(itemDiffSummaries);
    if (!reqAuditRemark) {
      reqAuditRemark = '教材信息与系统数据存在差异';
    }
  }

  const result = await db.execute(`
    INSERT INTO requisitions (
      requisition_no, title, campus, grade, class_name, student_count,
      status, source, batch_no, submitter_id, submitter_name,
      handler_id, handler_name, submit_time, due_date,
      total_quantity, evidence, remark, diff_fields, audit_remark
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    reqNo, title, campus, grade, class_name, student_count || 0,
    source, batch_no, userId, user.name,
    handler_id, handler ? handler.name : null,
    new Date().toISOString(), due_date,
    totalQuantity, evidence || null, remark || null, reqDiffFields, reqAuditRemark
  ]);

  const requisitionId = result.lastInsertRowid;

  for (const item of items) {
    const textbook = item.textbook_id
      ? await db.queryOne('SELECT * FROM textbooks WHERE id = ?', [item.textbook_id])
      : null;

    let itemDiff = null;
    if (item.diff_fields && item.diff_fields.length > 0) {
      itemDiff = JSON.stringify(item.diff_fields);
    } else if (textbook && item.textbook_name && textbook.name !== item.textbook_name) {
      itemDiff = JSON.stringify([{
        field: 'textbook_name',
        label: '教材名称',
        import_value: item.textbook_name,
        system_value: textbook.name
      }]);
    }

    let itemFailReason = item.fail_reason || null;
    if (textbook && textbook.stock < (item.quantity || 0)) {
      itemFailReason = '库存不足，当前库存' + textbook.stock + '本，申请' + item.quantity + '本';
    }

    await db.execute(`
      INSERT INTO requisition_items (
        requisition_id, textbook_id, textbook_name, isbn, subject, grade,
        quantity, status, remark, import_data, diff_fields, fail_reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)
    `, [
      requisitionId,
      item.textbook_id || null,
      item.textbook_name || (textbook ? textbook.name : ''),
      item.isbn || (textbook ? textbook.isbn : null),
      item.subject || (textbook ? textbook.subject : null),
      item.grade || grade,
      item.quantity || 0,
      item.remark || '',
      item.import_data ? JSON.stringify(item.import_data) : null,
      itemDiff,
      itemFailReason
    ]);
  }

  const traceId = await addProcessTrace(
    db, requisitionId, 'submit', null, 'pending',
    userId, user.name, 'teacher',
    { comment: '教务老师提交领用申请', audit_remark: reqAuditRemark }
  );

  if (attachments && Array.isArray(attachments)) {
    for (const att of attachments) {
      await db.execute(`
        INSERT INTO attachments (requisition_id, type, filename, original_name, uploaded_by, item_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [requisitionId, att.type || 'evidence', att.filename || att.name || '', att.original_name || att.name || '', userId, att.item_id || null]);
    }
  }

  if (itemDiffSummaries.length > 0) {
    await addAuditNote(db, requisitionId, traceId, 'diff',
      '教材信息与系统数据存在差异: ' + itemDiffSummaries.map(s => s.item).join(', '),
      userId, user.name);
  }

  if (attachments && Array.isArray(attachments) && attachments.length > 0) {
    await addAuditNote(db, requisitionId, traceId, 'attachment',
      '提交附件: ' + attachments.map(a => a.filename || a.name || '').join(', '),
      userId, user.name);
  }

  if (reqAuditRemark && itemDiffSummaries.length === 0) {
    await addAuditNote(db, requisitionId, traceId, 'submit_note', reqAuditRemark, userId, user.name);
  }

  ctx.body = {
    success: true,
    data: { id: requisitionId, requisition_no: reqNo },
    message: '领用单创建成功'
  };
});

router.post('/:id/handle', async (ctx) => {
  const db = ctx.state.db;
  const userId = ctx.state.userId;
  const userRole = ctx.state.userRole;

  if (!userId || userRole !== 'headteacher') {
    ctx.status = 403;
    ctx.body = { success: false, message: '只有班主任可以处理领用单' };
    return;
  }

  const { id } = ctx.params;
  const { action, items, correction_reason, return_opinion, comment, evidence, attachments } = ctx.request.body;

  const requisition = await db.queryOne('SELECT * FROM requisitions WHERE id = ?', [id]);
  if (!requisition) {
    ctx.status = 404;
    ctx.body = { success: false, message: '领用单不存在' };
    return;
  }

  const user = await db.queryOne('SELECT name, campus FROM users WHERE id = ?', [userId]);

  if (requisition.handler_id && requisition.handler_id !== userId) {
    await addBlockedAudit(
      db, id, 'handle_blocked', requisition.status, requisition.status,
      userId, user.name, 'headteacher', 'permission_denied',
      `越权操作：指派班主任是 ID=${requisition.handler_id}(${requisition.handler_name || ''})，当前操作人无处理权限`
    );
    ctx.status = 403;
    ctx.body = { success: false, message: `该领用单已指派给${requisition.handler_name}处理，您无操作权限` };
    return;
  }

  if (user.campus && requisition.campus && user.campus !== requisition.campus) {
    await addBlockedAudit(
      db, id, 'handle_blocked', requisition.status, requisition.status,
      userId, user.name, 'headteacher', 'campus_mismatch',
      `校区不一致：操作人校区=${user.campus}，领用单校区=${requisition.campus}`
    );
    ctx.status = 403;
    ctx.body = { success: false, message: `您是${user.campus}班主任，无法处理${requisition.campus}的领用单` };
    return;
  }

  if (requisition.status !== 'pending' && requisition.status !== 'abnormal') {
    await addBlockedAudit(
      db, id, 'handle_blocked', requisition.status, requisition.status,
      userId, user.name, 'headteacher', 'status_conflict',
      `状态冲突：当前状态=${requisition.status}，班主任仅允许处理 pending/abnormal`
    );
    ctx.status = 400;
    ctx.body = { success: false, message: '当前状态不允许处理，仅待签收或异常回传状态可处理' };
    return;
  }

  const fromStatus = requisition.status;
  const isRehandleFromPrincipal = (requisition.status === 'abnormal' && requisition.return_opinion);

  if (action === 'return' && requisition.status === 'pending') {
    if (!return_opinion || return_opinion.trim() === '') {
      await addBlockedAudit(
        db, id, 'return_blocked', requisition.status, requisition.status,
        userId, user.name, 'headteacher', 'missing_reason',
        '缺少退回意见：班主任退回教务老师必须填写退回意见'
      );
      ctx.status = 400;
      ctx.body = { success: false, message: '退回必须填写退回意见' };
      return;
    }
    if (!correction_reason || correction_reason.trim() === '') {
      await addBlockedAudit(
        db, id, 'return_blocked', requisition.status, requisition.status,
        userId, user.name, 'headteacher', 'missing_reason',
        '缺少补正原因：班主任退回时必须告诉教务老师具体需要补正什么'
      );
      ctx.status = 400;
      ctx.body = { success: false, message: '退回必须填写补正原因（告诉教务老师改什么）' };
      return;
    }

    await db.execute(`
      UPDATE requisitions SET
        status = 'pending',
        correction_reason = ?,
        return_opinion = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [correction_reason || null, return_opinion, id]);

    const traceId = await addProcessTrace(
      db, id, 'return', fromStatus, 'pending',
      userId, user.name, 'headteacher',
      { comment: comment || '退回补正', correction_reason, return_opinion }
    );

    if (attachments && Array.isArray(attachments)) {
      for (const att of attachments) {
        await db.execute(`
          INSERT INTO attachments (requisition_id, type, filename, original_name, uploaded_by)
          VALUES (?, ?, ?, ?, ?)
        `, [id, att.type || 'evidence', att.filename || att.name || '', att.original_name || att.name || '', userId]);
      }
    }

    await addAuditNote(db, id, traceId, 'return', '退回补正：' + return_opinion, userId, user.name);
    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      await addAuditNote(db, id, traceId, 'attachment',
        '处理时提交附件: ' + attachments.map(a => a.filename || a.name || '').join(', '),
        userId, user.name);
    }

    ctx.body = { success: true, message: '已退回补正' };
    return;
  }

  if (action === 'complete' || action === 'abnormal') {
    if (isRehandleFromPrincipal && (!correction_reason || correction_reason.trim() === '')) {
      await addBlockedAudit(
        db, id, 'handle_blocked', requisition.status, requisition.status,
        userId, user.name, 'headteacher', 'missing_reason',
        '缺少补正原因：校长退回后重新处理必须填写补正说明（针对校长退回意见的回应）'
      );
      ctx.status = 400;
      ctx.body = { success: false, message: '校长退回后重新处理，必须填写补正原因（回应校长退回意见）' };
      return;
    }

    if (!items || items.length === 0) {
      await addBlockedAudit(
        db, id, 'handle_blocked', requisition.status, requisition.status,
        userId, user.name, 'headteacher', 'missing_reason',
        '缺少处理明细：班主任处理时必须提交签收明细'
      );
      ctx.status = 400;
      ctx.body = { success: false, message: '请提交处理明细' };
      return;
    }

    let receivedQty = 0;
    let abnormalQty = 0;
    let backorderQty = 0;

    for (const item of items) {
      const dbItem = await db.queryOne('SELECT * FROM requisition_items WHERE id = ? AND requisition_id = ?', [item.id, id]);
      if (!dbItem) continue;

      const textbook = dbItem.textbook_id
        ? await db.queryOne('SELECT * FROM textbooks WHERE id = ?', [dbItem.textbook_id])
        : null;

      const stockBefore = textbook ? textbook.stock : 0;
      const qty = Math.min(item.received_quantity || 0, dbItem.quantity);
      const abnormal = Math.min(item.abnormal_quantity || 0, dbItem.quantity - qty);
      const backorder = dbItem.quantity - qty - abnormal;

      let itemStatus = 'pending';
      if (qty >= dbItem.quantity) itemStatus = 'completed';
      else if (backorder > 0) itemStatus = 'backorder';

      if (textbook) {
        await db.execute('UPDATE textbooks SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [qty, textbook.id]);
      }

      const stockAfter = textbook ? Math.max(0, textbook.stock - qty) : 0;

      await db.execute(`
        UPDATE requisition_items SET
          received_quantity = ?, abnormal_quantity = ?, backorder_quantity = ?,
          stock_before = ?, stock_after = ?, status = ?, fail_reason = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [qty, abnormal, backorder, stockBefore, stockAfter, itemStatus, item.fail_reason || null, item.id]);

      receivedQty += qty;
      abnormalQty += abnormal;
      backorderQty += backorder;

      await db.execute('DELETE FROM backorders WHERE item_id = ?', [item.id]);
      if (backorder > 0) {
        await db.execute(`
          INSERT INTO backorders (
            requisition_id, item_id, textbook_name, quantity, status,
            handler_id, handler_name, remark
          ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)
        `, [id, item.id, dbItem.textbook_name, backorder, userId, user.name, item.fail_reason || '库存不足']);
      }
    }

    const toStatus = (action === 'abnormal' || backorderQty > 0 || abnormalQty > 0) ? 'abnormal' : 'completed';

    await db.execute(`
      UPDATE requisitions SET
        status = ?, handler_id = ?, handler_name = ?, handle_time = ?,
        received_quantity = ?, abnormal_quantity = ?, backorder_quantity = ?,
        evidence = ?,
        correction_reason = ?,
        return_opinion = CASE WHEN ? = 'completed' THEN NULL ELSE return_opinion END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      toStatus, userId, user.name, new Date().toISOString(),
      receivedQty, abnormalQty, backorderQty,
      evidence || requisition.evidence,
      isRehandleFromPrincipal ? correction_reason : requisition.correction_reason,
      toStatus,
      id
    ]);

    const traceId = await addProcessTrace(
      db, id, 'handle', fromStatus, toStatus,
      userId, user.name, 'headteacher',
      {
        comment: comment || (toStatus === 'completed' ? '签收完成' : '存在异常，待校长确认') +
          (isRehandleFromPrincipal ? '（校长退回后重新处理）' : ''),
        correction_reason: isRehandleFromPrincipal ? correction_reason : null,
        return_opinion
      }
    );

    if (attachments && Array.isArray(attachments)) {
      for (const att of attachments) {
        await db.execute(`
          INSERT INTO attachments (requisition_id, type, filename, original_name, uploaded_by)
          VALUES (?, ?, ?, ?, ?)
        `, [id, att.type || 'evidence', att.filename || att.name || '', att.original_name || att.name || '', userId]);
      }
    }

    if (toStatus === 'abnormal') {
      await addAuditNote(db, id, traceId, 'abnormal',
        '异常回传：异常' + abnormalQty + '本，缺货' + backorderQty + '本',
        userId, user.name);
    }
    if (isRehandleFromPrincipal) {
      await addAuditNote(db, id, traceId, 'correction_note',
        '补正说明（回应校长退回）: ' + (correction_reason || '已按要求补正'),
        userId, user.name);
    }
    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      await addAuditNote(db, id, traceId, 'attachment',
        '处理时提交附件: ' + attachments.map(a => a.filename || a.name || '').join(', '),
        userId, user.name);
    }

    ctx.body = { success: true, message: toStatus === 'completed' ? '签收完成' : '已提交异常处理' };
    return;
  }

  ctx.status = 400;
  ctx.body = { success: false, message: '无效的操作类型' };
});

router.post('/:id/confirm', async (ctx) => {
  const db = ctx.state.db;
  const userId = ctx.state.userId;
  const userRole = ctx.state.userRole;

  if (!userId || userRole !== 'principal') {
    ctx.status = 403;
    ctx.body = { success: false, message: '只有校区校长可以确认' };
    return;
  }

  const { id } = ctx.params;
  const { action, comment, correction_reason, return_opinion, attachments } = ctx.request.body;

  const requisition = await db.queryOne('SELECT * FROM requisitions WHERE id = ?', [id]);
  if (!requisition) {
    ctx.status = 404;
    ctx.body = { success: false, message: '领用单不存在' };
    return;
  }

  const user = await db.queryOne('SELECT name, campus FROM users WHERE id = ?', [userId]);

  if (user.campus && requisition.campus && user.campus !== requisition.campus) {
    await addBlockedAudit(
      db, id, 'confirm_blocked', requisition.status, requisition.status,
      userId, user.name, 'principal', 'campus_mismatch',
      `校区不一致：校长校区=${user.campus}，领用单校区=${requisition.campus}`
    );
    ctx.status = 403;
    ctx.body = { success: false, message: `您是${user.campus}校长，无法确认${requisition.campus}的领用单` };
    return;
  }

  if (!requisition.handler_id) {
    await addBlockedAudit(
      db, id, 'confirm_blocked', requisition.status, requisition.status,
      userId, user.name, 'principal', 'flow_conflict',
      '流转冲突：该领用单还没有指派班主任处理，校长无法越权确认'
    );
    ctx.status = 400;
    ctx.body = { success: false, message: '该领用单尚未指派班主任处理，校长无法直接确认' };
    return;
  }

  if (requisition.status !== 'abnormal' && requisition.status !== 'completed') {
    await addBlockedAudit(
      db, id, 'confirm_blocked', requisition.status, requisition.status,
      userId, user.name, 'principal', 'status_conflict',
      `状态冲突：当前状态=${requisition.status}，校长仅允许确认 abnormal/completed`
    );
    ctx.status = 400;
    ctx.body = { success: false, message: '当前状态不允许确认，需班主任处理后（异常回传/签收完成）校长才可确认' };
    return;
  }

  const fromStatus = requisition.status;

  if (action === 'confirm') {
    await db.execute(`
      UPDATE requisitions SET
        status = 'completed',
        confirmer_id = ?, confirmer_name = ?, confirm_time = ?,
        return_opinion = NULL, correction_reason = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [userId, user.name, new Date().toISOString(), id]);

    const traceId = await addProcessTrace(
      db, id, 'confirm', fromStatus, 'completed',
      userId, user.name, 'principal',
      { comment: comment || '校长确认归档' }
    );

    if (attachments && Array.isArray(attachments)) {
      for (const att of attachments) {
        await db.execute(`
          INSERT INTO attachments (requisition_id, type, filename, original_name, uploaded_by)
          VALUES (?, ?, ?, ?, ?)
        `, [id, att.type || 'evidence', att.filename || att.name || '', att.original_name || att.name || '', userId]);
      }
    }

    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      await addAuditNote(db, id, traceId, 'attachment',
        '确认时提交附件: ' + attachments.map(a => a.filename || a.name || '').join(', '),
        userId, user.name);
    }

    ctx.body = { success: true, message: '确认完成，已归档' };
  } else if (action === 'return') {
    if (!return_opinion || return_opinion.trim() === '') {
      await addBlockedAudit(
        db, id, 'confirm_blocked', requisition.status, requisition.status,
        userId, user.name, 'principal', 'missing_reason',
        '缺少退回意见：校长退回班主任必须填写退回意见'
      );
      ctx.status = 400;
      ctx.body = { success: false, message: '退回必须填写退回意见（告诉班主任哪里有问题）' };
      return;
    }
    if (!correction_reason || correction_reason.trim() === '') {
      await addBlockedAudit(
        db, id, 'confirm_blocked', requisition.status, requisition.status,
        userId, user.name, 'principal', 'missing_reason',
        '缺少补正原因：校长退回时必须告诉班主任具体需要补正什么'
      );
      ctx.status = 400;
      ctx.body = { success: false, message: '退回必须填写补正原因（告诉班主任具体改什么）' };
      return;
    }

    await db.execute(`
      UPDATE requisitions SET
        status = 'abnormal',
        correction_reason = ?, return_opinion = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [correction_reason || null, return_opinion, id]);

    const traceId = await addProcessTrace(
      db, id, 'return', fromStatus, 'abnormal',
      userId, user.name, 'principal',
      { comment: comment || '校长退回补正', correction_reason, return_opinion }
    );

    await addAuditNote(db, id, traceId, 'return_principal', '校长退回：' + return_opinion, userId, user.name);

    if (attachments && Array.isArray(attachments)) {
      for (const att of attachments) {
        await db.execute(`
          INSERT INTO attachments (requisition_id, type, filename, original_name, uploaded_by)
          VALUES (?, ?, ?, ?, ?)
        `, [id, att.type || 'evidence', att.filename || att.name || '', att.original_name || att.name || '', userId]);
      }
    }

    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      await addAuditNote(db, id, traceId, 'attachment',
        '退回时提交附件: ' + attachments.map(a => a.filename || a.name || '').join(', '),
        userId, user.name);
    }

    ctx.body = { success: true, message: '已退回班主任处理' };
  } else {
    ctx.status = 400;
    ctx.body = { success: false, message: '无效的操作类型' };
  }
});

router.post('/:id/backorder/handle', async (ctx) => {
  const db = ctx.state.db;
  const userId = ctx.state.userId;
  const userRole = ctx.state.userRole;

  if (!userId || userRole !== 'headteacher') {
    ctx.status = 403;
    ctx.body = { success: false, message: '只有班主任可以处理缺货补发' };
    return;
  }

  const { id } = ctx.params;
  const { backorder_id, evidence, remark, quantity, attachments } = ctx.request.body;

  const requisition = await db.queryOne('SELECT * FROM requisitions WHERE id = ?', [id]);
  if (!requisition) {
    ctx.status = 404;
    ctx.body = { success: false, message: '领用单不存在' };
    return;
  }

  const user = await db.queryOne('SELECT name, campus FROM users WHERE id = ?', [userId]);

  if (requisition.handler_id && requisition.handler_id !== userId) {
    await addBlockedAudit(
      db, id, 'backorder_blocked', requisition.status, requisition.status,
      userId, user.name, 'headteacher', 'permission_denied',
      `越权操作：指派班主任是 ID=${requisition.handler_id}(${requisition.handler_name || ''})，无权处理补发`
    );
    ctx.status = 403;
    ctx.body = { success: false, message: `该领用单指派给${requisition.handler_name}，您无权处理补发` };
    return;
  }

  if (user.campus && requisition.campus && user.campus !== requisition.campus) {
    await addBlockedAudit(
      db, id, 'backorder_blocked', requisition.status, requisition.status,
      userId, user.name, 'headteacher', 'campus_mismatch',
      `校区不一致：操作人=${user.campus}，领用单=${requisition.campus}`
    );
    ctx.status = 403;
    ctx.body = { success: false, message: `您是${user.campus}班主任，无法处理${requisition.campus}的补发` };
    return;
  }

  if (requisition.status !== 'abnormal') {
    await addBlockedAudit(
      db, id, 'backorder_blocked', requisition.status, requisition.status,
      userId, user.name, 'headteacher', 'status_conflict',
      `状态冲突：当前状态=${requisition.status}，仅 abnormal 可处理补发`
    );
    ctx.status = 400;
    ctx.body = { success: false, message: '当前状态不允许处理补发，仅异常回传状态存在缺货补发需求' };
    return;
  }

  const backorder = await db.queryOne('SELECT * FROM backorders WHERE id = ? AND requisition_id = ?', [backorder_id, id]);
  if (!backorder) {
    ctx.status = 404;
    ctx.body = { success: false, message: '补发记录不存在' };
    return;
  }

  if (backorder.status === 'completed') {
    await addBlockedAudit(
      db, id, 'backorder_blocked', requisition.status, requisition.status,
      userId, user.name, 'headteacher', 'status_conflict',
      `补发记录 id=${backorder_id} 已完成，重复提交`
    );
    ctx.status = 400;
    ctx.body = { success: false, message: '该补发记录已处理完成，请勿重复提交' };
    return;
  }

  await db.execute(`
    UPDATE backorders SET
      status = 'completed',
      evidence = ?,
      handler_id = ?, handler_name = ?, handle_time = ?,
      remark = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [evidence, userId, user.name, new Date().toISOString(), remark, backorder_id]);

  const item = await db.queryOne('SELECT * FROM requisition_items WHERE id = ?', [backorder.item_id]);
  if (item) {
    const newReceived = (item.received_quantity || 0) + (quantity || backorder.quantity);
    const newBackorder = Math.max(0, (item.backorder_quantity || 0) - (quantity || backorder.quantity));
    const itemStatus = newBackorder <= 0 ? 'completed' : 'backorder';

    await db.execute(`
      UPDATE requisition_items SET
        received_quantity = ?, backorder_quantity = ?, status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [newReceived, newBackorder, itemStatus, backorder.item_id]);
  }

  const reqItems = await db.query('SELECT * FROM requisition_items WHERE requisition_id = ?', [id]);
  const allCompleted = reqItems.every(i => i.status === 'completed');
  const anyBackorder = reqItems.some(i => i.status === 'backorder');

  if (allCompleted) {
    await db.execute(`
      UPDATE requisitions SET
        status = 'completed', backorder_quantity = 0,
        received_quantity = total_quantity,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [id]);
  } else if (anyBackorder) {
    const sumResult = await db.queryOne(
      'SELECT SUM(backorder_quantity) as total FROM requisition_items WHERE requisition_id = ?',
      [id]
    );
    await db.execute(`
      UPDATE requisitions SET
        status = 'abnormal', backorder_quantity = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [sumResult.total || 0, id]);
  }

  const traceId = await addProcessTrace(
    db, id, 'backorder_complete', 'abnormal', allCompleted ? 'completed' : 'abnormal',
    userId, user.name, 'headteacher',
    { comment: '缺货补发处理：' + backorder.textbook_name + ' ' + (quantity || backorder.quantity) + '本' + (remark ? '，备注：' + remark : '') }
  );

  if (attachments && Array.isArray(attachments)) {
    for (const att of attachments) {
      await db.execute(`
        INSERT INTO attachments (requisition_id, item_id, type, filename, original_name, uploaded_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [id, backorder.item_id, att.type || 'backorder_evidence', att.filename || att.name || '', att.original_name || att.name || '', userId]);
    }
  }

  if (attachments && Array.isArray(attachments) && attachments.length > 0) {
    await addAuditNote(db, id, traceId, 'attachment',
      '补发证据: ' + attachments.map(a => a.filename || a.name || '').join(', '),
      userId, user.name);
  }

  ctx.body = { success: true, message: '补发处理成功' };
});

router.put('/:id', async (ctx) => {
  const db = ctx.state.db;
  const userId = ctx.state.userId;
  const userRole = ctx.state.userRole;

  if (!userId || userRole !== 'teacher') {
    ctx.status = 403;
    ctx.body = { success: false, message: '只有教务老师可以修改领用单' };
    return;
  }

  const { id } = ctx.params;
  const requisition = await db.queryOne('SELECT * FROM requisitions WHERE id = ?', [id]);

  if (!requisition) {
    ctx.status = 404;
    ctx.body = { success: false, message: '领用单不存在' };
    return;
  }

  if (requisition.status !== 'pending') {
    ctx.status = 400;
    ctx.body = { success: false, message: '只能修改待签收状态的领用单' };
    return;
  }

  const {
    title, campus, grade, class_name, student_count,
    handler_id, due_date, remark, evidence
  } = ctx.request.body;

  const handler = handler_id ? await db.queryOne('SELECT name FROM users WHERE id = ?', [handler_id]) : null;

  await db.execute(`
    UPDATE requisitions SET
      title = ?, campus = ?, grade = ?, class_name = ?,
      student_count = ?, handler_id = ?, handler_name = ?,
      due_date = ?, remark = ?, evidence = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    title, campus, grade, class_name,
    student_count || 0, handler_id, handler ? handler.name : null,
    due_date, remark, evidence, id
  ]);

  const user = await db.queryOne('SELECT name FROM users WHERE id = ?', [userId]);
  await addProcessTrace(
    db, id, 'update', 'pending', 'pending',
    userId, user.name, 'teacher',
    { comment: '修改领用单信息' }
  );

  ctx.body = { success: true, message: '修改成功' };
});

router.delete('/:id', async (ctx) => {
  const db = ctx.state.db;
  const userId = ctx.state.userId;
  const userRole = ctx.state.userRole;

  if (!userId || userRole !== 'teacher') {
    ctx.status = 403;
    ctx.body = { success: false, message: '只有教务老师可以删除领用单' };
    return;
  }

  const { id } = ctx.params;
  const requisition = await db.queryOne('SELECT * FROM requisitions WHERE id = ?', [id]);

  if (!requisition) {
    ctx.status = 404;
    ctx.body = { success: false, message: '领用单不存在' };
    return;
  }

  if (requisition.status !== 'pending') {
    ctx.status = 400;
    ctx.body = { success: false, message: '只能删除待签收状态的领用单' };
    return;
  }

  await db.execute('DELETE FROM requisitions WHERE id = ?', [id]);

  ctx.body = { success: true, message: '删除成功' };
});

router.get('/status/enum', async (ctx) => {
  const statuses = [
    { value: 'pending', label: '待签收' },
    { value: 'abnormal', label: '异常回传' },
    { value: 'completed', label: '签收完成' }
  ];
  ctx.body = { success: true, data: statuses };
});

module.exports = router;
