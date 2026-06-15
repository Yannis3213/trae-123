const Router = require('koa-router');
const { getDb } = require('./db');
const { authenticate, ROLES, STATUS, STATUS_FLOW, ROLE_PERMISSIONS, getToday, getDeadlineGroup, getRequestFull, enrichRequestList, validateClearException, validateResetDeadline, validateFixMaterial } = require('./common');
const { v4: uuid } = require('uuid');

const router = new Router({ prefix: '/api' });

router.get('/office-supplies', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const db = getDb();
  const { keyword, category, lowStock } = ctx.query;
  let sql = 'SELECT * FROM office_supplies WHERE 1=1';
  const args = [];
  if (keyword) { sql += ' AND (name LIKE ? OR category LIKE ?)'; args.push(`%${keyword}%`, `%${keyword}%`); }
  if (category) { sql += ' AND category = ?'; args.push(category); }
  if (lowStock === '1') { sql += ' AND stock <= min_stock'; }
  sql += ' ORDER BY category, name';
  const list = db.prepare(sql).all(...args);
  ctx.body = { success: true, data: list };
});

router.get('/supply-requests', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;
  const db = getDb();

  const {
    keyword, status, department, urgent, handler_only, deadline_group,
    supply_keyword, supply_id, has_exception, applicant_id
  } = ctx.query;

  let sql = `
    SELECT DISTINCT sr.* FROM supply_requests sr
    LEFT JOIN request_items ri ON sr.id = ri.request_id
    WHERE 1=1
  `;
  const args = [];

  if (keyword) {
    sql += ' AND (sr.request_no LIKE ? OR sr.title LIKE ? OR sr.applicant_name LIKE ?)';
    args.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (status) { sql += ' AND sr.status = ?'; args.push(status); }
  if (department) { sql += ' AND sr.department = ?'; args.push(department); }
  if (urgent === '1') { sql += ' AND sr.urgent = 1'; }
  if (applicant_id) { sql += ' AND sr.applicant_id = ?'; args.push(applicant_id); }
  if (has_exception === '1') { sql += ' AND sr.has_exception = 1'; }
  if (supply_id) { sql += ' AND ri.supply_id = ?'; args.push(supply_id); }
  if (supply_keyword) { sql += ' AND (ri.supply_name LIKE ? OR ri.category LIKE ?)'; args.push(`%${supply_keyword}%`, `%${supply_keyword}%`); }

  const perm = ROLE_PERMISSIONS[user.role] || {};
  if (handler_only === '1' || user.role === ROLES.APPLICANT) {
    if (user.role === ROLES.APPLICANT) {
      sql += ' AND sr.applicant_id = ?';
      args.push(user.id);
    } else if (perm.canReview || perm.canDeductStock) {
      sql += ' AND sr.current_handler = ?';
      args.push(user.id);
    }
  }

  sql += ' ORDER BY sr.urgent DESC, sr.apply_date DESC, sr.created_at DESC';

  const rows = db.prepare(sql).all(...args);

  const today = getToday();
  const result = enrichRequestList(db, rows, today);

  let filtered = result;
  if (deadline_group) {
    filtered = result.filter(r => r.deadline_group === deadline_group);
  }

  ctx.body = { success: true, data: filtered, total: filtered.length };
});

router.get('/supply-requests/:id', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const db = getDb();
  const req = getRequestFull(db, ctx.params.id);
  if (!req) {
    ctx.status = 404;
    ctx.body = { success: false, message: '用品申领单不存在' };
    return;
  }
  req.is_overdue = new Date(req.deadline) < new Date(getToday()) && req.status !== STATUS.SYNCED;
  ctx.body = { success: true, data: req };
});

router.post('/supply-requests', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;
  const perm = ROLE_PERMISSIONS[user.role] || {};
  if (!perm.canCreate) {
    ctx.status = 403;
    ctx.body = { success: false, message: '您的角色无权限创建申领单' };
    return;
  }
  const body = ctx.request.body || {};
  const { title, department, deadline, urgent = 0, purpose, materials, items = [] } = body;
  if (!title || !department || !deadline || items.length === 0) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请填写标题、部门、截止日期并选择至少一项办公用品' };
    return;
  }

  const db = getDb();
  const total = items.reduce((s, i) => s + (i.quantity || 0) * (i.unit_price || 0), 0);
  const id = uuid();
  const count = db.prepare('SELECT COUNT(*) AS c FROM supply_requests').get().c + 1;
  const request_no = `REQ-2026-${String(count).padStart(3, '0')}`;
  const apply_date = getToday();

  const adminMgr = db.prepare("SELECT * FROM users WHERE role = '行政经理' LIMIT 1").get();

  const insert = db.transaction(() => {
    db.prepare(`
      INSERT INTO supply_requests
      (id, request_no, title, applicant_id, applicant_name, department, status,
       current_handler, current_handler_role, apply_date, deadline, urgent,
       total_amount, purpose, materials, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      id, request_no, title, user.id, user.display_name, department, STATUS.PENDING,
      adminMgr ? adminMgr.id : null, ROLES.ADMIN_MANAGER,
      apply_date, deadline, urgent ? 1 : 0, total, purpose || '', materials || ''
    );

    const insertItem = db.prepare(`
      INSERT INTO request_items (id, request_id, supply_id, supply_name, category, quantity, unit_price, subtotal)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    items.forEach(i => {
      insertItem.run(
        uuid(), id, i.supply_id, i.supply_name, i.category, i.quantity,
        i.unit_price || 0, (i.quantity || 0) * (i.unit_price || 0)
      );
    });

    db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided,
        exception_detected, version_before, version_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(), id, '提交申领', null, STATUS.PENDING,
      user.id, user.display_name, user.role, purpose || '', materials || '',
      null, 0, 1
    );
  });

  insert();
  ctx.status = 201;
  ctx.body = { success: true, data: { id, request_no }, message: '申领单已提交' };
});

