const Router = require('koa-router');
const multer = require('koa-multer');
const path = require('path');
const fs = require('fs');
const db = require('../config/database');
const { authMiddleware, roleMiddleware, stagePermissionMiddleware, getRoleName, getStageName, getStatusName } = require('../middleware/auth');
const { writeAuditLog, writeProcessRecord } = require('../utils/audit');
const { generateOrderNo } = require('../utils/generator');

const router = new Router({ prefix: '/api/orders' });

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => { cb(null, UPLOAD_DIR); },
  filename: (req, file, cb) => {
    const ts = Date.now();
    const random = Math.floor(1000 + Math.random() * 9000);
    const ext = path.extname(file.originalname || '');
    cb(null, `${ts}_${random}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

router.use(authMiddleware);

router.get('/', async (ctx) => {
  const {
    status,
    stage,
    handler_role,
    keyword,
    park_name,
    page = 1,
    page_size = 20
  } = ctx.query;

  let whereClauses = [];
  let params = [];

  if (status && status !== 'all') {
    whereClauses.push('o.status = ?');
    params.push(status);
  }
  if (stage && stage !== 'all') {
    whereClauses.push('o.current_stage = ?');
    params.push(stage);
  }
  if (handler_role && handler_role !== 'all') {
    whereClauses.push('o.current_handler_role = ?');
    params.push(handler_role);
  }
  if (park_name) {
    whereClauses.push('o.park_name LIKE ?');
    params.push(`%${park_name}%`);
  }
  if (keyword) {
    whereClauses.push('(o.order_no LIKE ? OR o.enterprise_name LIKE ? OR o.applicant_name LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
  const offset = (Number(page) - 1) * Number(page_size);

  const totalStmt = db.prepare(`
    SELECT COUNT(*) as count FROM decoration_orders o ${whereSql}
  `);
  const { count: total } = totalStmt.get(...params);

  const listStmt = db.prepare(`
    SELECT o.*, u.name as created_by_name
    FROM decoration_orders o
    LEFT JOIN users u ON o.created_by = u.id
    ${whereSql}
    ORDER BY o.created_at DESC
    LIMIT ? OFFSET ?
  `);
  const list = listStmt.all(...params, Number(page_size), offset);

  const formattedList = list.map(o => ({
    ...o,
    status_name: getStatusName(o.status),
    current_stage_name: getStageName(o.current_stage),
    current_handler_name: getRoleName(o.current_handler_role)
  }));

  const statStmt = db.prepare(`
    SELECT status, COUNT(*) as count FROM decoration_orders GROUP BY status
  `);
  const statusStats = statStmt.all();

  ctx.body = {
    code: 200,
    data: {
      list: formattedList,
      total,
      page: Number(page),
      page_size: Number(page_size),
      status_stats: {
        pending_accept: statusStats.find(s => s.status === 'pending_accept')?.count || 0,
        accepted: statusStats.find(s => s.status === 'accepted')?.count || 0,
        passed: statusStats.find(s => s.status === 'passed')?.count || 0,
        total
      }
    }
  };
});

router.get('/:id', async (ctx) => {
  const { id } = ctx.params;
  const order = db.prepare(`
    SELECT o.*, u.name as created_by_name
    FROM decoration_orders o
    LEFT JOIN users u ON o.created_by = u.id
    WHERE o.id = ?
  `).get(id);

  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }

  const attachments = db.prepare(`
    SELECT a.*, u.name as uploaded_by_name
    FROM attachments a
    LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.order_id = ?
    ORDER BY a.created_at DESC
  `).all(id);

  const processRecords = db.prepare(`
    SELECT * FROM process_records WHERE order_id = ? ORDER BY created_at ASC
  `).all(id);

  const exceptions = db.prepare(`
    SELECT e.*, u.name as raised_by_name, ur.name as resolved_by_name
    FROM exception_reasons e
    LEFT JOIN users u ON e.raised_by = u.id
    LEFT JOIN users ur ON e.resolved_by = ur.id
    WHERE e.order_id = ?
    ORDER BY e.created_at DESC
  `).all(id);

  ctx.body = {
    code: 200,
    data: {
      ...order,
      status_name: getStatusName(order.status),
      current_stage_name: getStageName(order.current_stage),
      current_handler_name: getRoleName(order.current_handler_role),
      attachments: attachments.map(a => ({
        ...a,
        stage_name: getStageName(a.stage),
        url: `/api/orders/attachments/${a.id}/download`
      })),
      process_records: processRecords.map(p => ({
        ...p,
        stage_name: getStageName(p.stage)
      })),
      exceptions: exceptions.map(e => ({
        ...e,
        stage_name: getStageName(e.stage),
        resolved: !!e.resolved
      }))
    }
  };
});

router.get('/:id/attachments', stagePermissionMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const { stage } = ctx.query;

  const exists = db.prepare('SELECT id FROM decoration_orders WHERE id = ?').get(id);
  if (!exists) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }

  let sql = `
    SELECT a.*, u.name as uploaded_by_name
    FROM attachments a LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.order_id = ?
  `;
  const params = [id];
  if (stage && stage !== 'all') {
    sql += ' AND a.stage = ?';
    params.push(stage);
  }
  sql += ' ORDER BY a.created_at DESC';

  const attachments = db.prepare(sql).all(...params);

  ctx.body = {
    code: 200,
    data: attachments.map(a => ({
      ...a,
      stage_name: getStageName(a.stage),
      url: `/api/orders/attachments/${a.id}/download`
    }))
  };
});

router.get('/attachments/:id/download', authMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const { currentUser } = ctx.state;
  const att = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id);
  if (!att) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '附件不存在' };
    return;
  }

  const allowedStages = {
    customer_service: ['registration', 'verification'],
    engineering_supervisor: ['verification', 'registration', 'review'],
    park_manager: ['review', 'verification', 'registration'],
  };
  if (!allowedStages[currentUser.role].includes(att.stage)) {
    ctx.status = 403;
    ctx.body = {
      code: 403,
      message: `${getRoleName(currentUser.role)}无权限查看【${getStageName(att.stage)}】环节的附件`
    };
    return;
  }

  const filePath = att.file_path;
  if (!fs.existsSync(filePath)) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '附件文件已丢失' };
    return;
  }
  ctx.set('Content-Disposition', `attachment; filename="${encodeURIComponent(att.file_name)}"`);
  ctx.set('Content-Type', att.file_type || 'application/octet-stream');
  ctx.body = fs.createReadStream(filePath);
});

router.post('/:id/attachments', stagePermissionMiddleware, upload.single('file'), async (ctx) => {
  const { id } = ctx.params;
  const { currentUser } = ctx.state;
  const { stage, evidence_type, description } = ctx.req.body || {};
  const file = ctx.req.file;

  const order = db.prepare('SELECT * FROM decoration_orders WHERE id = ?').get(id);
  if (!order) {
    if (file) fs.unlinkSync(file.path);
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }

  if (!file) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '未接收到上传文件' };
    return;
  }

  const targetStage = stage || order.current_stage;
  const allowedStages = {
    customer_service: ['registration', 'verification'],
    engineering_supervisor: ['verification', 'registration'],
    park_manager: ['review', 'verification'],
  };
  if (!allowedStages[currentUser.role].includes(targetStage)) {
    fs.unlinkSync(file.path);
    ctx.status = 403;
    ctx.body = {
      code: 403,
      message: `${getRoleName(currentUser.role)}不允许上传该环节(${getStageName(targetStage)})的附件`
    };
    return;
  }

  const insertStmt = db.prepare(`
    INSERT INTO attachments (
      order_id, stage, file_name, file_path, file_type, file_size,
      uploaded_by, evidence_type, description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = insertStmt.run(
    order.id,
    targetStage,
    file.originalname || 'unnamed',
    file.path,
    file.mimetype || null,
    file.size || null,
    currentUser.id,
    evidence_type || null,
    description || null
  );

  writeProcessRecord({
    orderId: order.id,
    stage: targetStage,
    action: `上传附件/证据：${file.originalname}`,
    actionType: 'update',
    user: currentUser,
    content: `${getRoleName(currentUser.role)}${currentUser.name}上传了附件到【${getStageName(targetStage)}】环节${evidence_type ? `，证据类型：${evidence_type}` : ''}${description ? `，说明：${description}` : ''}`,
    evidenceDescription: description || evidence_type || file.originalname
  });

  writeAuditLog({
    orderId: order.id,
    user: currentUser,
    action: '上传附件/证据材料',
    actionDetail: `文件：${file.originalname}，环节：${getStageName(targetStage)}${evidence_type ? `，类型：${evidence_type}` : ''}`,
    fieldName: 'attachment',
    oldValue: null,
    newValue: file.originalname,
    oldStatus: order.status,
    oldStage: order.current_stage
  });

  const attachment = db.prepare(`
    SELECT a.*, u.name as uploaded_by_name
    FROM attachments a LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.id = ?
  `).get(result.lastInsertRowid);

  ctx.body = {
    code: 200,
    message: '附件上传成功',
    data: {
      ...attachment,
      stage_name: getStageName(attachment.stage),
      url: `/api/orders/attachments/${attachment.id}/download`
    }
  };
});

router.delete('/:id/attachments/:att_id', stagePermissionMiddleware, async (ctx) => {
  const { id, att_id } = ctx.params;
  const { currentUser } = ctx.state;

  const att = db.prepare('SELECT * FROM attachments WHERE id = ? AND order_id = ?').get(att_id, id);
  if (!att) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '附件不存在' };
    return;
  }

  if (att.uploaded_by !== currentUser.id) {
    ctx.status = 403;
    ctx.body = { code: 403, message: '仅上传者可删除该附件' };
    return;
  }

  db.prepare('DELETE FROM attachments WHERE id = ?').run(att_id);
  try { if (fs.existsSync(att.file_path)) fs.unlinkSync(att.file_path); } catch (_) {}

  writeAuditLog({
    orderId: id,
    user: currentUser,
    action: '删除附件',
    actionDetail: `删除附件：${att.file_name}（${getStageName(att.stage)}）`,
    oldStatus: null,
    newValue: null,
    fieldName: 'attachment',
    oldValue: att.file_name
  });

  ctx.body = { code: 200, message: '附件已删除' };
});

