const express = require('express');
const config = require('../config');
const db = require('../config/db');
const { authMiddleware, roleMiddleware, writeAudit } = require('../middleware/auth');

const router = express.Router();

const ROLE = config.ROLES;
const STATUS = config.STATUS;

const ACTION_CONFIG = {
  accept: {
    name: '接单',
    nameEn: 'accept',
    allowedRoles: [ROLE.VET],
    fromStatus: [STATUS.PENDING],
    toStatus: STATUS.ACCEPTED,
    requiredEvidence: config.REQUIRED_EVIDENCE.ACCEPT,
    setHandler: true,
    clearMissing: true,
    additionalChecks: ['checkAttachmentEvidence']
  },
  reject: {
    name: '退回补正',
    nameEn: 'reject',
    allowedRoles: [ROLE.VET, ROLE.SUPERVISOR, ROLE.DIRECTOR],
    fromStatus: [STATUS.PENDING, STATUS.ACCEPTED, STATUS.VERIFIED],
    toStatus: STATUS.PENDING,
    clearHandler: true,
    setMissing: true,
    requireReason: true,
    additionalChecks: []
  },
  verify: {
    name: '验收通过',
    nameEn: 'verify',
    allowedRoles: [ROLE.SUPERVISOR],
    fromStatus: [STATUS.ACCEPTED],
    toStatus: STATUS.VERIFIED,
    setHandler: true,
    requiredEvidence: config.REQUIRED_EVIDENCE.VERIFY,
    additionalChecks: ['checkMedicationVerified']
  },
  archive: {
    name: '复核归档',
    nameEn: 'archive',
    allowedRoles: [ROLE.DIRECTOR],
    fromStatus: [STATUS.VERIFIED],
    toStatus: STATUS.ARCHIVED,
    clearHandler: true,
    requiredEvidence: config.REQUIRED_EVIDENCE.ARCHIVE,
    additionalChecks: ['checkVetProcessed', 'checkAttachmentEvidence', 'checkDischargeConfirmed']
  }
};

function getOrderById(id) {
  return db.prepare('SELECT * FROM care_orders WHERE id = ?').get(id);
}

function addStatusText(order) {
  if (!order) return order;
  return { ...order, statusText: config.STATUS_TEXT[order.status] || order.status };
}

function buildAuditLog(orderId, action, result, reason, operator, operatorRole, details, ip, orderNo, batchNo) {
  return {
    orderId,
    orderNo,
    action,
    result,
    reason,
    operator,
    operatorRole,
    details,
    ip,
    batchNo,
    createdAt: new Date().toLocaleString('zh-CN')
  };
}

function validateActionPrerequisites(order, action, actionConfig, version, user, ip) {
  const result = {
    valid: true,
    reason: null,
    auditLog: null,
    evidenceChecked: null
  };

  if (!order) {
    result.valid = false;
    result.reason = '单据不存在';
    result.auditLog = buildAuditLog(null, `批量${actionConfig.name}失败`, 'FAIL',
      '单据不存在', user.username, user.role, null, ip);
    return result;
  }

  if (version !== undefined && version !== order.version) {
    result.valid = false;
    result.reason = `版本冲突(当前v${order.version},提交v${version})`;
    result.auditLog = buildAuditLog(order.id, `批量${actionConfig.name}失败`, 'FAIL',
      result.reason, user.username, user.role, null, ip, order.order_no);
    return result;
  }

  if (!actionConfig.fromStatus.includes(order.status)) {
    result.valid = false;
    result.reason = `状态冲突: 当前${config.STATUS_TEXT[order.status]}`;
    result.auditLog = buildAuditLog(order.id, `批量${actionConfig.name}失败`, 'FAIL',
      result.reason, user.username, user.role, null, ip, order.order_no);
    return result;
  }

  if ((order.status === STATUS.ACCEPTED || order.status === STATUS.VERIFIED)
    && order.current_handler
    && [ROLE.VET, ROLE.SUPERVISOR].includes(user.role)
    && actionConfig.nameEn !== 'accept'
    && actionConfig.nameEn !== 'verify') {
    if (order.current_handler !== user.username) {
      result.valid = false;
      result.reason = `非当前处理人，经办人是${order.current_handler}`;
      result.auditLog = buildAuditLog(order.id, `批量${actionConfig.name}拦截`, 'FAIL',
        result.reason, user.username, user.role, `当前处理人:${order.current_handler}`, ip, order.order_no, order.import_batch_id);
      return result;
    }
  }

  if (actionConfig.requireReason) {
    const req = arguments[6];
    if (!req || !req.remark) {
      result.valid = false;
      result.reason = '退回必须填写原因';
      result.auditLog = buildAuditLog(order.id, `批量${actionConfig.name}失败`, 'FAIL',
        result.reason, user.username, user.role, null, ip, order.order_no);
      return result;
    }
  }

  for (const checkName of actionConfig.additionalChecks) {
    const checkResult = runCheck(checkName, order, actionConfig, user, ip);
    if (!checkResult.valid) {
      result.valid = false;
      result.reason = checkResult.reason;
      result.auditLog = checkResult.auditLog;
      return result;
    }
    if (checkResult.evidenceChecked) {
      result.evidenceChecked = checkResult.evidenceChecked;
    }
  }

  return result;
}

