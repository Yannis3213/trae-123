const express = require('express');
const config = require('../config');
const db = require('../config/db');
const { authMiddleware, roleMiddleware, writeAudit } = require('../middleware/auth');

const router = express.Router();

const ROLE = config.ROLES;
const STATUS = config.STATUS;

function getOrderById(id) {
  return db.prepare('SELECT * FROM care_orders WHERE id = ?').get(id);
}

function addStatusText(order) {
  if (!order) return order;
  return { ...order, statusText: config.STATUS_TEXT[order.status] || order.status };
}

function getRoleVisibleFilter(userRole) {
  switch (userRole) {
    case ROLE.REGISTER:
      return { handler: 'created_by', handlerFilter: null, statuses: null };
    case ROLE.VET:
      return { handler: 'current_handler', handlerFilter: null, statuses: ['PENDING', 'ACCEPTED'] };
    case ROLE.SUPERVISOR:
      return { handler: 'current_handler', handlerFilter: null, statuses: ['ACCEPTED', 'VERIFIED'] };
    case ROLE.DIRECTOR:
      return { handler: null, handlerFilter: null, statuses: null };
    default:
      return { handler: null, handlerFilter: null, statuses: null };
  }
}

router.get('/', authMiddleware, (req, res) => {
  const {
    page = 1, pageSize = 10, keyword = '', status = '', petType = '',
    ward = '', nursingLevel = '', isOverdue = '', isMaterialMissing = '',
    importSource = '', dateFrom = '', dateTo = ''
  } = req.query;

  const userRole = req.user.role;
  const username = req.user.username;
  const filters = getRoleVisibleFilter(userRole);

  let where = [];
  let params = [];

  if (filters.statuses && filters.statuses.length > 0) {
    if (status) {
      if (filters.statuses.includes(status)) {
        where.push('co.status = ?');
        params.push(status);
      } else {
        return res.json({
          code: 200, data: [], total: 0,
          page: parseInt(page), pageSize: parseInt(pageSize)
        });
      }
    } else {
      where.push(`co.status IN (${filters.statuses.map(() => '?').join(',')})`);
      params.push(...filters.statuses);
    }
  } else if (status) {
    where.push('co.status = ?');
    params.push(status);
  }

  if (userRole === ROLE.VET || userRole === ROLE.SUPERVISOR) {
    where.push('(co.status = ? OR co.current_handler = ? OR co.attending_vet = ?)');
    params.push('PENDING', username, req.user.real_name);
  }
  if (userRole === ROLE.REGISTER) {
    where.push('co.created_by = ?');
    params.push(username);
  }

  if (keyword) {
    where.push('(co.order_no LIKE ? OR co.pet_name LIKE ? OR co.owner_name LIKE ? OR co.owner_phone LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw, kw);
  }
  if (petType) { where.push('co.pet_type = ?'); params.push(petType); }
  if (ward) { where.push('co.ward = ?'); params.push(ward); }
  if (nursingLevel) { where.push('co.nursing_level = ?'); params.push(nursingLevel); }
  if (isOverdue === '1') { where.push('co.is_overdue = 1'); }
  if (isMaterialMissing === '1') { where.push('co.is_material_missing = 1'); }
  if (importSource) { where.push('co.import_source = ?'); params.push(importSource); }
  if (dateFrom) { where.push('co.admit_date >= ?'); params.push(dateFrom); }
  if (dateTo) { where.push('co.admit_date <= ?'); params.push(dateTo + ' 23:59:59'); }

  const whereStr = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) as cnt FROM care_orders co ${whereStr}`).get(...params).cnt;

  const offset = (parseInt(page) - 1) * parseInt(pageSize);
  const sql = `
    SELECT co.*,
      (SELECT COUNT(*) FROM attachments a WHERE a.order_id = co.id) as attach_count,
      (SELECT COUNT(*) FROM nursing_records nr WHERE nr.order_id = co.id) as nursing_count,
      (SELECT COUNT(*) FROM medication_records mr WHERE mr.order_id = co.id) as medication_count,
      u1.real_name as creator_name,
      u2.real_name as handler_name
    FROM care_orders co
    LEFT JOIN users u1 ON co.created_by = u1.username
    LEFT JOIN users u2 ON co.current_handler = u2.username
    ${whereStr}
    ORDER BY co.id DESC
    LIMIT ? OFFSET ?
  `;
  const orders = db.prepare(sql).all(...params, parseInt(pageSize), offset).map(addStatusText);

  res.json({
    code: 200, data: orders, total,
    page: parseInt(page), pageSize: parseInt(pageSize)
  });
});

router.get('/stats', authMiddleware, (req, res) => {
  const userRole = req.user.role;
  const username = req.user.username;
  let baseWhere = [];
  let params = [];

  if (userRole === ROLE.VET || userRole === ROLE.SUPERVISOR) {
    baseWhere.push('(status = ? OR current_handler = ?)');
    params.push('PENDING', username);
  }
  if (userRole === ROLE.REGISTER) {
    baseWhere.push('created_by = ?');
    params.push(username);
  }

  const where = baseWhere.length ? 'WHERE ' + baseWhere.join(' AND ') : '';
  const counts = db.prepare(`
    SELECT status, COUNT(*) as cnt FROM care_orders ${where} GROUP BY status
  `).all(...params);

  const statusMap = { PENDING: 0, ACCEPTED: 0, VERIFIED: 0, ARCHIVED: 0 };
  counts.forEach(c => { if (statusMap[c.status] !== undefined) statusMap[c.status] = c.cnt; });

  const overdueWhere = baseWhere.length ? `WHERE is_overdue = 1 AND ${baseWhere.join(' AND ')}` : 'WHERE is_overdue = 1';
  const missingWhere = baseWhere.length ? `WHERE is_material_missing = 1 AND ${baseWhere.join(' AND ')}` : 'WHERE is_material_missing = 1';

  const overdue = db.prepare(`SELECT COUNT(*) as cnt FROM care_orders ${overdueWhere}`).get(...params).cnt;
  const missing = db.prepare(`SELECT COUNT(*) as cnt FROM care_orders ${missingWhere}`).get(...params).cnt;
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM care_orders ${where}`).get(...params).cnt;

  const nursingToday = db.prepare(`
    SELECT COUNT(*) as cnt FROM nursing_records
    WHERE DATE(record_time) = DATE('now','localtime')
  `).get().cnt;

  res.json({
    code: 200,
    data: {
      statusBreakdown: {
        pending: { count: statusMap.PENDING, text: config.STATUS_TEXT.PENDING },
        accepted: { count: statusMap.ACCEPTED, text: config.STATUS_TEXT.ACCEPTED },
        verified: { count: statusMap.VERIFIED, text: config.STATUS_TEXT.VERIFIED },
        archived: { count: statusMap.ARCHIVED, text: config.STATUS_TEXT.ARCHIVED }
      },
      overdueCount: overdue,
      missingCount: missing,
      nursingTodayCount: nursingToday,
      totalCount: total
    }
  });
});

