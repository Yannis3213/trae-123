const Router = require('koa-router');
const db = require('../config/database');
const { authMiddleware, roleMiddleware, stagePermissionMiddleware, getRoleName, getStageName, getStatusName } = require('../middleware/auth');
const { writeAuditLog, writeProcessRecord } = require('../utils/audit');
const { generateOrderNo } = require('../utils/generator');

const router = new Router({ prefix: '/api/orders' });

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
    SELECT
      status,
      COUNT(*) as count
    FROM decoration_orders
    GROUP BY status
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
    SELECT * FROM process_records
    WHERE order_id = ?
    ORDER BY created_at ASC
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
        stage_name: getStageName(a.stage)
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
    orderNo,
    body.enterprise_name,
    body.park_name,
    body.building_no || null,
    body.floor_no || null,
    body.room_no || null,
    body.decoration_area || null,
    body.construction_type,
    body.applicant_name || null,
    body.applicant_phone || null,
    body.planned_start_date || null,
    body.planned_end_date || null,
    currentUser.id
  );

  const orderId = result.lastInsertRowid;

  writeProcessRecord({
    orderId,
    stage: 'registration',
    action: '创建装修施工单',
    actionType: 'create',
    user: currentUser,
    content: `企业客服${currentUser.name}创建了装修施工单，单号：${orderNo}`
  });

  writeAuditLog({
    orderId,
    user: currentUser,
    action: '创建装修施工单',
    actionDetail: `创建施工单 ${orderNo}`,
    newStatus: 'pending_accept',
    newStage: 'registration'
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
    enterprise_name: '企业名称',
    park_name: '园区名称',
    building_no: '楼栋号',
    floor_no: '楼层号',
    room_no: '房间号',
    decoration_area: '装修面积',
    construction_type: '施工类型',
    applicant_name: '申请人姓名',
    applicant_phone: '申请人电话',
    planned_start_date: '计划开工日期',
    planned_end_date: '计划竣工日期'
  };

  for (const [field, label] of Object.entries(fieldMap)) {
    if (body[field] !== undefined && body[field] !== oldOrder[field]) {
      updateFields.push(`${field} = ?`);
      updateParams.push(body[field]);
      writeAuditLog({
        orderId: id,
        user: currentUser,
        action: '修改装修施工单',
        actionDetail: `修改${label}`,
        fieldName: field,
        oldValue: oldOrder[field],
        newValue: body[field],
        oldStatus: oldOrder.status,
        oldStage: oldOrder.current_stage
      });
    }
  }

  if (updateFields.length === 0) {
    ctx.body = { code: 200, message: '未检测到变更', data: { id } };
    return;
  }

  updateFields.push('updated_at = CURRENT_TIMESTAMP');
  updateParams.push(id);

  const updateStmt = db.prepare(`
    UPDATE decoration_orders SET ${updateFields.join(', ')} WHERE id = ?
  `);
  updateStmt.run(...updateParams);

  writeProcessRecord({
    orderId: id,
    stage: oldOrder.current_stage,
    action: '更新施工单信息',
    actionType: 'update',
    user: currentUser,
    content: `${getRoleName(currentUser.role)}${currentUser.name}更新了施工单基础信息`
  });

  ctx.body = {
    code: 200,
    message: '装修施工单更新成功',
    data: { id }
  };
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
  if (order.status !== 'pending_accept') {
    ctx.status = 400;
    ctx.body = { code: 400, message: '当前状态不支持接单操作' };
    return;
  }

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'accepted',
      current_stage = 'verification',
      current_handler_role = 'engineering_supervisor',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  writeProcessRecord({
    orderId: id,
    stage: 'verification',
    action: '工程主管接单',
    actionType: 'accept',
    user: currentUser,
    content: `工程主管${currentUser.name}已接单，进入过程核验环节，可查看登记环节提交的材料`
  });

  writeAuditLog({
    orderId: id,
    user: currentUser,
    action: '接单',
    actionDetail: '工程主管接单，进入过程核验',
    oldStatus: 'pending_accept',
    newStatus: 'accepted',
    oldStage: 'registration',
    newStage: 'verification'
  });

  ctx.body = {
    code: 200,
    message: '接单成功，已进入过程核验环节'
  };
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
    ctx.body = { code: 400, message: '当前状态不支持提交复核操作' };
    return;
  }

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'passed',
      current_stage = 'review',
      current_handler_role = 'park_manager',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  writeProcessRecord({
    orderId: id,
    stage: 'verification',
    action: '过程核验完成，提交复核',
    actionType: 'submit',
    user: currentUser,
    content: body.review_content || `工程主管${currentUser.name}已完成过程核验，提交园区经理复核`,
    evidenceDescription: body.evidence_description
  });

  writeAuditLog({
    orderId: id,
    user: currentUser,
    action: '提交复核',
    actionDetail: '过程核验完成，提交园区经理复核归档',
    oldStatus: order.status,
    newStatus: 'passed',
    oldStage: 'verification',
    newStage: 'review'
  });

  ctx.body = {
    code: 200,
    message: '核验完成，已提交园区经理复核'
  };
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
    INSERT INTO exception_reasons (
      order_id, stage, reason_code, reason_text, category, raised_by
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertException.run(
    id,
    supplement_stage || order.current_stage,
    body.reason_code || null,
    reason_text,
    category || 'other',
    currentUser.id
  );

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'supplement_needed',
      current_handler_role = 'customer_service',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  writeProcessRecord({
    orderId: id,
    stage: order.current_stage,
    action: '手续审核补正/标注异常',
    actionType: 'supplement',
    user: currentUser,
    content: `需要补正：${reason_text}`,
    exceptionReason: reason_text
  });

  writeAuditLog({
    orderId: id,
    user: currentUser,
    action: '标注异常需补正',
    actionDetail: reason_text,
    oldStatus: order.status,
    newStatus: 'supplement_needed'
  });

  ctx.body = {
    code: 200,
    message: '已标注异常，通知企业客服补正'
  };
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
    ctx.body = { code: 400, message: '当前状态不支持最终通过操作' };
    return;
  }

  db.prepare(`
    UPDATE decoration_orders SET
      status = 'archived',
      current_stage = 'review',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);

  writeProcessRecord({
    orderId: id,
    stage: 'review',
    action: '现场巡检复核通过，归档完成',
    actionType: 'archive',
    user: currentUser,
    content: body.archive_note || `园区经理${currentUser.name}复核通过，装修施工单已归档`
  });

  writeAuditLog({
    orderId: id,
    user: currentUser,
    action: '复核通过归档',
    actionDetail: '装修施工单复核通过并归档',
    oldStatus: 'passed',
    newStatus: 'archived'
  });

  ctx.body = {
    code: 200,
    message: '复核通过，施工单已归档'
  };
});

module.exports = router;