function runCheck(checkName, order, actionConfig, user, ip) {
  switch (checkName) {
    case 'checkAttachmentEvidence': {
      if (!actionConfig.requiredEvidence || !actionConfig.requiredEvidence.length) {
        return { valid: true };
      }
      const att = db.prepare("SELECT evidence_type FROM attachments WHERE order_id = ?").all(order.id);
      const attTypes = new Set(att.map(a => a.evidence_type));
      const missing = actionConfig.requiredEvidence.filter(t => !attTypes.has(t));
      if (missing.length) {
        const reason = `缺少必填证据:${missing.join('、')}`;
        return {
          valid: false,
          reason,
          auditLog: buildAuditLog(order.id, `批量${actionConfig.name}拦截`, 'FAIL',
            reason, user.username, user.role,
            `强制阻断: 必须上传${actionConfig.requiredEvidence.join(',')}`, ip, order.order_no)
        };
      }
      return { valid: true, evidenceChecked: actionConfig.requiredEvidence.join(',') };
    }
    case 'checkMedicationVerified': {
      const meds = db.prepare("SELECT verification_status FROM medication_records WHERE order_id = ?").all(order.id);
      if (meds.length === 0) {
        return {
          valid: false,
          reason: '无用药记录，至少需要一条用药记录并全部核对完成',
          auditLog: buildAuditLog(order.id, `批量${actionConfig.name}拦截`, 'FAIL',
            '无用药记录', user.username, user.role, '必须有至少一条用药记录并全部核对', ip, order.order_no)
        };
      }
      const unverified = meds.filter(m => m.verification_status !== 'VERIFIED').length;
      if (unverified > 0) {
        const reason = `${unverified}条用药记录未核对完成`;
        return {
          valid: false,
          reason,
          auditLog: buildAuditLog(order.id, `批量${actionConfig.name}拦截`, 'FAIL',
            reason, user.username, user.role, null, ip, order.order_no)
        };
      }
      return { valid: true, evidenceChecked: '用药记录全部核对完成' };
    }
    case 'checkVetProcessed': {
      const cnt = db.prepare(`
        SELECT COUNT(*) as cnt FROM process_records
        WHERE order_id = ? AND operator_role = 'VET' AND action = '接单'
      `).get(order.id).cnt;
      if (cnt === 0) {
        return {
          valid: false,
          reason: '兽医师未处理，必须有兽医师接单记录才能归档',
          auditLog: buildAuditLog(order.id, `批量${actionConfig.name}拦截`, 'FAIL',
            '兽医师未处理', user.username, user.role, '必须有兽医师接单记录才能归档', ip, order.order_no)
        };
      }
      return { valid: true };
    }
    case 'checkDischargeConfirmed': {
      const dis = db.prepare('SELECT * FROM discharge_records WHERE order_id = ?').get(order.id);
      if (!dis) {
        return {
          valid: false,
          reason: '未完成出院确认，归档前必须完成出院确认',
          auditLog: buildAuditLog(order.id, `批量${actionConfig.name}拦截`, 'FAIL',
            '未完成出院确认', user.username, user.role, '请先完成出院确认流程后再归档', ip, order.order_no)
        };
      }
      return { valid: true };
    }
    default:
      return { valid: true };
  }
}

function executeActionTx(order, actionConfig, user, remark, reason, evidenceChecked, ip) {
  const updateFields = [];
  const updateParams = [];

  updateFields.push("status = ?");
  updateParams.push(actionConfig.toStatus);

  if (actionConfig.setHandler) {
    updateFields.push("current_handler = ?");
    updateParams.push(user.username);
  }
  if (actionConfig.clearHandler) {
    updateFields.push("current_handler = NULL");
  }
  if (actionConfig.clearMissing) {
    updateFields.push("is_material_missing = 0");
  }
  if (actionConfig.setMissing) {
    updateFields.push("is_material_missing = 1");
  }
  if (reason) {
    updateFields.push("audit_remark = ?");
    updateParams.push(reason);
  }

  updateFields.push("version = version + 1");
  updateFields.push("updated_at = datetime('now','localtime')");
  updateParams.push(order.id);

  const updateSql = `UPDATE care_orders SET ${updateFields.join(', ')} WHERE id = ?`;

  const processRemark = reason
    ? `原因: ${reason}; ${remark || ''}`
    : (remark || `${actionConfig.name}完成`);

  const tx = db.transaction(() => {
    db.prepare(updateSql).run(...updateParams);
    db.prepare(`
      INSERT INTO process_records (order_id, order_no, batch_no, action, from_status, to_status, operator, operator_role,
        remark, fail_reason, version_before, version_after, evidence_checked, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','localtime'))
    `).run(order.id, order.order_no, order.import_batch_id || null, actionConfig.name, order.status, actionConfig.toStatus,
      user.username, user.role, processRemark, reason || null, order.version, order.version + 1, evidenceChecked || null);
  });
  tx();

  return {
    newVersion: order.version + 1,
    successAuditLog: buildAuditLog(order.id, `批量${actionConfig.name}`, 'SUCCESS',
      null, user.username, user.role, remark || null, ip, order.order_no)
  };
}