router.get('/:id', authMiddleware, (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) {
    return res.status(404).json({ code: 404, message: '住院护理单不存在' });
  }

  const userRole = req.user.role;
  const username = req.user.username;

  if (userRole === ROLE.REGISTER && order.created_by !== username) {
    writeAudit(id, '越权访问', 'FAIL', '登记员访问非本人创建单据',
      username, userRole, `单据号: ${order.order_no}`, req.ip);
    return res.status(403).json({ code: 403, message: '无权访问此单据' });
  }

  const detail = db.prepare(`
    SELECT co.*,
      u1.real_name as creator_name,
      u2.real_name as handler_name
    FROM care_orders co
    LEFT JOIN users u1 ON co.created_by = u1.username
    LEFT JOIN users u2 ON co.current_handler = u2.username
    WHERE co.id = ?
  `).get(id);

  const attachments = db.prepare(`
    SELECT a.*, u.real_name as uploader_name
    FROM attachments a LEFT JOIN users u ON a.upload_by = u.username
    WHERE a.order_id = ? ORDER BY a.id DESC
  `).all(id);

  const nursingRecords = db.prepare(`
    SELECT nr.*, u.real_name as recorder_name
    FROM nursing_records nr LEFT JOIN users u ON nr.recorded_by = u.username
    WHERE nr.order_id = ? ORDER BY nr.record_time DESC
  `).all(id);

  const medicationRecords = db.prepare(`
    SELECT mr.*, u1.real_name as admin_name, u2.real_name as verifier_name
    FROM medication_records mr
    LEFT JOIN users u1 ON mr.administered_by = u1.username
    LEFT JOIN users u2 ON mr.verified_by = u2.username
    WHERE mr.order_id = ? ORDER BY mr.admin_time DESC
  `).all(id);

  const processRecords = db.prepare(`
    SELECT pr.*, u.real_name as operator_name
    FROM process_records pr LEFT JOIN users u ON pr.operator = u.username
    WHERE pr.order_id = ? ORDER BY pr.id ASC
  `).all(id);

  const auditLogs = db.prepare(`
    SELECT al.*, u.real_name as operator_name
    FROM audit_logs al LEFT JOIN users u ON al.operator = u.username
    WHERE al.order_id = ? OR al.order_id IS NULL
    ORDER BY al.id DESC LIMIT 30
  `).all(id);

  const discharge = db.prepare('SELECT * FROM discharge_records WHERE order_id = ?').get(id);

  res.json({
    code: 200,
    data: {
      ...addStatusText(detail),
      attachments,
      nursingRecords,
      medicationRecords,
      processRecords,
      auditLogs,
      discharge
    }
  });
});