router.post('/supply-requests/:id/review', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;
  const perm = ROLE_PERMISSIONS[user.role] || {};

  const { id } = ctx.params;
  const body = ctx.request.body || {};
  const { action, remark = '', evidence = '', version } = body;

  const db = getDb();
  const req = db.prepare('SELECT * FROM supply_requests WHERE id = ?').get(id);
  if (!req) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申领单不存在' };
    return;
  }
  if (version !== undefined && Number(version) !== req.version) {
    ctx.status = 409;
    ctx.body = { success: false, message: `版本冲突：当前版本为 v${req.version}，请刷新后重试`, type: 'VERSION_CONFLICT' };
    return;
  }
  if (req.archived) {
    ctx.status = 400;
    ctx.body = { success: false, message: '该申领单已归档，无法操作' };
    return;
  }

  const result = { request_id: id, request_no: req.request_no };

  const today = getToday();
  const isOverdue = new Date(req.deadline) < new Date(today);
  const attachCount = db.prepare('SELECT COUNT(*) AS c FROM attachments WHERE request_id = ?').get(id).c;

  if (action === 'approve') {
    if (!perm.canReview) {
      ctx.status = 403;
      ctx.body = { success: false, message: '越权：您不是行政经理，无审核权限', type: 'PERMISSION_DENIED' };
      return;
    }
    if (req.status !== STATUS.PENDING) {
      ctx.status = 400;
      ctx.body = { success: false, message: `状态冲突：当前状态为"${req.status}"，只能对"待审核"执行审核通过`, type: 'STATUS_CONFLICT' };
      return;
    }
    if (req.current_handler && req.current_handler !== user.id) {
      ctx.status = 403;
      ctx.body = { success: false, message: `越权：该申领单当前处理人不是您`, type: 'PERMISSION_DENIED' };
      return;
    }
    if (attachCount === 0 && !req.materials) {
      db.prepare(`
        UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run('缺少申领材料：无附件且未填写材料清单', 'MATERIAL_MISSING', id);
      db.prepare(`
        INSERT INTO processing_records (id, request_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, remark, evidence_provided,
          exception_detected, version_before, version_after)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuid(), id, '异常拦截', STATUS.PENDING, STATUS.PENDING,
        user.id, user.display_name, user.role, '审核时发现缺少申领材料，流程已暂停',
        evidence, 'MATERIAL_MISSING:缺少申领材料', req.version, req.version
      );
      ctx.status = 422;
      ctx.body = {
        success: false, message: '异常拦截：缺少申领材料，流程已暂停在原队列',
        type: 'EXCEPTION_BLOCKED',
        exception: { type: 'MATERIAL_MISSING', reason: '缺少申领材料：无附件且未填写材料清单' }
      };
      return;
    }
    if (isOverdue) {
      db.prepare(`
        UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(`申领审批超时：原截止日期为 ${req.deadline}`, 'APPROVE_TIMEOUT', id);
      db.prepare(`
        INSERT INTO processing_records (id, request_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, remark, evidence_provided,
          exception_detected, version_before, version_after)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuid(), id, '异常拦截', STATUS.PENDING, STATUS.PENDING,
        user.id, user.display_name, user.role, '审批节点已超时，需要先处理逾期问题',
        evidence, 'APPROVE_TIMEOUT:申领审批超时', req.version, req.version
      );
      ctx.status = 422;
      ctx.body = {
        success: false, message: '异常拦截：申领审批已超时，流程暂停，请先处理逾期问题',
        type: 'EXCEPTION_BLOCKED',
        exception: { type: 'APPROVE_TIMEOUT', reason: `申领审批超时：原截止日期为 ${req.deadline}` }
      };
      return;
    }

    const newVersion = req.version + 1;
    const logisticsSup = db.prepare("SELECT * FROM users WHERE role = '后勤主管' LIMIT 1").get();
    db.prepare(`
      UPDATE supply_requests SET status = ?, current_handler = ?, current_handler_role = ?,
        approver_id = ?, approver_name = ?, approve_time = ?, approve_remark = ?,
        version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      STATUS.APPROVED, logisticsSup ? logisticsSup.id : null, ROLES.LOGISTICS_SUP,
      user.id, user.display_name, today, remark, newVersion, id
    );
    db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided,
        exception_detected, version_before, version_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(), id, '审核通过', STATUS.PENDING, STATUS.APPROVED,
      user.id, user.display_name, user.role, remark, evidence,
      null, req.version, newVersion
    );
    result.action = '审核通过';
    result.status = STATUS.APPROVED;
    result.version = newVersion;
    ctx.body = { success: true, data: result, message: '审核通过，已流转至库存扣减环节' };
    return;
  }

  if (action === 'reject') {
    if (!perm.canReview && !perm.canDeductStock) {
      ctx.status = 403;
      ctx.body = { success: false, message: '越权：您无权退回', type: 'PERMISSION_DENIED' };
      return;
    }
    if (perm.canReview && req.status !== STATUS.PENDING) {
      ctx.status = 400;
      ctx.body = { success: false, message: `状态冲突：当前状态为"${req.status}"，无法执行退回`, type: 'STATUS_CONFLICT' };
      return;
    }
    if (perm.canDeductStock && req.status !== STATUS.APPROVED) {
      ctx.status = 400;
      ctx.body = { success: false, message: `状态冲突：当前状态为"${req.status}"，无法执行退回`, type: 'STATUS_CONFLICT' };
      return;
    }
    if (!remark) {
      ctx.status = 400;
      ctx.body = { success: false, message: '退回必须填写原因', type: 'REJECT_REASON_REQUIRED' };
      return;
    }
    const newVersion = req.version + 1;
    db.prepare(`
      UPDATE supply_requests SET status = ?, has_exception = 1,
        exception_reason = ?, exception_type = ?, version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      STATUS.PENDING,
      `退回补正：${remark}`, 'REJECTED_CORRECTION', newVersion, id
    );
    db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided,
        exception_detected, version_before, version_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(), id, '退回补正', req.status, STATUS.PENDING,
      user.id, user.display_name, user.role, remark, evidence,
      `REJECTED_CORRECTION:${remark}`, req.version, newVersion
    );
    result.action = '退回补正';
    result.status = STATUS.PENDING;
    result.version = newVersion;
    result.exception = { type: 'REJECTED_CORRECTION', reason: `退回补正：${remark}` };
    ctx.body = { success: true, data: result, message: '已退回补正，原申请人可修改后重新提交' };
    return;
  }

  ctx.status = 400;
  ctx.body = { success: false, message: '无效的 action 参数' };
});