function writeAuditLog(log) {
  if (!log) return;
  try {
    writeAudit(log.orderId, log.action, log.result, log.reason,
      log.operator, log.operatorRole, log.details, log.ip,
      log.orderNo, log.batchNo, log.reason);
  } catch (e) {
    console.error('写审计日志失败:', e);
  }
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

router.get('/audit/list', authMiddleware, (req, res) => {
  const { page = 1, pageSize = 20, result = '', action = '', orderId = '', batchNo = '' } = req.query;
  let where = [];
  let params = [];
  if (result) { where.push('result = ?'); params.push(result); }
  if (action) { where.push('action LIKE ?'); params.push(`%${action}%`); }
  if (orderId) { where.push('order_id = ?'); params.push(parseInt(orderId)); }
  if (batchNo) { where.push('(details LIKE ? OR action LIKE ?)'); params.push(`%${batchNo}%`, `%${batchNo}%`); }
  const whereStr = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM audit_logs ${whereStr}`).get(...params).cnt;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);
  const logs = db.prepare(`
    SELECT al.*, u.real_name as operator_name, co.order_no, co.import_batch_id as batch_no
    FROM audit_logs al
    LEFT JOIN users u ON al.operator = u.username
    LEFT JOIN care_orders co ON al.order_id = co.id
    ${whereStr}
    ORDER BY al.id DESC LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);
  res.json({
    code: 200,
    data: logs.map(log => ({
      ...log,
      orderId: log.order_id,
      orderNo: log.order_no || '',
      batchNo: log.batch_no || '',
      canRetry: log.result !== 'SUCCESS' && log.order_id && log.reason &&
        !log.reason?.includes('单据不存在') && !log.reason?.includes('越权') && !log.reason?.includes('非当前处理人') === false
    })),
    total,
    page: parseInt(page),
    pageSize: parseInt(pageSize)
  });
});

router.get('/audit/batches', authMiddleware, (req, res) => {
  const batches = db.prepare(`
    SELECT b.*, u.real_name as importer_name
    FROM import_batches b LEFT JOIN users u ON b.imported_by = u.username
    ORDER BY b.id DESC
  `).all();

  const batchesWithLogs = batches.map(batch => {
    const logs = db.prepare(`
      SELECT al.*, u.real_name as operator_name, co.order_no, co.import_batch_id as batch_no
      FROM audit_logs al
      LEFT JOIN users u ON al.operator = u.username
      LEFT JOIN care_orders co ON al.order_id = co.id
      WHERE al.details LIKE ? OR al.action LIKE ? OR co.import_batch_id = ?
      ORDER BY al.id DESC
    `).all(`%${batch.batch_no}%`, `%${batch.batch_no}%`, batch.batch_no);

    const successCount = logs.filter(l => l.result === 'SUCCESS' && l.order_id).length;
    const failCount = logs.filter(l => l.result !== 'SUCCESS' && l.order_id).length;

    const formattedLogs = logs.map(log => ({
      ...log,
      orderId: log.order_id,
      orderNo: log.order_no || '',
      batchNo: log.batch_no || batch.batch_no,
      canRetry: log.result !== 'SUCCESS' && log.order_id && log.reason &&
        !log.reason?.includes('单据不存在') && !log.reason?.includes('越权')
    }));

    return {
      ...batch,
      logs: formattedLogs,
      logCount: logs.length,
      successCount,
      failCount,
      hasFailures: failCount > 0,
      statusText: batch.status === 'COMPLETED'
        ? (failCount > 0 ? '部分成功' : '全部成功')
        : batch.status
    };
  });

  res.json({ code: 200, data: batchesWithLogs });
});

router.get('/audit/batch/:batchNo', authMiddleware, (req, res) => {
  const batchNo = req.params.batchNo;
  const logs = db.prepare(`
    SELECT al.*, u.real_name as operator_name, co.order_no, co.import_batch_id as batch_no
    FROM audit_logs al
    LEFT JOIN users u ON al.operator = u.username
    LEFT JOIN care_orders co ON al.order_id = co.id
    WHERE al.details LIKE ? OR al.action LIKE ? OR co.import_batch_id = ?
    ORDER BY al.id DESC
  `).all(`%${batchNo}%`, `%${batchNo}%`, batchNo);

  const batch = db.prepare('SELECT * FROM import_batches WHERE batch_no = ?').get(batchNo);

  res.json({
    code: 200,
    data: {
      batch,
      logs: logs.map(log => ({
        ...log,
        orderId: log.order_id,
        orderNo: log.order_no || '',
        batchNo: log.batch_no || batchNo,
        canRetry: log.result !== 'SUCCESS' && log.order_id && log.reason &&
          !log.reason?.includes('单据不存在') && !log.reason?.includes('越权')
      }))
    }
  });
});

router.get('/audit/recent', authMiddleware, (req, res) => {
  const { limit = 10, role = '' } = req.query;
  let where = [];
  let params = [];
  if (role && role !== 'DIRECTOR') {
    where.push('(al.operator = ? OR al.result IN (?, ?))');
    params.push(req.user.username, 'PARTIAL', 'FAIL');
  }
  const whereStr = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const logs = db.prepare(`
    SELECT al.*, u.real_name as operator_name, co.order_no, co.import_batch_id as batch_no
    FROM audit_logs al
    LEFT JOIN users u ON al.operator = u.username
    LEFT JOIN care_orders co ON al.order_id = co.id
    ${whereStr}
    ORDER BY al.id DESC LIMIT ?
  `).all(...params, parseInt(limit));

  const formatted = logs.map(log => ({
    id: log.id,
    action: log.action,
    result: log.result,
    reason: log.reason,
    details: log.details,
    orderId: log.order_id,
    orderNo: log.order_no || '',
    batchNo: log.batch_no || '',
    operator: log.operator_name || log.operator,
    operator_name: log.operator_name || log.operator,
    operator_role: log.operator_role,
    operatorRole: log.operator_role,
    ip: log.ip_address,
    ip_address: log.ip_address,
    created_at: log.created_at,
    createdAt: log.created_at,
    remark: log.reason || log.details || '-',
    canRetry: log.result !== 'SUCCESS' && log.order_id && log.reason &&
      !log.reason?.includes('单据不存在') && !log.reason?.includes('越权')
  }));

  res.json({ code: 200, data: formatted });
});