router.post('/', authMiddleware, roleMiddleware(ROLE.REGISTER), (req, res) => {
  const body = req.body;
  const required = ['pet_name', 'pet_type', 'owner_name', 'owner_phone', 'admit_date', 'primary_diagnosis'];
  for (const f of required) {
    if (!body[f]) return res.status(400).json({ code: 400, message: `缺少必填字段: ${f}` });
  }

  const orderNo = 'ZY' + new Date().toISOString().slice(0, 10).replace(/-/g, '') +
    String(Math.floor(Math.random() * 900) + 100);

  try {
    const result = db.prepare(`
      INSERT INTO care_orders (order_no, pet_name, pet_type, pet_breed, pet_gender, pet_age, pet_weight,
        owner_name, owner_phone, admit_date, expected_discharge_date, primary_diagnosis, attending_vet,
        nursing_level, ward, cage_no, status, created_by, import_batch_id, import_source, is_offline_import,
        is_material_missing)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?)
    `).run(orderNo, body.pet_name, body.pet_type, body.pet_breed || null, body.pet_gender || null,
      body.pet_age || null, body.pet_weight || null, body.owner_name, body.owner_phone, body.admit_date,
      body.expected_discharge_date || null, body.primary_diagnosis, body.attending_vet || null,
      body.nursing_level || null, body.ward || null, body.cage_no || null, req.user.username,
      body.import_batch_id || null, body.import_source || null, body.is_offline_import ? 1 : 0,
      body.is_material_missing ? 1 : 0);

    db.prepare(`
      INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after)
      VALUES (?, '创建', NULL, 'PENDING', ?, ?, ?, 1, 1)
    `).run(result.lastInsertRowid, req.user.username, req.user.role, body.remark || '新建住院护理单');

    writeAudit(result.lastInsertRowid, '创建', 'SUCCESS', null, req.user.username, req.user.role,
      `单据号: ${orderNo}`, req.ip);

    res.json({ code: 200, message: '创建成功', data: { id: result.lastInsertRowid, orderNo } });
  } catch (e) {
    writeAudit(null, '创建失败', 'FAIL', e.message, req.user.username, req.user.role, null, req.ip);
    res.status(500).json({ code: 500, message: '创建失败: ' + e.message });
  }
});

router.put('/:id', authMiddleware, roleMiddleware(ROLE.REGISTER, ROLE.VET), (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });

  if (req.user.role === ROLE.REGISTER && order.created_by !== req.user.username) {
    return res.status(403).json({ code: 403, message: '只能修改自己创建的单据' });
  }
  if (order.status === STATUS.ARCHIVED) {
    return res.status(400).json({ code: 400, message: '已归档单据不能修改' });
  }

  const b = req.body;
  try {
    db.prepare(`
      UPDATE care_orders SET pet_name=?, pet_type=?, pet_breed=?, pet_gender=?, pet_age=?, pet_weight=?,
        owner_name=?, owner_phone=?, admit_date=?, expected_discharge_date=?, primary_diagnosis=?,
        attending_vet=?, nursing_level=?, ward=?, cage_no=?, updated_at=datetime('now','localtime')
      WHERE id = ?
    `).run(b.pet_name || order.pet_name, b.pet_type || order.pet_type, b.pet_breed ?? order.pet_breed,
      b.pet_gender ?? order.pet_gender, b.pet_age ?? order.pet_age, b.pet_weight ?? order.pet_weight,
      b.owner_name || order.owner_name, b.owner_phone || order.owner_phone, b.admit_date || order.admit_date,
      b.expected_discharge_date ?? order.expected_discharge_date, b.primary_diagnosis || order.primary_diagnosis,
      b.attending_vet ?? order.attending_vet, b.nursing_level ?? order.nursing_level,
      b.ward ?? order.ward, b.cage_no ?? order.cage_no, id);

    writeAudit(id, '修改', 'SUCCESS', null, req.user.username, req.user.role,
      b.editRemark || '修改基础信息', req.ip);

    res.json({ code: 200, message: '修改成功' });
  } catch (e) {
    res.status(500).json({ code: 500, message: '修改失败: ' + e.message });
  }
});