router.post('/supply-requests/:id/deduct-stock', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;
  const perm = ROLE_PERMISSIONS[user.role] || {};

  const { id } = ctx.params;
  const body = ctx.request.body || {};
  const { evidence = '', remark = '', version, items = [] } = body;

  const db = getDb();
  const req = db.prepare('SELECT * FROM supply_requests WHERE id = ?').get(id);
  if (!req) {
    ctx.status = 404;
    ctx.body = { success: false, message: '申领单不存在' };
    return;
  }
  if (version !== undefined && Number(version) !== req.version) {
    ctx.status = 409;
    ctx.body = { success: false, message: `版本冲突：当前版本为 v${req.version}，请刷新后重试`, type: 'VERSION_CONFLICT' };
    return;
  }
  if (req.archived) {
    ctx.status = 400;
    ctx.body = { success: false, message: '该申领单已归档，无法操作' };
    return;
  }
  if (!perm.canDeductStock) {
    ctx.status = 403;
    ctx.body = { success: false, message: '越权：您不是后勤主管，无库存扣减权限', type: 'PERMISSION_DENIED' };
    return;
  }
  if (req.status !== STATUS.APPROVED) {
    ctx.status = 400;
    ctx.body = { success: false, message: `状态冲突：当前状态为"${req.status}"，只能对"审核通过"执行库存扣减`, type: 'STATUS_CONFLICT' };
    return;
  }
  if (req.current_handler && req.current_handler !== user.id) {
    ctx.status = 403;
    ctx.body = { success: false, message: '越权：该申领单当前处理人不是您', type: 'PERMISSION_DENIED' };
    return;
  }
  if (!evidence) {
    db.prepare(`
      UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run('缺少库存扣减证据：未提供出库单/扣减凭证', 'STOCK_EVIDENCE_MISSING', id);
    db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided,
        exception_detected, version_before, version_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(), id, '异常拦截', STATUS.APPROVED, STATUS.APPROVED,
      user.id, user.display_name, user.role, '库存扣减缺少出库凭证',
      evidence, 'STOCK_EVIDENCE_MISSING:缺少库存扣减证据', req.version, req.version
    );
    ctx.status = 422;
    ctx.body = {
      success: false, message: '异常拦截：缺少库存扣减证据，请上传出库单或填写扣减凭证',
      type: 'EXCEPTION_BLOCKED',
      exception: { type: 'STOCK_EVIDENCE_MISSING', reason: '缺少库存扣减证据：未提供出库单/扣减凭证' }
    };
    return;
  }

  const reqItems = db.prepare('SELECT * FROM request_items WHERE request_id = ?').all(id);
  for (const it of reqItems) {
    const sup = db.prepare('SELECT * FROM office_supplies WHERE id = ?').get(it.supply_id);
    if (!sup) {
      db.prepare(`
        UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(`库存异常：用品「${it.supply_name}」已不存在`, 'STOCK_ITEM_INVALID', id);
      ctx.status = 422;
      ctx.body = {
        success: false, message: `异常：用品「${it.supply_name}」不存在`,
        type: 'EXCEPTION_BLOCKED',
        exception: { type: 'STOCK_ITEM_INVALID', reason: `库存异常：用品「${it.supply_name}」已不存在` }
      };
      return;
    }
    if (sup.stock < it.quantity) {
      db.prepare(`
        UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(`库存不足：用品「${it.supply_name}」库存 ${sup.stock}${sup.unit}，申领 ${it.quantity}${sup.unit}`, 'STOCK_INSUFFICIENT', id);
      db.prepare(`
        INSERT INTO processing_records (id, request_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, remark, evidence_provided,
          exception_detected, version_before, version_after)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuid(), id, '异常拦截', STATUS.APPROVED, STATUS.APPROVED,
        user.id, user.display_name, user.role,
        `用品「${it.supply_name}」库存不足 (${sup.stock}/${it.quantity})`,
        evidence, `STOCK_INSUFFICIENT:${it.supply_name}库存不足`, req.version, req.version
      );
      ctx.status = 422;
      ctx.body = {
        success: false, message: `异常拦截：用品「${it.supply_name}」库存不足（${sup.stock}${sup.unit} < ${it.quantity}${sup.unit}）`,
        type: 'EXCEPTION_BLOCKED',
        exception: { type: 'STOCK_INSUFFICIENT', reason: `库存不足：用品「${it.supply_name}」库存 ${sup.stock}${sup.unit}，申领 ${it.quantity}${sup.unit}` }
      };
      return;
    }
  }

  const today = getToday();
  const newVersion = req.version + 1;
  const tx = db.transaction(() => {
    const updItem = db.prepare('UPDATE request_items SET stock_deducted = 1 WHERE id = ?');
    const updSup = db.prepare('UPDATE office_supplies SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
    reqItems.forEach(it => {
      updItem.run(it.id);
      updSup.run(it.quantity, it.supply_id);
    });
    db.prepare(`
      UPDATE supply_requests SET status = ?, current_handler = NULL, current_handler_role = NULL,
        stock_operator_id = ?, stock_operator_name = ?, stock_sync_time = ?, stock_evidence = ?,
        version = ?, has_exception = 0, exception_reason = NULL, exception_type = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      STATUS.SYNCED, user.id, user.display_name, today, evidence, newVersion, id
    );
    db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided,
        exception_detected, version_before, version_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(), id, '库存扣减同步', STATUS.APPROVED, STATUS.SYNCED,
      user.id, user.display_name, user.role, remark, evidence,
      null, req.version, newVersion
    );
  });
  tx();
  ctx.body = {
    success: true,
    data: { request_id: id, request_no: req.request_no, action: '库存扣减同步', status: STATUS.SYNCED, version: newVersion },
    message: '库存扣减完成，申领单已同步'
  };
});

router.post('/supply-requests/batch', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;
  const perm = ROLE_PERMISSIONS[user.role] || {};

  const { action, ids = [], versions = {}, remark = '', evidence = '', deadline_reset = '' } = ctx.request.body || {};
  if (!ids || ids.length === 0) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请选择至少一条申领单' };
    return;
  }

  const db = getDb();
  const results = [];
  const today = getToday();

  if (action === 'approve' || action === 'reject' || action === 'deduct-stock' || action === 'fix-exception' || action === 'reset-deadline') {
    for (const id of ids) {
      const req = db.prepare('SELECT * FROM supply_requests WHERE id = ?').get(id);
      const row = { request_id: id, request_no: req ? req.request_no : id, success: false };

      if (!req) { row.message = '申领单不存在'; results.push(row); continue; }
      if (req.archived) { row.message = '该申领单已归档'; results.push(row); continue; }

      const submittedVersion = versions[id];
      if (submittedVersion !== undefined && Number(submittedVersion) !== req.version) {
        row.message = `版本冲突：当前版本 v${req.version}，提交版本 v${submittedVersion}`;
        row.type = 'VERSION_CONFLICT';
        row.submitted_version = Number(submittedVersion);
        row.current_version = req.version;
        results.push(row);
        continue;
      }

      if (action === 'approve') {
        if (!perm.canReview) { row.message = '越权：无审核权限'; results.push(row); continue; }
        if (req.status !== STATUS.PENDING) { row.message = `状态冲突：当前为"${req.status}"，无法审核`; results.push(row); continue; }
        if (req.current_handler && req.current_handler !== user.id) { row.message = '越权：当前处理人不是您'; results.push(row); continue; }
        const attachCount = db.prepare('SELECT COUNT(*) AS c FROM attachments WHERE request_id = ?').get(id).c;
        if (attachCount === 0 && !req.materials) {
          db.prepare('UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .run('缺少申领材料：无附件且未填写材料清单', 'MATERIAL_MISSING', id);
          row.message = '异常拦截：缺少申领材料'; row.exception = { type: 'MATERIAL_MISSING' };
          results.push(row); continue;
        }
        if (new Date(req.deadline) < new Date(today)) {
          db.prepare('UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .run(`申领审批超时：原截止日期为 ${req.deadline}`, 'APPROVE_TIMEOUT', id);
          row.message = `异常拦截：审批已超时（${req.deadline}）`;
          row.exception = { type: 'APPROVE_TIMEOUT' }; results.push(row); continue;
        }
        const newV = req.version + 1;
        const ls = db.prepare("SELECT * FROM users WHERE role = '后勤主管' LIMIT 1").get();
        db.prepare(`UPDATE supply_requests SET status = ?, current_handler = ?, current_handler_role = ?,
          approver_id = ?, approver_name = ?, approve_time = ?, approve_remark = ?, version = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`)
          .run(STATUS.APPROVED, ls ? ls.id : null, ROLES.LOGISTICS_SUP,
               user.id, user.display_name, today, remark, newV, id);
        db.prepare(`INSERT INTO processing_records VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
          .run(uuid(), id, '批量审核通过', STATUS.PENDING, STATUS.APPROVED,
               user.id, user.display_name, user.role, remark, evidence, null, req.version, newV);
        row.success = true; row.message = '审核通过'; row.status = STATUS.APPROVED; row.version = newV;
      }

      else if (action === 'reject') {
        if (!perm.canReview && !perm.canDeductStock) { row.message = '越权：无退回权限'; results.push(row); continue; }
        if (req.status !== STATUS.PENDING && req.status !== STATUS.APPROVED) {
          row.message = `状态冲突：当前为"${req.status}"，无法退回`; results.push(row); continue;
        }
        if (!remark) { row.message = '退回必须填写原因'; results.push(row); continue; }
        const newV = req.version + 1;
        db.prepare(`UPDATE supply_requests SET status = ?, has_exception = 1, exception_reason = ?, exception_type = ?, version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
          .run(STATUS.PENDING, `退回补正：${remark}`, 'REJECTED_CORRECTION', newV, id);
        db.prepare(`INSERT INTO processing_records VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
          .run(uuid(), id, '批量退回补正', req.status, STATUS.PENDING,
               user.id, user.display_name, user.role, remark, evidence, `REJECTED_CORRECTION:${remark}`, req.version, newV);
        row.success = true; row.message = '已退回补正'; row.status = STATUS.PENDING; row.version = newV;
      }

      else if (action === 'deduct-stock') {
        if (!perm.canDeductStock) { row.message = '越权：无库存扣减权限'; results.push(row); continue; }
        if (req.status !== STATUS.APPROVED) { row.message = `状态冲突：当前为"${req.status}"，无法扣减`; results.push(row); continue; }
        if (req.current_handler && req.current_handler !== user.id) { row.message = '越权：当前处理人不是您'; results.push(row); continue; }
        if (!evidence) {
          db.prepare('UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .run('缺少库存扣减证据：未提供出库单/扣减凭证', 'STOCK_EVIDENCE_MISSING', id);
          row.message = '异常拦截：缺少库存扣减证据'; row.exception = { type: 'STOCK_EVIDENCE_MISSING' }; results.push(row); continue;
        }
        const reqItems = db.prepare('SELECT * FROM request_items WHERE request_id = ?').all(id);
        let insufficient = null;
        for (const it of reqItems) {
          const sup = db.prepare('SELECT * FROM office_supplies WHERE id = ?').get(it.supply_id);
          if (!sup || sup.stock < it.quantity) { insufficient = it.supply_name; break; }
        }
        if (insufficient) {
          db.prepare('UPDATE supply_requests SET has_exception = 1, exception_reason = ?, exception_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .run(`库存不足：用品「${insufficient}」`, 'STOCK_INSUFFICIENT', id);
          row.message = `异常拦截：用品「${insufficient}」库存不足`; row.exception = { type: 'STOCK_INSUFFICIENT' };
          results.push(row); continue;
        }
        const newV = req.version + 1;
        const tx = db.transaction(() => {
          const upi = db.prepare('UPDATE request_items SET stock_deducted = 1 WHERE id = ?');
          const ups = db.prepare('UPDATE office_supplies SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
          reqItems.forEach(it => { upi.run(it.id); ups.run(it.quantity, it.supply_id); });
          db.prepare(`UPDATE supply_requests SET status = ?, current_handler = NULL, current_handler_role = NULL,
            stock_operator_id = ?, stock_operator_name = ?, stock_sync_time = ?, stock_evidence = ?,
            version = ?, has_exception = 0, exception_reason = NULL, exception_type = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
            .run(STATUS.SYNCED, user.id, user.display_name, today, evidence, newV, id);
          db.prepare(`INSERT INTO processing_records VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
            .run(uuid(), id, '批量库存扣减', STATUS.APPROVED, STATUS.SYNCED,
                 user.id, user.display_name, user.role, remark, evidence, null, req.version, newV);
        });
        tx();
        row.success = true; row.message = '库存扣减完成'; row.status = STATUS.SYNCED; row.version = newV;
      }

      else if (action === 'fix-exception') {
        if (!remark) { row.message = '必须填写补正说明'; results.push(row); continue; }
        if (!req.has_exception) { row.message = '该申领单当前无异常'; row.type = 'NO_EXCEPTION'; results.push(row); continue; }
        const ceCheck = validateClearException(db, req, user);
        if (!ceCheck.ok) {
          row.message = ceCheck.message;
          row.type = ceCheck.type;
          if (ceCheck.exception) row.exception = ceCheck.exception;
          results.push(row); continue;
        }
        const exType = req.exception_type || '';
        const newV = req.version + 1;
        db.prepare(`UPDATE supply_requests SET has_exception = 0, exception_reason = NULL, exception_type = NULL,
          version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
          .run(newV, id);
        db.prepare(`INSERT INTO processing_records VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
          .run(uuid(), id, '批量补正异常', req.status, req.status,
               user.id, user.display_name, user.role, `补正说明：${remark}`, evidence, `已清除：${exType}`, req.version, newV);
        row.success = true; row.message = '异常已清除'; row.version = newV;
      }

      else if (action === 'reset-deadline') {
        const rdCheck = validateResetDeadline(req, user);
        if (!rdCheck.ok) { row.message = rdCheck.message; row.type = rdCheck.type; results.push(row); continue; }
        if (!deadline_reset) { row.message = '必须指定新的截止日期'; results.push(row); continue; }
        const newV = req.version + 1;
        const cleared = req.has_exception && (req.exception_type === 'APPROVE_TIMEOUT' || req.exception_type === 'DEADLINE_EXCEEDED');
        let sql = 'UPDATE supply_requests SET deadline = ?, version = ?, updated_at = CURRENT_TIMESTAMP';
        const uArgs = [deadline_reset, newV];
        if (cleared) {
          sql += ', has_exception = 0, exception_reason = NULL, exception_type = NULL';
        }
        sql += ' WHERE id = ?';
        uArgs.push(id);
        db.prepare(sql).run(...uArgs);
        db.prepare(`INSERT INTO processing_records VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`)
          .run(uuid(), id, '批量调整截止日', req.status, req.status,
               user.id, user.display_name, user.role, `截止日期调整为 ${deadline_reset}，原：${req.deadline}`, remark,
               cleared ? '已清除：APPROVE_TIMEOUT' : null, req.version, newV);
        row.success = true; row.message = cleared ? `截止日期已调整为 ${deadline_reset}，逾期异常已清除` : `截止日期已调整为 ${deadline_reset}`; row.version = newV;
      }

      results.push(row);
    }
  }

  const successCount = results.filter(r => r.success).length;
  ctx.body = {
    success: true,
    data: {
      total: results.length,
      success: successCount,
      failed: results.length - successCount,
      details: results
    },
    message: `批量处理完成：成功 ${successCount}，失败 ${results.length - successCount}`
  };
});

router.get('/supply-requests/:id/processing-records', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const db = getDb();
  const list = db.prepare('SELECT * FROM processing_records WHERE request_id = ? ORDER BY created_at ASC').all(ctx.params.id);
  ctx.body = { success: true, data: list };
});

router.get('/stats/dashboard', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const db = getDb();
  const user = auth.user;

  let handlerSql = '';
  const args = [];
  const perm = ROLE_PERMISSIONS[user.role] || {};
  if (user.role === ROLES.APPLICANT) {
    handlerSql = ' WHERE applicant_id = ?';
    args.push(user.id);
  } else if (perm.canReview || perm.canDeductStock) {
    // 统计全量，过滤自己处理的单独做
  }

  const total = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${handlerSql}`).get(...args).c;
  const pending = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${handlerSql} ${handlerSql ? ' AND ' : ' WHERE '} status = ?`)
    .get(...args, STATUS.PENDING).c;
  const approved = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${handlerSql} ${handlerSql ? ' AND ' : ' WHERE '} status = ?`)
    .get(...args, STATUS.APPROVED).c;
  const synced = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${handlerSql} ${handlerSql ? ' AND ' : ' WHERE '} status = ?`)
    .get(...args, STATUS.SYNCED).c;
  const exceptions = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${handlerSql} ${handlerSql ? ' AND ' : ' WHERE '} has_exception = ?`)
    .get(...args, 1).c;
  const urgent = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${handlerSql} ${handlerSql ? ' AND ' : ' WHERE '} urgent = ?`)
    .get(...args, 1).c;

  const today = getToday();
  const tomorrow = (() => { const d = new Date(today); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })();
  const in3Days = (() => { const d = new Date(today); d.setDate(d.getDate() + 3); return d.toISOString().slice(0, 10); })();

  let whereCond = handlerSql ? handlerSql + ' AND status != ?' : ' WHERE status != ?';
  const dArgs = [...args, STATUS.SYNCED];

  const overdue = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${whereCond} AND deadline < ?`)
    .get(...dArgs, today).c;
  const nearDeadline = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${whereCond} AND deadline >= ? AND deadline <= ?`)
    .get(...dArgs, today, in3Days).c;
  const normal = db.prepare(`SELECT COUNT(*) AS c FROM supply_requests${whereCond} AND deadline > ?`)
    .get(...dArgs, in3Days).c;

  let myPending = 0;
  if (perm.canReview || perm.canDeductStock) {
    myPending = db.prepare('SELECT COUNT(*) AS c FROM supply_requests WHERE current_handler = ?').get(user.id).c;
  }

  ctx.body = {
    success: true,
    data: {
      status: { total, pending, approved, synced, exceptions, urgent },
      deadline: { overdue, near_deadline: nearDeadline, normal },
      my_pending: myPending
    }
  };
});