router.post('/batch/action', authMiddleware, (req, res) => {
  const { ids, action, versionMap, remark } = req.body;
  if (!ids || !ids.length || !action) {
    return res.status(400).json({ code: 400, message: '请选择单据和操作类型' });
  }

  const userRole = req.user.role;
  const actionConfig = ACTION_CONFIG[action];

  if (!actionConfig) {
    return res.status(400).json({ code: 400, message: '无效的操作类型' });
  }

  if (!actionConfig.allowedRoles.includes(userRole)) {
    writeAudit(null, '批量操作越权', 'FAIL', `${userRole}尝试${actionConfig.name}`,
      req.user.username, userRole, `ids:${ids.join(',')}`, req.ip);
    return res.status(403).json({ code: 403, message: `当前角色无此批量${actionConfig.name}权限` });
  }

  const results = [];
  const auditLogs = [];
  const failedIds = [];
  const processRecords = [];

  for (const id of ids) {
    try {
      const order = getOrderById(id);
      const v = versionMap && versionMap[id];
      const actionReq = action === 'reject' ? { remark } : null;

      const validation = validateActionPrerequisites(order, action, actionConfig, v, req.user, req.ip, actionReq);
      if (!validation.valid) {
        if (validation.auditLog) {
          auditLogs.push(validation.auditLog);
          writeAuditLog(validation.auditLog);
        }
        const canRetry = !validation.reason?.includes('单据不存在') && !validation.reason?.includes('越权');
        results.push({
          id, orderNo: order?.order_no || '', batchNo: order?.import_batch_id || '',
          success: false, reason: validation.reason, retryable: canRetry,
          auditLog: validation.auditLog
        });
        if (canRetry) failedIds.push(id);
        continue;
      }

      const txResult = executeActionTx(order, actionConfig, req.user, remark,
        action === 'reject' ? remark : null, validation.evidenceChecked, req.ip);
      writeAuditLog(txResult.successAuditLog);
      auditLogs.push(txResult.successAuditLog);
      processRecords.push({ orderId: id, action: actionConfig.name, version: txResult.newVersion });
      results.push({
        id, orderNo: order.order_no, batchNo: order.import_batch_id || '',
        success: true, reason: null, retryable: false,
        newVersion: txResult.newVersion, auditLog: txResult.successAuditLog
      });
    } catch (e) {
      const errLog = buildAuditLog(id, `批量${actionConfig.name}失败`, 'FAIL', e.message,
        req.user.username, userRole, null, req.ip);
      auditLogs.push(errLog);
      writeAuditLog(errLog);
      results.push({
        id, orderNo: '', batchNo: '',
        success: false, reason: e.message, retryable: true, auditLog: errLog
      });
      failedIds.push(id);
    }
  }

  const success = results.filter(r => r.success).length;
  const fail = results.filter(r => !r.success).length;

  const overallResult = success === ids.length ? 'SUCCESS' : (success > 0 ? 'PARTIAL' : 'FAIL');
  const overallLog = buildAuditLog(null, `批量${actionConfig.name}`, overallResult,
    `共${ids.length}条,成功${success}条,失败${fail}条`, req.user.username, userRole,
    results.map(r => `${r.orderNo || '#' + r.id}:${r.success ? 'OK' : r.reason}`).join(' | '), req.ip);
  writeAuditLog(overallLog);
  auditLogs.push(overallLog);

  const formattedLogs = auditLogs.map((log, idx) => ({
    id: log.id || (Date.now() + idx),
    orderId: log.orderId,
    orderNo: log.orderNo || '',
    batchNo: log.batchNo || '',
    action: log.action,
    result: log.result,
    reason: log.reason,
    details: log.details,
    operator: log.operator,
    operator_name: log.operator,
    operator_role: log.operatorRole,
    ip_address: log.ip,
    created_at: log.createdAt,
    canRetry: log.result !== 'SUCCESS' && log.orderId && log.reason &&
      !log.reason?.includes('单据不存在') && !log.reason?.includes('越权')
  }));

  res.json({
    code: 200,
    message: `批量${actionConfig.name}完成：成功${success}条，失败${fail}条`,
    data: {
      total: ids.length,
      success,
      fail,
      failedIds,
      results,
      processRecords,
      auditLogs: formattedLogs,
      actionName: actionConfig.name,
      retryHint: fail > 0 ? `可修正问题后重新勾选失败项执行（共${failedIds.length}条可重试）` : null
    }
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
  const auditLogs = [];
  let success = 0, fail = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const orderNo = item.order_no || ('ZY' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + String(100 + i + Math.floor(Math.random() * 900)));

    const dupe = db.prepare('SELECT id FROM care_orders WHERE order_no = ?').get(orderNo);
    if (dupe) {
      fail++;
      const failReason = `单号重复，数据库已存在此单据`;
      results.push({ index: i, orderNo, batchNo: finalBatchNo, success: false, reason: failReason, retryable: false });
      const log = buildAuditLog(null, '导入拦截-重复单号', 'FAIL', failReason, req.user.username, req.user.role, `批次:${finalBatchNo}`, req.ip, orderNo, finalBatchNo);
      auditLogs.push(log); writeAuditLog(log);
      continue;
    }

    const required = ['pet_name', 'pet_type', 'owner_name', 'owner_phone', 'admit_date', 'primary_diagnosis'];
    const missing = required.filter(f => !item[f]);
    if (missing.length) {
      fail++;
      const failReason = `必填字段缺失:${missing.join(',')}`;
      results.push({ index: i, orderNo, batchNo: finalBatchNo, success: false, reason: failReason, retryable: true });
      const log = buildAuditLog(null, '导入拦截-字段缺失', 'FAIL', failReason, req.user.username, req.user.role, `批次:${finalBatchNo}`, req.ip, orderNo, finalBatchNo);
      auditLogs.push(log); writeAuditLog(log);
      continue;
    }

    if (item.offline_conflict_flag === '1') {
      fail++;
      const failReason = '线上线下数据冲突，该单据线下已做其他处理，导入阻断';
      results.push({ index: i, orderNo, batchNo: finalBatchNo, success: false, reason: failReason, retryable: false });
      const log = buildAuditLog(null, '导入拦截-线上线下冲突', 'FAIL', failReason, req.user.username, req.user.role, `批次:${finalBatchNo}`, req.ip, orderNo, finalBatchNo);
      auditLogs.push(log); writeAuditLog(log);
      continue;
    }
    if (item.overwrite_flag === '1') {
      fail++;
      const failReason = '检测到覆盖请求，已阻断导入，请用更新接口修改';
      results.push({ index: i, orderNo, batchNo: finalBatchNo, success: false, reason: failReason, retryable: false });
      const log = buildAuditLog(null, '导入拦截-覆盖请求', 'FAIL', failReason, req.user.username, req.user.role, `批次:${finalBatchNo}`, req.ip, orderNo, finalBatchNo);
      auditLogs.push(log); writeAuditLog(log);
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

      const log = buildAuditLog(r.lastInsertRowid, '批量导入创建', 'SUCCESS', null, req.user.username, req.user.role, `批次:${finalBatchNo};来源:${source}`, req.ip, orderNo, finalBatchNo);
      auditLogs.push(log); writeAuditLog(log);
      success++;
      results.push({ index: i, orderNo, batchNo: finalBatchNo, success: true, reason: null, retryable: false, id: r.lastInsertRowid });
    } catch (e) {
      fail++;
      const failReason = e.message;
      results.push({ index: i, orderNo, batchNo: finalBatchNo, success: false, reason: failReason, retryable: true });
      const log = buildAuditLog(null, '导入异常', 'FAIL', failReason, req.user.username, req.user.role, `批次:${finalBatchNo}`, req.ip, orderNo, finalBatchNo);
      auditLogs.push(log); writeAuditLog(log);
    }
  }

  db.prepare(`
    INSERT INTO import_batches (batch_no, source, file_name, total_count, success_count, fail_count, imported_by, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(finalBatchNo, source, fileName || null, items.length, success, fail, req.user.username,
    success === items.length ? 'COMPLETED' : (success > 0 ? 'PARTIAL' : 'FAILED'));

  const overallLog = buildAuditLog(null, `批量导入-${source}`, success === items.length ? 'SUCCESS' : (success > 0 ? 'PARTIAL' : 'FAIL'),
    `批次:${finalBatchNo},共${items.length}条,成功${success}条,失败${fail}条`,
    req.user.username, req.user.role,
    `批次号:${finalBatchNo};失败原因:${results.filter(r => !r.success).map(r => `${r.orderNo}:${r.reason}`).join('; ')}`,
    req.ip, null, finalBatchNo);
  writeAuditLog(overallLog); auditLogs.push(overallLog);

  res.json({
    code: 200, message: `导入完成：成功${success}条，失败${fail}条`,
    data: {
      batchNo: finalBatchNo, total: items.length, success, fail, results,
      auditLogs: auditLogs.map((log, idx) => ({
        id: log.id || (Date.now() + idx),
        orderId: log.orderId,
        orderNo: log.orderNo || '',
        batchNo: log.batchNo || finalBatchNo,
        action: log.action,
        result: log.result,
        reason: log.reason,
        details: log.details,
        operator: log.operator,
        operator_name: log.operator,
        operator_role: log.operatorRole,
        ip_address: log.ip,
        created_at: log.createdAt,
        canRetry: log.result !== 'SUCCESS' && log.orderId && log.reason &&
          !log.reason?.includes('单据不存在') && !log.reason?.includes('越权')
      }))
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
  const actionConfig = ACTION_CONFIG.accept;

  const validation = validateActionPrerequisites(order, 'accept', actionConfig, version, req.user, req.ip);
  if (!validation.valid) {
    writeAuditLog(validation.auditLog);
    if (validation.reason?.includes('版本冲突')) {
      return res.status(409).json({ code: 409, message: validation.reason, currentVersion: order?.version });
    }
    return res.status(400).json({ code: 400, message: validation.reason });
  }

  try {
    const result = executeActionTx(order, actionConfig, req.user, remark, null, validation.evidenceChecked, req.ip);
    writeAuditLog(result.successAuditLog);
    res.json({ code: 200, message: '接单成功', newVersion: result.newVersion, auditLog: result.successAuditLog });
  } catch (e) {
    const log = buildAuditLog(id, '接单失败', 'FAIL', e.message,
      req.user.username, req.user.role, null, req.ip, order?.order_no);
    writeAuditLog(log);
    res.status(500).json({ code: 500, message: '操作失败: ' + e.message });
  }
});

router.post('/:id/action/reject', authMiddleware, roleMiddleware(ROLE.VET, ROLE.SUPERVISOR, ROLE.DIRECTOR), (req, res) => {
  const id = parseInt(req.params.id);
  const { version, reason, remark } = req.body;
  const order = getOrderById(id);
  const actionConfig = ACTION_CONFIG.reject;

  if (!reason) return res.status(400).json({ code: 400, message: '必须填写退回原因' });

  const validation = validateActionPrerequisites(order, 'reject', actionConfig, version, req.user, req.ip, { remark: reason });
  if (!validation.valid) {
    writeAuditLog(validation.auditLog);
    if (validation.reason?.includes('版本冲突')) {
      return res.status(409).json({ code: 409, message: validation.reason, currentVersion: order?.version });
    }
    return res.status(400).json({ code: 400, message: validation.reason });
  }

  try {
    const result = executeActionTx(order, actionConfig, req.user, remark, reason, null, req.ip);
    writeAuditLog(buildAuditLog(id, '退回补正', 'WARN', reason,
      req.user.username, req.user.role, remark || null, req.ip, order?.order_no));
    res.json({ code: 200, message: '已退回补正', newVersion: result.newVersion });
  } catch (e) {
    const log = buildAuditLog(id, '退回失败', 'FAIL', e.message,
      req.user.username, req.user.role, null, req.ip, order?.order_no);
    writeAuditLog(log);
    res.status(500).json({ code: 500, message: '操作失败: ' + e.message });
  }
});

router.post('/:id/action/verify', authMiddleware, roleMiddleware(ROLE.SUPERVISOR), (req, res) => {
  const id = parseInt(req.params.id);
  const { version, remark } = req.body;
  const order = getOrderById(id);
  const actionConfig = ACTION_CONFIG.verify;

  const validation = validateActionPrerequisites(order, 'verify', actionConfig, version, req.user, req.ip);
  if (!validation.valid) {
    writeAuditLog(validation.auditLog);
    if (validation.reason?.includes('版本冲突')) {
      return res.status(409).json({ code: 409, message: validation.reason, currentVersion: order?.version });
    }
    return res.status(400).json({ code: 400, message: validation.reason });
  }

  try {
    const result = executeActionTx(order, actionConfig, req.user, remark, null, validation.evidenceChecked, req.ip);
    writeAuditLog(result.successAuditLog);
    res.json({ code: 200, message: '验收通过', newVersion: result.newVersion, auditLog: result.successAuditLog });
  } catch (e) {
    const log = buildAuditLog(id, '验收失败', 'FAIL', e.message,
      req.user.username, req.user.role, null, req.ip, order?.order_no);
    writeAuditLog(log);
    res.status(500).json({ code: 500, message: '操作失败: ' + e.message });
  }
});

router.post('/:id/action/archive', authMiddleware, roleMiddleware(ROLE.DIRECTOR), (req, res) => {
  const id = parseInt(req.params.id);
  const { version, remark } = req.body;
  const order = getOrderById(id);
  const actionConfig = ACTION_CONFIG.archive;

  const validation = validateActionPrerequisites(order, 'archive', actionConfig, version, req.user, req.ip);
  if (!validation.valid) {
    writeAuditLog(validation.auditLog);
    if (validation.reason?.includes('版本冲突')) {
      return res.status(409).json({ code: 409, message: validation.reason, currentVersion: order?.version });
    }
    return res.status(400).json({ code: 400, message: validation.reason });
  }

  try {
    const result = executeActionTx(order, actionConfig, req.user, remark, null, validation.evidenceChecked, req.ip);
    writeAuditLog(result.successAuditLog);
    res.json({ code: 200, message: '复核归档成功', newVersion: result.newVersion, auditLog: result.successAuditLog });
  } catch (e) {
    const log = buildAuditLog(id, '复核归档失败', 'FAIL', e.message,
      req.user.username, req.user.role, null, req.ip, order?.order_no);
    writeAuditLog(log);
    res.status(500).json({ code: 500, message: '操作失败: ' + e.message });
  }
});

router.post('/:id/nursing', authMiddleware, roleMiddleware(ROLE.REGISTER, ROLE.VET, ROLE.SUPERVISOR), (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (order.status === STATUS.ARCHIVED) return res.status(400).json({ code: 400, message: '已归档单据不能添加记录' });

  if (req.user.role === ROLE.VET) {
    if (order.current_handler && order.current_handler !== req.user.username) {
      const log = buildAuditLog(id, '添加护理记录越权', 'FAIL',
        `当前处理人为${order.current_handler}，非${req.user.username}`,
        req.user.username, req.user.role, '当前兽医师不是该单据处理人', req.ip, order.order_no);
      writeAuditLog(log);
      return res.status(403).json({ code: 403, message: '该单据不由您接管，无权添加护理记录' });
    }
    if (order.status === STATUS.PENDING) {
      return res.status(400).json({ code: 400, message: '请先接单后再添加护理记录' });
    }
  }
  if (req.user.role === ROLE.REGISTER && order.created_by !== req.user.username) {
    const log = buildAuditLog(id, '添加护理记录越权', 'FAIL',
      '登记员只能为自己创建的单据添加记录',
      req.user.username, req.user.role, null, req.ip, order.order_no);
    writeAuditLog(log);
    return res.status(403).json({ code: 403, message: '只能为自己创建的单据添加护理记录' });
  }

  const b = req.body;
  if (!b.record_time || !b.record_type || !b.content) {
    return res.status(400).json({ code: 400, message: '缺少必填字段' });
  }

  const result = db.prepare(`
    INSERT INTO nursing_records (order_id, record_time, record_type, content, recorded_by, temperature, heart_rate, respiration, mental_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, b.record_time, b.record_type, b.content, req.user.username,
    b.temperature || null, b.heart_rate || null, b.respiration || null, b.mental_status || null);

  db.prepare(`
    INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after)
    VALUES (?, '添加护理记录', ?, ?, ?, ?, ?, ?, ?)
  `).run(id, order.status, order.status, req.user.username, req.user.role,
    `${b.record_type}: ${b.content.slice(0, 50)}`, order.version, order.version);

  writeAuditLog(buildAuditLog(id, '添加护理记录', 'SUCCESS', null,
    req.user.username, req.user.role, `${b.record_type}: ${b.content.slice(0, 30)}`, req.ip, order.order_no));

  res.json({ code: 200, message: '护理记录添加成功', data: { id: result.lastInsertRowid } });
});

router.post('/:id/medication', authMiddleware, roleMiddleware(ROLE.REGISTER, ROLE.VET, ROLE.SUPERVISOR), (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (order.status === STATUS.ARCHIVED) return res.status(400).json({ code: 400, message: '已归档单据不能添加用药记录' });
  if (order.status === STATUS.PENDING) return res.status(400).json({ code: 400, message: '请先接单后再添加用药记录' });

  if (req.user.role === ROLE.VET && order.current_handler !== req.user.username) {
    const log = buildAuditLog(id, '添加用药记录越权', 'FAIL',
      `当前处理人为${order.current_handler}`,
      req.user.username, req.user.role, null, req.ip, order.order_no);
    writeAuditLog(log);
    return res.status(403).json({ code: 403, message: '该单据不由您接管，无权添加用药记录' });
  }
  if (req.user.role === ROLE.REGISTER && order.created_by !== req.user.username) {
    const log = buildAuditLog(id, '添加用药记录越权', 'FAIL',
      '登记员只能为自己创建的单据添加记录',
      req.user.username, req.user.role, null, req.ip, order.order_no);
    writeAuditLog(log);
    return res.status(403).json({ code: 403, message: '只能为自己创建的单据添加用药记录' });
  }

  const b = req.body;
  if (!b.medicine_name || !b.dosage || !b.admin_time) {
    return res.status(400).json({ code: 400, message: '缺少必填字段' });
  }

  const result = db.prepare(`
    INSERT INTO medication_records (order_id, medicine_name, dosage, administration, admin_time, administered_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, b.medicine_name, b.dosage, b.administration || null, b.admin_time, req.user.username);

  db.prepare(`
    INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after)
    VALUES (?, '添加用药记录', ?, ?, ?, ?, ?, ?, ?)
  `).run(id, order.status, order.status, req.user.username, req.user.role,
    `${b.medicine_name} ${b.dosage}`, order.version, order.version);

  writeAuditLog(buildAuditLog(id, '添加用药记录', 'SUCCESS', null,
    req.user.username, req.user.role, `${b.medicine_name} ${b.dosage}`, req.ip, order.order_no));

  res.json({ code: 200, message: '用药记录添加成功', data: { id: result.lastInsertRowid } });
});

router.post('/:id/medication/:medId/verify', authMiddleware, roleMiddleware(ROLE.SUPERVISOR, ROLE.VET), (req, res) => {
  const id = parseInt(req.params.id);
  const medId = parseInt(req.params.medId);
  const order = getOrderById(id);

  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (order.status !== STATUS.ACCEPTED) {
    return res.status(400).json({ code: 400, message: '当前状态不允许核对用药记录' });
  }

  if (req.user.role === ROLE.VET && order.current_handler !== req.user.username) {
    const log = buildAuditLog(id, '用药核对越权', 'FAIL',
      `当前处理人为${order.current_handler}`,
      req.user.username, req.user.role, null, req.ip, order.order_no);
    writeAuditLog(log);
    return res.status(403).json({ code: 403, message: '该单据不由您接管，无权核对' });
  }

  const med = db.prepare('SELECT * FROM medication_records WHERE id = ?').get(medId);
  if (!med) return res.status(404).json({ code: 404, message: '用药记录不存在' });
  if (med.verification_status === 'VERIFIED') {
    const log = buildAuditLog(id, '重复核对', 'FAIL', `用药记录${medId}已核对`,
      req.user.username, req.user.role, null, req.ip, order.order_no);
    writeAuditLog(log);
    return res.status(400).json({ code: 400, message: '该用药记录已核对，请勿重复操作' });
  }

  db.prepare(`
    UPDATE medication_records SET verification_status='VERIFIED', verified_by=?,
      verified_at=datetime('now','localtime') WHERE id = ?
  `).run(req.user.username, medId);

  db.prepare(`
    INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after, evidence_checked)
    VALUES (?, '用药核对', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, order.status, order.status, req.user.username, req.user.role,
    `${med.medicine_name} ${med.dosage} 核对完成`, order.version, order.version, '用药记录');

  writeAuditLog(buildAuditLog(id, '用药核对', 'SUCCESS', null,
    req.user.username, req.user.role, `${med.medicine_name} ${med.dosage}`, req.ip, order.order_no));

  res.json({ code: 200, message: '用药核对完成' });
});

router.post('/:id/discharge', authMiddleware, roleMiddleware(ROLE.VET), (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });

  if (![STATUS.ACCEPTED, STATUS.VERIFIED].includes(order.status)) {
    return res.status(400).json({ code: 400, message: `当前状态"${config.STATUS_TEXT[order.status]}"不能进行出院确认` });
  }
  if (order.current_handler !== req.user.username) {
    const log = buildAuditLog(id, '出院确认越权', 'FAIL',
      `当前处理人为${order.current_handler},不是${req.user.username}`,
      req.user.username, req.user.role, null, req.ip, order.order_no);
    writeAuditLog(log);
    return res.status(403).json({ code: 403, message: '您不是该单据的处理兽医师，无权确认出院' });
  }

  const existing = db.prepare('SELECT * FROM discharge_records WHERE order_id = ?').get(id);
  if (existing) return res.status(400).json({ code: 400, message: '已存在出院记录，不能重复添加' });

  const b = req.body;
  if (!b.discharge_date || !b.discharge_diagnosis || !b.vet_signature) {
    return res.status(400).json({ code: 400, message: '出院日期、诊断、医师签字为必填项' });
  }

  const meds = db.prepare("SELECT verification_status FROM medication_records WHERE order_id = ?").all(id);
  if (meds.length > 0) {
    const unverified = meds.filter(m => m.verification_status !== 'VERIFIED').length;
    if (unverified > 0) {
      const log = buildAuditLog(id, '出院确认拦截', 'FAIL',
        `${unverified}条用药记录未核对`,
        req.user.username, req.user.role, '出院确认前需全部用药核对完成', req.ip, order.order_no);
      writeAuditLog(log);
      return res.status(400).json({ code: 400, message: `还有${unverified}条用药记录未核对，请先完成核对` });
    }
  }

  db.prepare(`
    INSERT INTO discharge_records (order_id, discharge_date, discharge_diagnosis, treatment_summary,
      discharge_advice, vet_signature, owner_signature, confirmed_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, b.discharge_date, b.discharge_diagnosis, b.treatment_summary || null,
    b.discharge_advice || null, b.vet_signature, b.owner_signature || null, req.user.username);

  db.prepare(`
    INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after, evidence_checked)
    VALUES (?, '出院确认', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, order.status, order.status, req.user.username, req.user.role,
    `出院诊断: ${b.discharge_diagnosis}`, order.version, order.version, '出院确认（最终证据）');

  const log = buildAuditLog(id, '出院确认', 'SUCCESS', null,
    req.user.username, req.user.role, `出院诊断: ${b.discharge_diagnosis}`, req.ip, order.order_no);
  writeAuditLog(log);

  res.json({ code: 200, message: '出院确认完成', data: { success: true } });
});