router.post('/:id/action/accept', authMiddleware, roleMiddleware(ROLE.VET), (req, res) => {
  const id = parseInt(req.params.id);
  const { version, remark } = req.body;
  const order = getOrderById(id);

  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (version !== undefined && version !== order.version) {
    writeAudit(id, '接单失败', 'FAIL', `版本冲突: 当前${order.version}, 提交${version}`,
      req.user.username, req.user.role, null, req.ip);
    return res.status(409).json({ code: 409, message: '单据版本冲突，页面数据已过期请刷新', currentVersion: order.version });
  }
  if (order.status !== STATUS.PENDING) {
    writeAudit(id, '接单失败', 'FAIL', `状态冲突: 当前${order.status}`, req.user.username, req.user.role, null, req.ip);
    return res.status(400).json({ code: 400, message: `当前状态"${config.STATUS_TEXT[order.status]}"无法接单`, currentStatus: order.status });
  }

  const att = db.prepare("SELECT evidence_type FROM attachments WHERE order_id = ?").all(id);
  const attTypes = new Set(att.map(a => a.evidence_type));
  const missing = config.REQUIRED_EVIDENCE.ACCEPT.filter(t => !attTypes.has(t));
  if (missing.length) {
    writeAudit(id, '接单拦截', 'FAIL', `缺少必填证据: ${missing.join(',')}`,
      req.user.username, req.user.role, `强制阻断: 必须上传${config.REQUIRED_EVIDENCE.ACCEPT.join(',')}`, req.ip);
    return res.status(400).json({ code: 400, message: `缺少必填证据材料: ${missing.join('、')}`, missingEvidence: missing });
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE care_orders SET status='ACCEPTED', current_handler=?, version=version+1,
        updated_at=datetime('now','localtime'), is_material_missing=0
      WHERE id = ?
    `).run(req.user.username, id);
    db.prepare(`
      INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after, evidence_checked)
      VALUES (?, '接单', 'PENDING', 'ACCEPTED', ?, ?, ?, ?, ?, ?)
    `).run(id, req.user.username, req.user.role, remark || '兽医师接单受理', order.version, order.version + 1, config.REQUIRED_EVIDENCE.ACCEPT.join(','));
  });
  tx();

  writeAudit(id, '接单', 'SUCCESS', null, req.user.username, req.user.role, remark || null, req.ip);
  res.json({ code: 200, message: '接单成功', newVersion: order.version + 1 });
});

router.post('/:id/action/reject', authMiddleware, roleMiddleware(ROLE.VET, ROLE.SUPERVISOR), (req, res) => {
  const id = parseInt(req.params.id);
  const { version, reason, remark } = req.body;
  const order = getOrderById(id);

  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (version !== undefined && version !== order.version) {
    writeAudit(id, '退回失败', 'FAIL', `版本冲突: 当前${order.version}, 提交${version}`,
      req.user.username, req.user.role, null, req.ip);
    return res.status(409).json({ code: 409, message: '版本冲突，请刷新后重试', currentVersion: order.version });
  }
  if (![STATUS.PENDING, STATUS.ACCEPTED, STATUS.VERIFIED].includes(order.status)) {
    writeAudit(id, '退回失败', 'FAIL', `状态冲突: 当前${order.status}`, req.user.username, req.user.role, null, req.ip);
    return res.status(400).json({ code: 400, message: '当前状态无法退回' });
  }
  if (!reason) return res.status(400).json({ code: 400, message: '必须填写退回原因' });

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE care_orders SET status='PENDING', current_handler=NULL, version=version+1,
        audit_remark=?, is_material_missing=1, updated_at=datetime('now','localtime')
      WHERE id = ?
    `).run(reason, id);
    db.prepare(`
      INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after)
      VALUES (?, '退回补正', ?, 'PENDING', ?, ?, ?, ?, ?)
    `).run(id, order.status, req.user.username, req.user.role, `原因: ${reason}; ${remark || ''}`, order.version, order.version + 1);
  });
  tx();

  writeAudit(id, '退回补正', 'WARN', reason, req.user.username, req.user.role, remark || null, req.ip);
  res.json({ code: 200, message: '已退回补正', newVersion: order.version + 1 });
});

router.post('/:id/action/verify', authMiddleware, roleMiddleware(ROLE.SUPERVISOR), (req, res) => {
  const id = parseInt(req.params.id);
  const { version, remark } = req.body;
  const order = getOrderById(id);

  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (version !== undefined && version !== order.version) {
    writeAudit(id, '验收失败', 'FAIL', `版本冲突`, req.user.username, req.user.role, null, req.ip);
    return res.status(409).json({ code: 409, message: '版本冲突请刷新', currentVersion: order.version });
  }
  if (order.status !== STATUS.ACCEPTED) {
    writeAudit(id, '验收失败', 'FAIL', `状态冲突: 当前${order.status}`, req.user.username, req.user.role, null, req.ip);
    return res.status(400).json({ code: 400, message: `当前状态"${config.STATUS_TEXT[order.status]}"无法验收` });
  }

  const meds = db.prepare("SELECT verification_status FROM medication_records WHERE order_id = ?").all(id);
  if (meds.length === 0) {
    writeAudit(id, '验收拦截', 'FAIL', '无用药记录', req.user.username, req.user.role,
      '必须有至少一条用药记录才能验收', req.ip);
    return res.status(400).json({ code: 400, message: '至少需要一条用药记录，完成过程核对后才能验收' });
  }
  const unverified = meds.filter(m => m.verification_status !== 'VERIFIED').length;
  if (unverified > 0) {
    writeAudit(id, '验收拦截', 'FAIL', `${unverified}条用药记录未核对`, req.user.username, req.user.role, null, req.ip);
    return res.status(400).json({ code: 400, message: `还有${unverified}条用药记录未核对完成` });
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE care_orders SET status='VERIFIED', current_handler=?, version=version+1,
        updated_at=datetime('now','localtime')
      WHERE id = ?
    `).run(req.user.username, id);
    db.prepare(`
      INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after, evidence_checked)
      VALUES (?, '验收通过', 'ACCEPTED', 'VERIFIED', ?, ?, ?, ?, ?, ?)
    `).run(id, req.user.username, req.user.role, remark || '护理主管验收通过', order.version, order.version + 1, '用药记录核对完成');
  });
  tx();

  writeAudit(id, '验收通过', 'SUCCESS', null, req.user.username, req.user.role, remark || null, req.ip);
  res.json({ code: 200, message: '验收通过', newVersion: order.version + 1 });
});

router.post('/:id/action/archive', authMiddleware, roleMiddleware(ROLE.DIRECTOR), (req, res) => {
  const id = parseInt(req.params.id);
  const { version, remark } = req.body;
  const order = getOrderById(id);

  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (version !== undefined && version !== order.version) {
    writeAudit(id, '复核归档失败', 'FAIL', `版本冲突`, req.user.username, req.user.role, null, req.ip);
    return res.status(409).json({ code: 409, message: '版本冲突请刷新', currentVersion: order.version });
  }
  if (order.status !== STATUS.VERIFIED) {
    writeAudit(id, '复核归档失败', 'FAIL', `状态冲突: 当前${order.status}`, req.user.username, req.user.role, null, req.ip);
    return res.status(400).json({ code: 400, message: `当前状态"${config.STATUS_TEXT[order.status]}"无法归档` });
  }

  const vetProcessed = db.prepare(`
    SELECT COUNT(*) as cnt FROM process_records
    WHERE order_id = ? AND operator_role = 'VET' AND action = '接单'
  `).get(id).cnt;
  if (vetProcessed === 0) {
    writeAudit(id, '复核归档拦截', 'FAIL', '兽医师未处理', req.user.username, req.user.role,
      '必须有兽医师接单记录才能归档', req.ip);
    return res.status(400).json({ code: 400, message: '该单据未经兽医师处理，无法归档' });
  }

  const att = db.prepare("SELECT evidence_type FROM attachments WHERE order_id = ?").all(id);
  const attTypes = new Set(att.map(a => a.evidence_type));
  const missing = config.REQUIRED_EVIDENCE.ARCHIVE.filter(t => !attTypes.has(t));
  if (missing.length) {
    writeAudit(id, '复核归档拦截', 'FAIL', `缺归档证据: ${missing.join(',')}`,
      req.user.username, req.user.role, null, req.ip);
    return res.status(400).json({ code: 400, message: `归档缺少必要证据: ${missing.join('、')}`, missingEvidence: missing });
  }

  const discharge = db.prepare('SELECT * FROM discharge_records WHERE order_id = ?').get(id);
  if (!discharge) {
    writeAudit(id, '复核归档拦截', 'FAIL', '未完成出院确认', req.user.username, req.user.role, null, req.ip);
    return res.status(400).json({ code: 400, message: '请先完成出院确认流程后再归档' });
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE care_orders SET status='ARCHIVED', current_handler=NULL, version=version+1,
        updated_at=datetime('now','localtime')
      WHERE id = ?
    `).run(id);
    db.prepare(`
      INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after, evidence_checked)
      VALUES (?, '复核归档', 'VERIFIED', 'ARCHIVED', ?, ?, ?, ?, ?, ?)
    `).run(id, req.user.username, req.user.role, remark || '院长复核通过，资料完整归档', order.version, order.version + 1, config.REQUIRED_EVIDENCE.ARCHIVE.join(','));
  });
  tx();

  writeAudit(id, '复核归档', 'SUCCESS', null, req.user.username, req.user.role, remark || null, req.ip);
  res.json({ code: 200, message: '复核归档成功', newVersion: order.version + 1 });
});