router.get('/stats/supply-usage', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const db = getDb();
  const list = db.prepare(`
    SELECT os.id, os.name, os.category, os.unit, os.stock, os.min_stock,
      SUM(CASE WHEN ri.stock_deducted = 1 THEN ri.quantity ELSE 0 END) AS used_qty,
      COUNT(DISTINCT ri.request_id) AS request_count
    FROM office_supplies os
    LEFT JOIN request_items ri ON os.id = ri.supply_id
    GROUP BY os.id, os.name
    ORDER BY used_qty DESC, os.category
  `).all();
  ctx.body = { success: true, data: list };
});

router.post('/supply-requests/:id/fix-material', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;
  const perm = ROLE_PERMISSIONS[user.role] || {};

  const { id } = ctx.params;
  const body = ctx.request.body || {};
  const { materials = '', attachments = [], version, remark = '' } = body;

  const db = getDb();
  const req = db.prepare('SELECT * FROM supply_requests WHERE id = ?').get(id);
  if (!req) { ctx.status = 404; ctx.body = { success: false, message: '申领单不存在' }; return; }
  if (version !== undefined && Number(version) !== req.version) {
    ctx.status = 409; ctx.body = { success: false, message: `版本冲突：当前版本 v${req.version}`, type: 'VERSION_CONFLICT' }; return;
  }
  if (req.archived) { ctx.status = 400; ctx.body = { success: false, message: '已归档，无法操作' }; return; }

  if (user.role !== ROLES.ADMIN_CLERK && user.role !== ROLES.APPLICANT && !perm.canReview) {
    ctx.status = 403;
    ctx.body = { success: false, message: '越权：您无权补正材料', type: 'PERMISSION_DENIED' };
    return;
  }
  const vCheck = validateFixMaterial(req, user);
  if (!vCheck.ok) {
    ctx.status = 403;
    ctx.body = { success: false, message: vCheck.message, type: vCheck.type };
    return;
  }
  if (!materials && (!attachments || attachments.length === 0)) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请提供材料清单或附件', type: 'MATERIAL_REQUIRED' };
    return;
  }

  const today = getToday();
  const newVersion = req.version + 1;
  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE supply_requests SET materials = ?, version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(materials || req.materials || '', newVersion, id);

    if (attachments && attachments.length > 0) {
      const ins = db.prepare(`
        INSERT INTO attachments (id, request_id, file_name, file_type, file_size, uploaded_by, evidence_type)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      attachments.forEach((a) => {
        ins.run(uuid(), id, a.file_name || '附件', a.file_type || '', a.file_size || 0, user.id, 'material');
      });
    }

    db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided,
        exception_detected, version_before, version_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(), id, '材料补正', req.status, req.status,
      user.id, user.display_name, user.role,
      remark || '补充申领材料',
      `材料：${materials || req.materials || ''}；附件 ${attachments?.length || 0} 个`,
      null, req.version, newVersion
    );
  });
  tx();

  const result = getRequestFull(db, id);
  ctx.body = { success: true, data: result, message: '材料补正成功' };
});

router.post('/supply-requests/:id/reset-deadline', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;
  const perm = ROLE_PERMISSIONS[user.role] || {};

  const { id } = ctx.params;
  const body = ctx.request.body || {};
  const { deadline, version, remark = '' } = body;

  const db = getDb();
  const req = db.prepare('SELECT * FROM supply_requests WHERE id = ?').get(id);
  if (!req) { ctx.status = 404; ctx.body = { success: false, message: '申领单不存在' }; return; }
  if (version !== undefined && Number(version) !== req.version) {
    ctx.status = 409; ctx.body = { success: false, message: `版本冲突：当前版本 v${req.version}`, type: 'VERSION_CONFLICT' }; return;
  }
  if (req.archived) { ctx.status = 400; ctx.body = { success: false, message: '已归档，无法操作' }; return; }

  if (!perm.canReview) {
    ctx.status = 403;
    ctx.body = { success: false, message: '越权：只有行政经理可调整截止日期', type: 'PERMISSION_DENIED' };
    return;
  }
  const rdCheck = validateResetDeadline(req, user);
  if (!rdCheck.ok) {
    ctx.status = 403;
    ctx.body = { success: false, message: rdCheck.message, type: rdCheck.type };
    return;
  }
  if (!deadline) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请指定新的截止日期', type: 'DEADLINE_REQUIRED' };
    return;
  }

  const today = getToday();
  const newVersion = req.version + 1;
  const cleared = req.has_exception && (req.exception_type === 'APPROVE_TIMEOUT' || req.exception_type === 'DEADLINE_EXCEEDED');

  const tx = db.transaction(() => {
    let sql = 'UPDATE supply_requests SET deadline = ?, version = ?, updated_at = CURRENT_TIMESTAMP';
    const args = [deadline, newVersion];
    if (cleared) {
      sql += ', has_exception = 0, exception_reason = NULL, exception_type = NULL';
    }
    sql += ' WHERE id = ?';
    args.push(id);
    db.prepare(sql).run(...args);

    db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided,
        exception_detected, version_before, version_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(), id, '调整截止日', req.status, req.status,
      user.id, user.display_name, user.role,
      remark || '调整截止日期',
      `原：${req.deadline} → 新：${deadline}`,
      cleared ? '已清除：APPROVE_TIMEOUT' : null,
      req.version, newVersion
    );
  });
  tx();

  const result = getRequestFull(db, id);
  ctx.body = { success: true, data: result, message: cleared ? '截止日期已调整，逾期异常已清除' : '截止日期已调整' };
});

router.post('/supply-requests/:id/add-note', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;

  const { id } = ctx.params;
  const body = ctx.request.body || {};
  const { content } = body;

  const db = getDb();
  const req = db.prepare('SELECT * FROM supply_requests WHERE id = ?').get(id);
  if (!req) { ctx.status = 404; ctx.body = { success: false, message: '申领单不存在' }; return; }
  if (!content || !content.trim()) {
    ctx.status = 400;
    ctx.body = { success: false, message: '备注内容不能为空', type: 'NOTE_CONTENT_REQUIRED' };
    return;
  }

  const noteId = uuid();
  db.prepare(`
    INSERT INTO audit_notes (id, request_id, author_id, author_name, author_role, content)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(noteId, id, user.id, user.display_name, user.role, content.trim());

  const note = db.prepare('SELECT * FROM audit_notes WHERE id = ?').get(noteId);
  ctx.body = { success: true, data: note, message: '备注已添加' };
});