router.post('/', roleMiddleware('customer_service'), async (ctx) => {
  const body = ctx.request.body || {};
  const { currentUser } = ctx.state;

  const orderNo = body.order_no || generateOrderNo();

  const checkStmt = db.prepare('SELECT id FROM decoration_orders WHERE order_no = ?');
  if (checkStmt.get(orderNo)) {
    ctx.status = 409;
    ctx.body = { code: 409, message: `施工单号 ${orderNo} 已存在` };
    return;
  }

  const requiredFields = ['enterprise_name', 'park_name', 'construction_type'];
  for (const field of requiredFields) {
    if (!body[field]) {
      ctx.status = 400;
      ctx.body = { code: 400, message: `字段 ${field} 不能为空` };
      return;
    }
  }

  const insertStmt = db.prepare(`
    INSERT INTO decoration_orders (
      order_no, enterprise_name, park_name, building_no, floor_no, room_no,
      decoration_area, construction_type, applicant_name, applicant_phone,
      planned_start_date, planned_end_date, status, current_stage,
      current_handler_role, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_accept', 'registration', 'customer_service', ?)
  `);

  const result = insertStmt.run(
    orderNo, body.enterprise_name, body.park_name,
    body.building_no || null, body.floor_no || null, body.room_no || null,
    body.decoration_area || null, body.construction_type,
    body.applicant_name || null, body.applicant_phone || null,
    body.planned_start_date || null, body.planned_end_date || null,
    currentUser.id
  );

  const orderId = result.lastInsertRowid;

  writeProcessRecord({
    orderId, stage: 'registration', action: '创建装修施工单', actionType: 'create',
    user: currentUser, content: `企业客服${currentUser.name}创建了装修施工单，单号：${orderNo}`
  });
  writeAuditLog({
    orderId, user: currentUser, action: '创建装修施工单',
    actionDetail: `创建施工单 ${orderNo}`, newStatus: 'pending_accept', newStage: 'registration'
  });

  ctx.body = {
    code: 200,
    message: '装修施工单创建成功',
    data: { id: orderId, order_no: orderNo }
  };
});