router.post('/:id/nursing', authMiddleware, roleMiddleware(ROLE.REGISTER, ROLE.VET, ROLE.SUPERVISOR), (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (order.status === STATUS.ARCHIVED) return res.status(400).json({ code: 400, message: '已归档单据不能添加记录' });

  const b = req.body;
  if (!b.record_time || !b.record_type || !b.content) {
    return res.status(400).json({ code: 400, message: '缺少必填字段' });
  }

  const result = db.prepare(`
    INSERT INTO nursing_records (order_id, record_time, record_type, content, recorded_by, temperature, heart_rate, respiration, mental_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, b.record_time, b.record_type, b.content, req.user.username,
    b.temperature || null, b.heart_rate || null, b.respiration || null, b.mental_status || null);

  res.json({ code: 200, message: '护理记录添加成功', data: { id: result.lastInsertRowid } });
});

router.post('/:id/medication', authMiddleware, roleMiddleware(ROLE.REGISTER, ROLE.VET, ROLE.SUPERVISOR), (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (order.status === STATUS.ARCHIVED) return res.status(400).json({ code: 400, message: '已归档单据不能添加用药记录' });

  const b = req.body;
  if (!b.medicine_name || !b.dosage || !b.admin_time) {
    return res.status(400).json({ code: 400, message: '缺少必填字段' });
  }

  const result = db.prepare(`
    INSERT INTO medication_records (order_id, medicine_name, dosage, administration, admin_time, administered_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, b.medicine_name, b.dosage, b.administration || null, b.admin_time, req.user.username);

  res.json({ code: 200, message: '用药记录添加成功', data: { id: result.lastInsertRowid } });
});

router.post('/:id/medication/:medId/verify', authMiddleware, roleMiddleware(ROLE.SUPERVISOR, ROLE.VET), (req, res) => {
  const medId = parseInt(req.params.medId);
  const med = db.prepare('SELECT * FROM medication_records WHERE id = ?').get(medId);
  if (!med) return res.status(404).json({ code: 404, message: '用药记录不存在' });
  if (med.verification_status === 'VERIFIED') {
    writeAudit(req.params.id, '重复核对', 'FAIL', `用药记录${medId}已核对`, req.user.username, req.user.role, null, req.ip);
    return res.status(400).json({ code: 400, message: '该用药记录已核对，请勿重复操作' });
  }

  db.prepare(`
    UPDATE medication_records SET verification_status='VERIFIED', verified_by=?,
      verified_at=datetime('now','localtime') WHERE id = ?
  `).run(req.user.username, medId);

  res.json({ code: 200, message: '用药核对完成' });
});

router.post('/:id/discharge', authMiddleware, roleMiddleware(ROLE.VET), (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });

  const existing = db.prepare('SELECT * FROM discharge_records WHERE order_id = ?').get(id);
  if (existing) return res.status(400).json({ code: 400, message: '已存在出院记录，不能重复添加' });

  const b = req.body;
  if (!b.discharge_date || !b.discharge_diagnosis || !b.vet_signature) {
    return res.status(400).json({ code: 400, message: '出院日期、诊断、医师签字为必填项' });
  }

  db.prepare(`
    INSERT INTO discharge_records (order_id, discharge_date, discharge_diagnosis, treatment_summary,
      discharge_advice, vet_signature, owner_signature, confirmed_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, b.discharge_date, b.discharge_diagnosis, b.treatment_summary || null,
    b.discharge_advice || null, b.vet_signature, b.owner_signature || null, req.user.username);

  writeAudit(id, '出院确认', 'SUCCESS', null, req.user.username, req.user.role, '出院确认完成', req.ip);
  res.json({ code: 200, message: '出院确认完成' });
});

router.post('/:id/attachment', authMiddleware, (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (order.status === STATUS.ARCHIVED) return res.status(400).json({ code: 400, message: '已归档单据不能上传附件' });

  const b = req.body;
  if (!b.file_name || !b.evidence_type) return res.status(400).json({ code: 400, message: '文件名和证据类型必填' });

  const result = db.prepare(`
    INSERT INTO attachments (order_id, file_name, file_type, file_size, evidence_type, upload_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, b.file_name, b.file_type || null, b.file_size || 0, b.evidence_type, req.user.username);

  res.json({ code: 200, message: '附件上传成功', data: { id: result.lastInsertRowid } });
});