router.post('/supply-requests/:id/clear-exception', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const user = auth.user;
  const perm = ROLE_PERMISSIONS[user.role] || {};

  const { id } = ctx.params;
  const body = ctx.request.body || {};
  const { version, remark = '' } = body;

  const db = getDb();
  const req = db.prepare('SELECT * FROM supply_requests WHERE id = ?').get(id);
  if (!req) { ctx.status = 404; ctx.body = { success: false, message: '申领单不存在' }; return; }
  if (version !== undefined && Number(version) !== req.version) {
    ctx.status = 409; ctx.body = { success: false, message: `版本冲突：当前版本 v${req.version}`, type: 'VERSION_CONFLICT' }; return;
  }
  if (req.archived) { ctx.status = 400; ctx.body = { success: false, message: '已归档，无法操作' }; return; }
  if (!req.has_exception) {
    ctx.status = 400;
    ctx.body = { success: false, message: '该申领单当前无异常', type: 'NO_EXCEPTION' };
    return;
  }

  const ceCheck = validateClearException(db, req, user);
  if (!ceCheck.ok) {
    ctx.status = ceCheck.type === 'PERMISSION_DENIED' ? 403 : 422;
    ctx.body = { success: false, message: ceCheck.message, type: ceCheck.type, exception: ceCheck.exception };
    return;
  }

  const exType = req.exception_type || '';
  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE supply_requests SET has_exception = 0, exception_reason = NULL, exception_type = NULL,
        version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(newVersion, id);

    db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided,
        exception_detected, version_before, version_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuid(), id, '清除异常', req.status, req.status,
      user.id, user.display_name, user.role,
      remark || '补正后清除异常',
      '',
      `已清除：${exType}`,
      req.version, newVersion
    );
  });
  tx();

  const result = getRequestFull(db, id);
  ctx.body = { success: true, data: result, message: '异常已清除，可继续办理' };
});

module.exports = router;