router.put('/:id', authMiddleware, stagePermissionMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const body = ctx.request.body || {};
  const { currentUser } = ctx.state;

  const oldOrder = db.prepare('SELECT * FROM decoration_orders WHERE id = ?').get(id);
  if (!oldOrder) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }

  const updateFields = [];
  const updateParams = [];
  const fieldMap = {
    enterprise_name: '企业名称', park_name: '园区名称', building_no: '楼栋号',
    floor_no: '楼层号', room_no: '房间号', decoration_area: '装修面积',
    construction_type: '施工类型', applicant_name: '申请人姓名',
    applicant_phone: '申请人电话', planned_start_date: '计划开工日期',
    planned_end_date: '计划竣工日期'
  };

  for (const [field, label] of Object.entries(fieldMap)) {
    if (body[field] !== undefined && body[field] !== oldOrder[field]) {
      updateFields.push(`${field} = ?`);
      updateParams.push(body[field]);
      writeAuditLog({
        orderId: id, user: currentUser, action: '修改装修施工单',
        actionDetail: `修改${label}`, fieldName: field,
        oldValue: oldOrder[field], newValue: body[field],
        oldStatus: oldOrder.status, oldStage: oldOrder.current_stage
      });
    }
  }

  if (updateFields.length === 0) {
    ctx.body = { code: 200, message: '未检测到变更', data: { id } };
    return;
  }

  updateFields.push('updated_at = CURRENT_TIMESTAMP');
  updateParams.push(id);
  db.prepare(`UPDATE decoration_orders SET ${updateFields.join(', ')} WHERE id = ?`).run(...updateParams);

  writeProcessRecord({
    orderId: id, stage: oldOrder.current_stage, action: '更新施工单信息',
    actionType: 'update', user: currentUser,
    content: `${getRoleName(currentUser.role)}${currentUser.name}更新了施工单基础信息`
  });

  ctx.body = { code: 200, message: '装修施工单更新成功', data: { id } };
});