router.post('/:id/attachment', authMiddleware, (req, res) => {
  const id = parseInt(req.params.id);
  const order = getOrderById(id);
  if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
  if (order.status === STATUS.ARCHIVED) return res.status(400).json({ code: 400, message: '已归档单据不能上传附件' });

  if (req.user.role === ROLE.VET) {
    if (order.current_handler && order.current_handler !== req.user.username) {
      const log = buildAuditLog(id, '上传附件越权', 'FAIL',
        `当前处理人为${order.current_handler}`,
        req.user.username, req.user.role, null, req.ip, order.order_no);
      writeAuditLog(log);
      return res.status(403).json({ code: 403, message: '该单据不由您接管，无权上传附件' });
    }
    if (order.status === STATUS.PENDING) {
      return res.status(400).json({ code: 400, message: '请先接单后再上传附件' });
    }
  }
  if (req.user.role === ROLE.REGISTER && order.created_by !== req.user.username) {
    const log = buildAuditLog(id, '上传附件越权', 'FAIL',
      '登记员只能为自己创建的单据上传附件',
      req.user.username, req.user.role, null, req.ip, order.order_no);
    writeAuditLog(log);
    return res.status(403).json({ code: 403, message: '只能为自己创建的单据上传附件' });
  }

  const b = req.body;
  if (!b.file_name || !b.evidence_type) return res.status(400).json({ code: 400, message: '文件名和证据类型必填' });

  const existingAtt = db.prepare("SELECT id FROM attachments WHERE order_id = ? AND file_name = ? AND evidence_type = ?")
    .get(id, b.file_name, b.evidence_type);
  if (existingAtt) {
    const log = buildAuditLog(id, '重复附件拦截', 'FAIL',
      `文件名${b.file_name}，类型${b.evidence_type}已存在`,
      req.user.username, req.user.role, '检测到重复附件上传请求', req.ip, order.order_no);
    writeAuditLog(log);
    return res.status(400).json({ code: 400, message: '该文件名和证据类型已存在，请勿重复上传' });
  }

  const result = db.prepare(`
    INSERT INTO attachments (order_id, file_name, file_type, file_size, evidence_type, upload_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, b.file_name, b.file_type || null, b.file_size || 0, b.evidence_type, req.user.username);

  db.prepare(`
    INSERT INTO process_records (order_id, action, from_status, to_status, operator, operator_role, remark, version_before, version_after)
    VALUES (?, '上传附件', ?, ?, ?, ?, ?, ?, ?)
  `).run(id, order.status, order.status, req.user.username, req.user.role,
    `${b.evidence_type}: ${b.file_name}`, order.version, order.version);

  writeAuditLog(buildAuditLog(id, '上传附件', 'SUCCESS', null,
    req.user.username, req.user.role, `${b.evidence_type}: ${b.file_name}`, req.ip, order.order_no));

  const allAtt = db.prepare("SELECT evidence_type FROM attachments WHERE order_id = ?").all(id);
  const attTypes = new Set(allAtt.map(a => a.evidence_type));
  const missingAccept = config.REQUIRED_EVIDENCE.ACCEPT.filter(t => !attTypes.has(t));
  if (missingAccept.length === 0 && order.status === STATUS.PENDING && order.is_material_missing === 1) {
    db.prepare("UPDATE care_orders SET is_material_missing = 0 WHERE id = ?").run(id);
  }

  res.json({
    code: 200,
    message: '附件上传成功',
    data: {
      id: result.lastInsertRowid,
      materialStatus: {
        acceptReady: missingAccept.length === 0,
        missingForAccept: missingAccept
      }
    }
  });
});

module.exports = router;