router.post('/batch/action', authMiddleware, (req, res) => {
  const { ids, action, versionMap, remark } = req.body;
  if (!ids || !ids.length || !action) {
    return res.status(400).json({ code: 400, message: '请选择单据和操作类型' });
  }

  const userRole = req.user.role;
  const allowedActions = {};
  allowedActions[ROLE.VET] = ['accept', 'reject'];
  allowedActions[ROLE.SUPERVISOR] = ['verify', 'reject'];
  allowedActions[ROLE.DIRECTOR] = ['archive'];
  allowedActions[ROLE.REGISTER] = ['update'];

  if (!allowedActions[userRole] || !allowedActions[userRole].includes(action)) {
    writeAudit(null, '批量操作越权', 'FAIL', `${userRole}尝试${action}`,
      req.user.username, userRole, `ids:${ids.join(',')}`, req.ip);
    return res.status(403).json({ code: 403, message: '当前角色无此批量操作权限' });
  }

  const results = [];
  const actionNameMap = { accept: '接单', reject: '退回补正', verify: '验收通过', archive: '复核归档', update: '批量更新' };

  for (const id of ids) {
    try {
      const order = getOrderById(id);
      if (!order) {
        results.push({ id, success: false, reason: '单据不存在', orderNo: '' });
        continue;
      }

      const v = versionMap && versionMap[id];
      if (v && v !== order.version) {
        writeAudit(id, `批量${actionNameMap[action]}失败`, 'FAIL', `版本冲突`,
          req.user.username, userRole, null, req.ip);
        results.push({ id, success: false, reason: `版本冲突(当前v${order.version},提交v${v})`, orderNo: order.order_no });
        continue;
      }

      if (action === 'accept') {
        if (order.status !== STATUS.PENDING) {
          results.push({ id, success: false, reason: `状态冲突: 当前${config.STATUS_TEXT[order.status]}`, orderNo: order.order_no });
          continue;
        }
        const att = db.prepare("SELECT evidence_type FROM attachments WHERE order_id = ?").all(id);
        const attTypes = new Set(att.map(a => a.evidence_type));
        const missing = config.REQUIRED_EVIDENCE.ACCEPT.filter(t => !attTypes.has(t));
        if (missing.length) {
          writeAudit(id, `批量接单拦截`, 'FAIL', `缺证据:${missing.join(',')}`,
            req.user.username, userRole, null, req.ip);
          results.push({ id, success: false, reason: `缺少必填证据:${missing.join('、')}`, orderNo: order.order_no });
          continue;
        }
        const tx = db.transaction(() => {
          db.prepare(`UPDATE care_orders SET status='ACCEPTED', current_handler=?, version=version+1, updated_at=datetime('now','localtime'), is_material_missing=0 WHERE id=?`)
            .run(req.user.username, id);
          db.prepare(`INSERT INTO process_records VALUES (NULL,?, '接单', 'PENDING','ACCEPTED',?,?,?, ?, ?, ?)`)
            .run(id, req.user.username, userRole, remark || '批量接单', order.version, order.version + 1, config.REQUIRED_EVIDENCE.ACCEPT.join(','), null);
        });
        tx();
        writeAudit(id, '批量接单', 'SUCCESS', null, req.user.username, userRole, remark || null, req.ip);
        results.push({ id, success: true, reason: null, orderNo: order.order_no });
      } else if (action === 'reject') {
        if (!remark) { results.push({ id, success: false, reason: '退回必须填写原因', orderNo: order.order_no }); continue; }
        if (![STATUS.PENDING, STATUS.ACCEPTED, STATUS.VERIFIED].includes(order.status)) {
          results.push({ id, success: false, reason: `状态冲突: 当前${config.STATUS_TEXT[order.status]}`, orderNo: order.order_no });
          continue;
        }
        const tx = db.transaction(() => {
          db.prepare(`UPDATE care_orders SET status='PENDING', current_handler=NULL, version=version+1, audit_remark=?, is_material_missing=1 WHERE id=?`)
            .run(remark, id);
          db.prepare(`INSERT INTO process_records VALUES (NULL,?, '退回补正', ?, 'PENDING',?,?,?, ?, ?, NULL, NULL)`)
            .run(id, order.status, req.user.username, userRole, remark, order.version, order.version + 1);
        });
        tx();
        writeAudit(id, '批量退回', 'WARN', remark, req.user.username, userRole, null, req.ip);
        results.push({ id, success: true, reason: null, orderNo: order.order_no });
      } else if (action === 'verify') {
        if (order.status !== STATUS.ACCEPTED) {
          results.push({ id, success: false, reason: `状态冲突: 当前${config.STATUS_TEXT[order.status]}`, orderNo: order.order_no });
          continue;
        }
        const meds = db.prepare("SELECT verification_status FROM medication_records WHERE order_id = ?").all(id);
        if (!meds.length || meds.some(m => m.verification_status !== 'VERIFIED')) {
          results.push({ id, success: false, reason: '用药记录未全部核对完成', orderNo: order.order_no });
          continue;
        }
        const tx = db.transaction(() => {
          db.prepare(`UPDATE care_orders SET status='VERIFIED', current_handler=?, version=version+1 WHERE id=?`)
            .run(req.user.username, id);
          db.prepare(`INSERT INTO process_records VALUES (NULL,?, '验收通过', 'ACCEPTED','VERIFIED',?,?,?, ?, ?, ?, NULL)`)
            .run(id, req.user.username, userRole, remark || '批量验收通过', order.version, order.version + 1, '用药记录');
        });
        tx();
        writeAudit(id, '批量验收', 'SUCCESS', null, req.user.username, userRole, remark || null, req.ip);
        results.push({ id, success: true, reason: null, orderNo: order.order_no });
      } else if (action === 'archive') {
        if (order.status !== STATUS.VERIFIED) {
          results.push({ id, success: false, reason: `状态冲突: 当前${config.STATUS_TEXT[order.status]}`, orderNo: order.order_no });
          continue;
        }
        const att = db.prepare("SELECT evidence_type FROM attachments WHERE order_id = ?").all(id);
        const attTypes = new Set(att.map(a => a.evidence_type));
        const missing = config.REQUIRED_EVIDENCE.ARCHIVE.filter(t => !attTypes.has(t));
        if (missing.length) {
          results.push({ id, success: false, reason: `缺归档证据:${missing.join('、')}`, orderNo: order.order_no });
          continue;
        }
        const dis = db.prepare('SELECT * FROM discharge_records WHERE order_id = ?').get(id);
        if (!dis) {
          results.push({ id, success: false, reason: '未完成出院确认', orderNo: order.order_no });
          continue;
        }
        const tx = db.transaction(() => {
          db.prepare(`UPDATE care_orders SET status='ARCHIVED', current_handler=NULL, version=version+1 WHERE id=?`).run(id);
          db.prepare(`INSERT INTO process_records VALUES (NULL,?, '复核归档', 'VERIFIED','ARCHIVED',?,?,?, ?, ?, ?, NULL)`)
            .run(id, req.user.username, userRole, remark || '批量复核归档', order.version, order.version + 1, config.REQUIRED_EVIDENCE.ARCHIVE.join(','));
        });
        tx();
        writeAudit(id, '批量归档', 'SUCCESS', null, req.user.username, userRole, remark || null, req.ip);
        results.push({ id, success: true, reason: null, orderNo: order.order_no });
      }
    } catch (e) {
      results.push({ id, success: false, reason: e.message, orderNo: '' });
    }
  }

  const success = results.filter(r => r.success).length;
  const fail = results.filter(r => !r.success).length;

  writeAudit(null, `批量${actionNameMap[action]}`, success === ids.length ? 'SUCCESS' : (success > 0 ? 'PARTIAL' : 'FAIL'),
    `共${ids.length}条,成功${success}条,失败${fail}条`, req.user.username, userRole,
    results.map(r => `${r.orderNo}:${r.success ? 'OK' : r.reason}`).join(' | '), req.ip);

  res.json({
    code: 200, message: `批量操作完成：成功${success}条，失败${fail}条`,
    data: { total: ids.length, success, fail, results }
  });
});