router.post('/:id/accept', roleMiddleware('engineering_supervisor'), stagePermissionMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const { currentUser } = ctx.state;

  const order = db.prepare('SELECT * FROM decoration_orders WHERE id = ?').get(id);
  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }
  if (!['pending_accept', 'supplement_needed'].includes(order.status)) {
    ctx.status = 400;
    ctx.body = { code: 400, message: `当前状态${getStatusName(order.status)}不支持接单操作` };
    return;
  }

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'accepted', current_stage = 'verification',
      current_handler_role = 'engineering_supervisor', updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  writeProcessRecord({
    orderId: id, stage: 'verification', action: '工程主管接单', actionType: 'accept',
    user: currentUser,
    content: `工程主管${currentUser.name}已接单，进入过程核验环节，可查看登记环节提交的材料`
  });
  writeAuditLog({
    orderId: id, user: currentUser, action: '接单',
    actionDetail: '工程主管接单，进入过程核验',
    oldStatus: order.status, newStatus: 'accepted',
    oldStage: order.current_stage, newStage: 'verification'
  });

  ctx.body = { code: 200, message: '接单成功，已进入过程核验环节' };
});

router.post('/:id/complete-supplement', roleMiddleware('customer_service'), stagePermissionMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const { currentUser } = ctx.state;
  const body = ctx.request.body || {};

  const order = db.prepare('SELECT * FROM decoration_orders WHERE id = ?').get(id);
  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }
  if (order.status !== 'supplement_needed') {
    ctx.status = 400;
    ctx.body = { code: 400, message: `当前状态${getStatusName(order.status)}无需补正` };
    return;
  }

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'accepted', current_stage = 'verification',
      current_handler_role = 'engineering_supervisor', updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  const pendingExceptions = db.prepare(`
    SELECT id FROM exception_reasons WHERE order_id = ? AND resolved = 0
  `).all(id);
  const resolveStmt = db.prepare(`
    UPDATE exception_reasons SET
      resolved = 1, resolved_by = ?, resolved_at = CURRENT_TIMESTAMP,
      resolution_note = ?
    WHERE id = ?
  `);
  const resolveNote = body.resolution_note || `企业客服${currentUser.name}已完成补正`;
  for (const ex of pendingExceptions) {
    resolveStmt.run(currentUser.id, resolveNote, ex.id);
  }

  writeProcessRecord({
    orderId: id, stage: order.current_stage, action: '补正完成', actionType: 'update',
    user: currentUser,
    content: `企业客服${currentUser.name}完成补正工作${body.supplement_note ? `：${body.supplement_note}` : ''}，请工程主管再次核验`,
    evidenceDescription: body.resolution_note || body.supplement_note
  });

  writeAuditLog({
    orderId: id, user: currentUser, action: '补正完成，提交重新核验',
    actionDetail: body.resolution_note || body.supplement_note || '企业客服完成手续审核补正',
    oldStatus: 'supplement_needed', newStatus: 'accepted',
    oldStage: order.current_stage, newStage: 'verification'
  });

  ctx.body = { code: 200, message: '补正完成，已通知工程主管重新接单核验' };
});

router.post('/:id/submit-review', roleMiddleware('engineering_supervisor'), stagePermissionMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const { currentUser } = ctx.state;
  const body = ctx.request.body || {};

  const order = db.prepare('SELECT * FROM decoration_orders WHERE id = ?').get(id);
  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }
  const validStatuses = ['accepted', 'under_review', 'inspecting', 'supplement_needed'];
  if (!validStatuses.includes(order.status)) {
    ctx.status = 400;
    ctx.body = { code: 400, message: `当前状态${getStatusName(order.status)}不支持提交复核操作` };
    return;
  }

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'passed', current_stage = 'review',
      current_handler_role = 'park_manager', updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  writeProcessRecord({
    orderId: id, stage: 'verification', action: '过程核验完成，提交复核',
    actionType: 'submit', user: currentUser,
    content: body.review_content || `工程主管${currentUser.name}已完成过程核验，提交园区经理复核`,
    evidenceDescription: body.evidence_description
  });

  writeAuditLog({
    orderId: id, user: currentUser, action: '提交复核',
    actionDetail: '过程核验完成，提交园区经理复核归档',
    oldStatus: order.status, newStatus: 'passed',
    oldStage: 'verification', newStage: 'review'
  });

  ctx.body = { code: 200, message: '核验完成，已提交园区经理复核' };
});

router.post('/:id/supplement', roleMiddleware('customer_service', 'engineering_supervisor'), stagePermissionMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const { currentUser } = ctx.state;
  const body = ctx.request.body || {};
  const { reason_text, category, supplement_stage } = body;

  const order = db.prepare('SELECT * FROM decoration_orders WHERE id = ?').get(id);
  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }

  const insertException = db.prepare(`
    INSERT INTO exception_reasons (order_id, stage, reason_code, reason_text, category, raised_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertException.run(
    id, supplement_stage || order.current_stage,
    body.reason_code || null, reason_text, category || 'other', currentUser.id
  );

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'supplement_needed', current_handler_role = 'customer_service',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  writeProcessRecord({
    orderId: id, stage: order.current_stage, action: '手续审核补正/标注异常',
    actionType: 'supplement', user: currentUser,
    content: `需要补正：${reason_text}`, exceptionReason: reason_text
  });

  writeAuditLog({
    orderId: id, user: currentUser, action: '标注异常需补正',
    actionDetail: reason_text, oldStatus: order.status, newStatus: 'supplement_needed'
  });

  ctx.body = { code: 200, message: '已标注异常，通知企业客服补正' };
});

router.post('/:id/final-pass', roleMiddleware('park_manager'), stagePermissionMiddleware, async (ctx) => {
  const { id } = ctx.params;
  const { currentUser } = ctx.state;
  const body = ctx.request.body || {};

  const order = db.prepare('SELECT * FROM decoration_orders WHERE id = ?').get(id);
  if (!order) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '装修施工单不存在' };
    return;
  }
  if (order.status !== 'passed') {
    ctx.status = 400;
    ctx.body = { code: 400, message: `当前状态${getStatusName(order.status)}不支持最终通过操作` };
    return;
  }

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'archived', current_stage = 'review', updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  writeProcessRecord({
    orderId: id, stage: 'review', action: '现场巡检复核通过，归档完成',
    actionType: 'archive', user: currentUser,
    content: body.archive_note || `园区经理${currentUser.name}复核通过，装修施工单已归档`
  });

  writeAuditLog({
    orderId: id, user: currentUser, action: '复核通过归档',
    actionDetail: '装修施工单复核通过并归档',
    oldStatus: 'passed', newStatus: 'archived'
  });

  ctx.body = { code: 200, message: '复核通过，施工单已归档' };
});

module.exports = router;