router.post('/batch/import', authMiddleware, roleMiddleware(ROLE.REGISTER), (req, res) => {
  const { items, source, batchNo, fileName } = req.body;
  if (!items || !Array.isArray(items)) {
    return res.status(400).json({ code: 400, message: '导入数据格式错误' });
  }
  if (!source) return res.status(400).json({ code: 400, message: '导入来源必填' });

  const finalBatchNo = batchNo || ('BATCH' + new Date().toISOString().slice(0, 10).replace(/-/g, '') +
    String(Math.floor(Math.random() * 900) + 100));

  const existing = db.prepare('SELECT id FROM care_orders WHERE import_batch_id = ?').get(finalBatchNo);
  if (existing) {
    writeAudit(null, '批量导入失败', 'FAIL', `批次号重复:${finalBatchNo}`,
      req.user.username, req.user.role, '重复回填被拦截', req.ip);
    return res.status(400).json({ code: 400, message: `批次号${finalBatchNo}已存在，禁止重复回填` });
  }

  const results = [];
  let success = 0, fail = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const orderNo = item.order_no || ('ZY' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + String(100 + i + Math.floor(Math.random() * 900)));

    const dupe = db.prepare('SELECT id FROM care_orders WHERE order_no = ?').get(orderNo);
    if (dupe) {
      fail++;
      results.push({ index: i, orderNo, success: false, reason: `单号重复，数据库已存在此单据` });
      writeAudit(null, '导入拦截-重复单号', 'FAIL', orderNo, req.user.username, req.user.role, `批次:${finalBatchNo}`, req.ip);
      continue;
    }

    const required = ['pet_name', 'pet_type', 'owner_name', 'owner_phone', 'admit_date', 'primary_diagnosis'];
    const missing = required.filter(f => !item[f]);
    if (missing.length) {
      fail++;
      results.push({ index: i, orderNo, success: false, reason: `必填字段缺失:${missing.join(',')}` });
      continue;
    }

    if (item.offline_conflict_flag === '1') {
      fail++;
      results.push({ index: i, orderNo, success: false, reason: '线上线下数据冲突，该单据线下已做其他处理，导入阻断' });
      writeAudit(null, '导入拦截-线上线下冲突', 'FAIL', orderNo, req.user.username, req.user.role, `批次:${finalBatchNo}`, req.ip);
      continue;
    }
    if (item.overwrite_flag === '1') {
      fail++;
      results.push({ index: i, orderNo, success: false, reason: '检测到覆盖请求，已阻断导入，请用更新接口修改' });
      writeAudit(null, '导入拦截-覆盖请求', 'FAIL', orderNo, req.user.username, req.user.role, `批次:${finalBatchNo}`, req.ip);
      continue;
    }

    try {
      const r = db.prepare(`
        INSERT INTO care_orders (order_no, pet_name, pet_type, pet_breed, pet_gender, pet_age, pet_weight,
          owner_name, owner_phone, admit_date, expected_discharge_date, primary_diagnosis, attending_vet,
          nursing_level, ward, cage_no, status, created_by, import_batch_id, import_source, is_offline_import,
          is_material_missing)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, 1, ?)
      `).run(orderNo, item.pet_name, item.pet_type, item.pet_breed || null, item.pet_gender || null,
        item.pet_age || null, item.pet_weight || null, item.owner_name, item.owner_phone,
        item.admit_date, item.expected_discharge_date || null, item.primary_diagnosis,
        item.attending_vet || null, item.nursing_level || null, item.ward || null, item.cage_no || null,
        req.user.username, finalBatchNo, source, source === '离线台账导入' ? 1 : 0,
        item.is_material_missing ? 1 : 0);

      db.prepare(`INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after)
        VALUES (?, '批量导入创建', NULL, 'PENDING', ?, ?, ?, 1, 1)`)
        .run(r.lastInsertRowid, req.user.username, req.user.role, `来源:${source}; 批次:${finalBatchNo}`);
      success++;
      results.push({ index: i, orderNo, success: true, reason: null, id: r.lastInsertRowid });
    } catch (e) {
      fail++;
      results.push({ index: i, orderNo, success: false, reason: e.message });
    }
  }

  db.prepare(`
    INSERT INTO import_batches (batch_no, source, file_name, total_count, success_count, fail_count, imported_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(finalBatchNo, source, fileName || null, items.length, success, fail, req.user.username);

  writeAudit(null, `批量导入-${source}`, success === items.length ? 'SUCCESS' : (success > 0 ? 'PARTIAL' : 'FAIL'),
    `批次:${finalBatchNo},共${items.length}条,成功${success}条,失败${fail}条`,
    req.user.username, req.user.role, results.filter(r => !r.success).map(r => r.reason).join('; '), req.ip);

  res.json({
    code: 200, message: `导入完成：成功${success}条，失败${fail}条`,
    data: { batchNo: finalBatchNo, total: items.length, success, fail, results }
  });
});

router.get('/audit/list', authMiddleware, (req, res) => {
  const { page = 1, pageSize = 20, result = '', action = '' } = req.query;
  let where = [];
  let params = [];
  if (result) { where.push('result = ?'); params.push(result); }
  if (action) { where.push('action LIKE ?'); params.push(`%${action}%`); }
  const whereStr = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM audit_logs ${whereStr}`).get(...params).cnt;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);
  const logs = db.prepare(`
    SELECT al.*, u.real_name as operator_name
    FROM audit_logs al LEFT JOIN users u ON al.operator = u.username
    ${whereStr}
    ORDER BY al.id DESC LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);
  res.json({ code: 200, data: logs, total, page: parseInt(page), pageSize: parseInt(pageSize) });
});

router.get('/audit/batches', authMiddleware, (req, res) => {
  const batches = db.prepare(`
    SELECT b.*, u.real_name as importer_name
    FROM import_batches b LEFT JOIN users u ON b.imported_by = u.username
    ORDER BY b.id DESC
  `).all();
  res.json({ code: 200, data: batches });
});

module.exports = router;
