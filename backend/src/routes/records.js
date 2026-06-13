const express = require('express');
const db = require('../config/database');
const config = require('../config/config');
const {
  requireRole,
  checkVersionConflict,
  checkStatusTransition,
  checkHandlerRole,
  checkRequiredEvidence,
  checkDuplicateSubmit,
  checkCrossRoleOperation
} = require('../middleware/permission');

const router = express.Router();

function generateRecordNo() {
  const now = new Date();
  const year = now.getFullYear();
  const count = db.prepare('SELECT COUNT(*) as count FROM examination_records').get().count + 1;
  return `REC-${year}-${String(count).padStart(4, '0')}`;
}

function calculateDeadline(role) {
  const now = new Date();
  const days = config.deadlineDays[role] || 3;
  now.setDate(now.getDate() + days);
  return now.toISOString().replace('T', ' ').substring(0, 19);
}

function getHandlerForNextStage(currentStatus, lastOperatorRole) {
  if (currentStatus === 'draft') {
    return db.prepare("SELECT id FROM users WHERE role = 'ophthalmologist' LIMIT 1").get()?.id;
  }
  if (currentStatus === 'pending_review' && lastOperatorRole === 'ophthalmologist') {
    return db.prepare("SELECT id FROM users WHERE role = 'operation_supervisor' LIMIT 1").get()?.id;
  }
  if (currentStatus === 'pending_review' && lastOperatorRole === 'operation_supervisor') {
    return db.prepare("SELECT id FROM users WHERE role = 'optometrist' LIMIT 1").get()?.id;
  }
  return null;
}

function getRecordWithDetails(id) {
  return db.prepare(`
    SELECT er.*, u1.role as handler_role 
    FROM examination_records er 
    LEFT JOIN users u ON er.current_handler = u.id 
    WHERE er.id = ?
  `).get(id);
}

function computeNextHandlerRole(record) {
  if (record.status === 'archived') return null;
  if (record.status === 'draft') return 'optometrist';
  if (record.status === 'pending_review') {
    const lastProcessing = db.prepare(`
      SELECT operator_role, to_status 
      FROM processing_records 
      WHERE record_id = ? 
      ORDER BY id DESC LIMIT 1
    `).get(record.id);
    
    if (record.anomaly_handler_role) {
      return record.anomaly_handler_role;
    }
    
    if (lastProcessing && lastProcessing.operator_role === 'ophthalmologist' && lastProcessing.to_status === 'pending_review') {
      return 'operation_supervisor';
    }
    return 'ophthalmologist';
  }
  return null;
}

function enrichRecord(record) {
  if (!record) return record;
  record.next_handler_role = computeNextHandlerRole(record);
  return record;
}

function validateAndProcessRecord(recordId, action, remark, anomaly_reason, evidenceIds, version, user) {
  const record = db.prepare('SELECT * FROM examination_records WHERE id = ?').get(recordId);
  if (!record) {
    return { success: false, message: '记录不存在' };
  }

  const roleActions = {
    'optometrist': ['create', 'submit', 'update'],
    'ophthalmologist': ['verify', 'reject'],
    'operation_supervisor': ['archive', 'return']
  };
  if (!roleActions[user.role]?.includes(action)) {
    return { 
      success: false, 
      message: `权限不足：${user.role}角色不允许执行${action}操作`,
      needRole: action === 'verify' || action === 'reject' ? 'ophthalmologist' : 
                action === 'archive' || action === 'return' ? 'operation_supervisor' : 'optometrist'
    };
  }

  if (!version) {
    return { success: false, message: '缺少版本号参数' };
  }
  if (record.version !== version) {
    return { 
      success: false, 
      message: '版本冲突，记录已被其他用户修改',
      currentVersion: record.version,
      currentStatus: record.status
    };
  }

  const actionConfig = {
    'submit': { from: 'draft', to: 'pending_review', checkEvidence: 'registration' },
    'verify': { from: 'pending_review', to: 'pending_review', checkEvidence: 'verification' },
    'reject': { from: 'pending_review', to: 'draft' },
    'archive': { from: 'pending_review', to: 'archived', checkEvidence: 'review' },
    'return': { from: 'pending_review', to: 'pending_review' }
  };

  const cfg = actionConfig[action];
  if (!cfg) {
    return { success: false, message: '无效的操作类型' };
  }

  if (record.status !== cfg.from) {
    return { 
      success: false, 
      message: `当前状态为${record.status}，不允许执行${action}操作`,
      currentStatus: record.status,
      needStatus: cfg.from
    };
  }

  const transitionCheck = checkStatusTransition(cfg.from, cfg.to);
  if (cfg.to !== cfg.from && !transitionCheck.valid) {
    return { success: false, message: transitionCheck.message };
  }

  const recentRecord = db.prepare(`
    SELECT * FROM processing_records 
    WHERE record_id = ? AND action = ? 
    ORDER BY id DESC LIMIT 1
  `).get(recordId, action);
  if (recentRecord) {
    const now = new Date();
    const recordTime = new Date(recentRecord.created_at);
    const diffSeconds = (now - recordTime) / 1000;
    if (diffSeconds < 5) {
      return { success: false, message: '操作过于频繁，请稍后再试' };
    }
  }

  const handlerCheck = (() => {
    if (record.status === 'draft') {
      if (user.role !== 'optometrist') {
        return { valid: false, message: '草稿状态只能由验光师处理', needRole: 'optometrist' };
      }
    } else if (record.status === 'pending_review') {
      const processingRecord = db.prepare(`
        SELECT to_status, operator_role 
        FROM processing_records 
        WHERE record_id = ? 
        ORDER BY id DESC LIMIT 1
      `).get(recordId);
      
      let expectedRole = 'ophthalmologist';
      if (processingRecord && processingRecord.operator_role === 'ophthalmologist' && 
          processingRecord.to_status === 'pending_review') {
        expectedRole = 'operation_supervisor';
      }
      if (action === 'reject') {
        expectedRole = 'ophthalmologist';
      }
      
      if (user.role !== expectedRole) {
        return { 
          valid: false, 
          message: `待复核状态当前需要${expectedRole === 'ophthalmologist' ? '眼科医生' : '运营主管'}处理`,
          needRole: expectedRole
        };
      }
    }
    return { valid: true };
  })();
  if (!handlerCheck.valid) {
    return { success: false, message: handlerCheck.message, needRole: handlerCheck.needRole };
  }

  if (cfg.checkEvidence) {
    const evidenceRequirements = {
      'submit': ['registration'],
      'verify': ['verification'],
      'archive': ['review']
    };
    const requiredTypes = evidenceRequirements[action];
    if (requiredTypes) {
      const attachments = db.prepare(`
        SELECT evidence_type FROM attachments WHERE record_id = ?
      `).all(recordId);
      const uploadedTypes = attachments.map(a => a.evidence_type);
      const allEvidenceIds = evidenceIds || [];
      if (allEvidenceIds.length > 0) {
        const newAttachments = db.prepare(`
          SELECT evidence_type FROM attachments WHERE id IN (${allEvidenceIds.map(() => '?').join(',')})
        `).all(...allEvidenceIds);
        newAttachments.forEach(a => uploadedTypes.push(a.evidence_type));
      }
      
      const missingTypes = requiredTypes.filter(t => !uploadedTypes.includes(t));
      if (missingTypes.length > 0) {
        return { 
          success: false, 
          message: '缺少必填证据材料',
          missingEvidence: missingTypes
        };
      }
    }
  }

  let anomalyHandlerRole = null;
  if (action === 'reject' || action === 'return') {
    anomalyHandlerRole = action === 'reject' ? 'optometrist' :
                        (user.role === 'operation_supervisor' ? 'ophthalmologist' : 'optometrist');
  }

  function getUserIdsByRole(role) {
    return db.prepare("SELECT id FROM users WHERE role = ? LIMIT 1").get(role)?.id || null;
  }

  let nextHandler;
  if (action === 'submit') {
    nextHandler = getUserIdsByRole('ophthalmologist');
  } else if (action === 'verify') {
    nextHandler = getUserIdsByRole('operation_supervisor');
  } else if (action === 'reject') {
    nextHandler = record.created_by || getUserIdsByRole('optometrist');
  } else if (action === 'return') {
    nextHandler = anomalyHandlerRole ? getUserIdsByRole(anomalyHandlerRole) : null;
  } else if (action === 'archive') {
    nextHandler = null;
  } else {
    nextHandler = null;
  }

  const transaction = db.transaction(() => {
    db.prepare(`
      UPDATE examination_records 
      SET status = ?, current_handler = ?, version = ?, 
          anomaly_reason = ?, anomaly_handler_role = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(cfg.to, nextHandler, version + 1, anomaly_reason || null, anomalyHandlerRole, recordId);

    db.prepare(`
      INSERT INTO processing_records 
      (record_id, action, from_status, to_status, operator_id, operator_role, 
       remark, anomaly_reason, evidence_ids, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(recordId, action, cfg.from, cfg.to, user.id, user.role, 
           remark || null, anomaly_reason || null, 
           evidenceIds ? JSON.stringify(evidenceIds) : null, version + 1);

    const auditRemark = remark 
      ? `${action}: ${remark}` 
      : action;
    db.prepare(`
      INSERT INTO audit_notes (record_id, note, operator_id, operator_role)
      VALUES (?, ?, ?, ?)
    `).run(recordId, auditRemark, user.id, user.role);
  });

  transaction();

  const updated = enrichRecord(db.prepare('SELECT * FROM examination_records WHERE id = ?').get(recordId));
  return { success: true, message: '操作成功', data: updated };
}

router.get('/', (req, res) => {
  const { 
    status, 
    examination_type, 
    patient_name, 
    is_overdue,
    page = 1, 
    pageSize = 10,
    sort_by = 'created_at',
    sort_order = 'desc'
  } = req.query;

  let sql = `SELECT er.*, 
                    u1.name as created_by_name, 
                    u2.name as handler_name,
                    er.anomaly_reason,
                    er.anomaly_handler_role
             FROM examination_records er 
             LEFT JOIN users u1 ON er.created_by = u1.id 
             LEFT JOIN users u2 ON er.current_handler = u2.id 
             WHERE 1=1`;
  const params = [];

  if (status) {
    sql += ' AND er.status = ?';
    params.push(status);
  }
  if (examination_type) {
    sql += ' AND er.examination_type = ?';
    params.push(examination_type);
  }
  if (patient_name) {
    sql += ' AND er.patient_name LIKE ?';
    params.push(`%${patient_name}%`);
  }
  if (is_overdue !== undefined) {
    sql += ' AND er.is_overdue = ?';
    params.push(is_overdue);
  }

  const validSortFields = ['created_at', 'updated_at', 'deadline', 'status'];
  const orderField = validSortFields.includes(sort_by) ? sort_by : 'created_at';
  const orderDir = sort_order === 'asc' ? 'ASC' : 'DESC';
  sql += ` ORDER BY er.${orderField} ${orderDir}`;

  const countSql = sql.replace('SELECT er.*', 'SELECT COUNT(*) as total');
  const total = db.prepare(countSql).get(...params).total;

  const offset = (page - 1) * pageSize;
  sql += ' LIMIT ? OFFSET ?';
  params.push(parseInt(pageSize), parseInt(offset));

  const records = db.prepare(sql).all(...params).map(enrichRecord);

  res.json({
    code: 200,
    message: '获取成功',
    data: {
      list: records,
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    }
  });
});

router.get('/:id', (req, res) => {
  const { id } = req.params;
  
  const record = db.prepare(`
    SELECT er.*, 
           u1.name as created_by_name, 
           u2.name as handler_name,
           u2.role as handler_role
    FROM examination_records er 
    LEFT JOIN users u1 ON er.created_by = u1.id 
    LEFT JOIN users u2 ON er.current_handler = u2.id 
    WHERE er.id = ?
  `).get(id);

  if (!record) {
    return res.status(404).json({ code: 404, message: '记录不存在' });
  }

  const attachments = db.prepare(`
    SELECT a.*, u.name as uploader_name 
    FROM attachments a 
    LEFT JOIN users u ON a.uploaded_by = u.id 
    WHERE a.record_id = ?
  `).all(id);

  const processingRecords = db.prepare(`
    SELECT pr.*, u.name as operator_name 
    FROM processing_records pr 
    LEFT JOIN users u ON pr.operator_id = u.id 
    WHERE pr.record_id = ? 
    ORDER BY pr.id ASC
  `).all(id);

  record.attachments = attachments;
  record.processingHistory = processingRecords;
  enrichRecord(record);

  res.json({
    code: 200,
    message: '获取成功',
    data: record
  });
});

router.post('/', requireRole('optometrist'), (req, res) => {
  const { patient_name, patient_id_card, examination_type } = req.body;

  if (!patient_name || !patient_id_card || !examination_type) {
    return res.status(400).json({ code: 400, message: '缺少必填字段' });
  }

  const recordNo = generateRecordNo();
  const deadline = calculateDeadline('registration');

  const info = db.prepare(`
    INSERT INTO examination_records 
    (record_no, patient_name, patient_id_card, examination_type, status, 
     current_handler, created_by, deadline, version)
    VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, 1)
  `).run(recordNo, patient_name, patient_id_card, examination_type, req.user.id, req.user.id, deadline);

  const recordId = info.lastInsertRowid;

  const transaction = db.transaction(() => {
    db.prepare(`
      INSERT INTO processing_records 
      (record_id, action, from_status, to_status, operator_id, operator_role, remark, version)
      VALUES (?, 'create', 'draft', 'draft', ?, ?, '创建检查记录', 1)
    `).run(recordId, req.user.id, req.user.role);

    db.prepare(`
      INSERT INTO audit_notes (record_id, note, operator_id, operator_role)
      VALUES (?, '创建检查记录', ?, ?)
    `).run(recordId, req.user.id, req.user.role);
  });
  transaction();

  const record = db.prepare('SELECT * FROM examination_records WHERE id = ?').get(recordId);

  res.json({
    code: 200,
    message: '创建成功',
    data: record
  });
});

router.put('/:id', requireRole('optometrist'), checkVersionConflict, (req, res) => {
  const { id } = req.params;
  const { patient_name, patient_id_card, examination_type, version } = req.body;

  const record = req.record;
  
  if (record.status !== 'draft') {
    return res.status(400).json({ code: 400, message: '只能编辑草稿状态的记录' });
  }

  const transaction = db.transaction(() => {
    db.prepare(`
      UPDATE examination_records 
      SET patient_name = ?, patient_id_card = ?, examination_type = ?, 
          version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(patient_name || record.patient_name, 
           patient_id_card || record.patient_id_card, 
           examination_type || record.examination_type, 
           version + 1, id);

    db.prepare(`
      INSERT INTO processing_records 
      (record_id, action, from_status, to_status, operator_id, operator_role, remark, version)
      VALUES (?, 'update', 'draft', 'draft', ?, ?, '编辑检查记录', ?)
    `).run(id, req.user.id, req.user.role, version + 1);

    db.prepare(`
      INSERT INTO audit_notes (record_id, note, operator_id, operator_role)
      VALUES (?, '编辑检查记录', ?, ?)
    `).run(id, req.user.id, req.user.role);
  });
  transaction();

  const updated = db.prepare('SELECT * FROM examination_records WHERE id = ?').get(id);

  res.json({
    code: 200,
    message: '更新成功',
    data: updated
  });
});

router.delete('/:id', requireRole('optometrist'), (req, res) => {
  const { id } = req.params;

  const record = db.prepare('SELECT * FROM examination_records WHERE id = ?').get(id);
  if (!record) {
    return res.status(404).json({ code: 404, message: '记录不存在' });
  }

  if (record.status !== 'draft') {
    return res.status(400).json({ code: 400, message: '只能删除草稿状态的记录' });
  }

  const transaction = db.transaction(() => {
    db.prepare('DELETE FROM attachments WHERE record_id = ?').run(id);
    db.prepare('DELETE FROM processing_records WHERE record_id = ?').run(id);
    db.prepare('DELETE FROM audit_notes WHERE record_id = ?').run(id);
    db.prepare('DELETE FROM examination_records WHERE id = ?').run(id);
  });

  transaction();

  res.json({
    code: 200,
    message: '删除成功'
  });
});

router.post('/:id/process', 
  (req, res, next) => {
    const { id } = req.params;
    const record = db.prepare('SELECT * FROM examination_records WHERE id = ?').get(id);
    if (!record) {
      return res.status(404).json({ code: 404, message: '记录不存在' });
    }
    req.record = record;
    next();
  },
  (req, res) => {
    const { id } = req.params;
    const { action, remark, anomaly_reason, evidenceIds, version } = req.body;

    const result = validateAndProcessRecord(
      id, action, remark, anomaly_reason, evidenceIds, version, req.user
    );

    if (!result.success) {
      const statusCode = result.message.includes('版本冲突') ? 409 : 
                         result.message.includes('权限') || result.message.includes('角色') ? 403 :
                         result.message.includes('频繁') ? 429 : 400;
      return res.status(statusCode).json({
        code: statusCode,
        message: result.message,
        needRole: result.needRole,
        currentVersion: result.currentVersion,
        currentStatus: result.currentStatus,
        needStatus: result.needStatus,
        missingEvidence: result.missingEvidence
      });
    }

    res.json({
      code: 200,
      message: result.message,
      data: result.data
    });
  }
);

router.post('/batch', (req, res) => {
  const { actions } = req.body;

  if (!Array.isArray(actions) || actions.length === 0) {
    return res.status(400).json({ code: 400, message: '批量操作数据不能为空' });
  }

  const results = [];

  for (const actionItem of actions) {
    try {
      const { id, action, remark, anomaly_reason, evidenceIds, version } = actionItem;

      const result = validateAndProcessRecord(
        id, action, remark, anomaly_reason, evidenceIds, version, req.user
      );

      const resultItem = {
        id,
        success: result.success,
        message: result.message,
        needRole: result.needRole,
        currentVersion: result.currentVersion,
        currentStatus: result.currentStatus,
        needStatus: result.needStatus,
        missingEvidence: result.missingEvidence
      };

      if (result.success && result.data) {
        resultItem.status = result.data.status;
        resultItem.version = result.data.version;
        resultItem.next_handler_role = result.data.next_handler_role;
        resultItem.current_handler = result.data.current_handler;
        resultItem.anomaly_reason = result.data.anomaly_reason;
        resultItem.anomaly_handler_role = result.data.anomaly_handler_role;
      }

      results.push(resultItem);
    } catch (error) {
      results.push({ 
        id: actionItem.id, 
        success: false, 
        message: error.message 
      });
    }
  }

  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;

  res.json({
    code: 200,
    message: `批量处理完成，成功${successCount}条，失败${failCount}条`,
    data: {
      total: results.length,
      success: successCount,
      failed: failCount,
      results
    }
  });
});

router.post('/:id/attachments', (req, res) => {
  const multer = require('multer');
  const upload = multer({ dest: config.upload.dest, limits: config.upload.limits });
  
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ code: 400, message: '文件上传失败: ' + err.message });
    }

    const { id } = req.params;
    const { evidence_type = 'registration' } = req.body;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ code: 400, message: '未选择文件' });
    }

    if (!['registration', 'verification', 'review'].includes(evidence_type)) {
      return res.status(400).json({ code: 400, message: '无效的证据类型' });
    }

    const record = db.prepare('SELECT * FROM examination_records WHERE id = ?').get(id);
    if (!record) {
      return res.status(404).json({ code: 404, message: '记录不存在' });
    }

    const info = db.prepare(`
      INSERT INTO attachments 
      (record_id, file_name, file_type, file_path, uploaded_by, evidence_type)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, file.originalname, file.mimetype, file.path, req.user.id, evidence_type);

    const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(info.lastInsertRowid);

    res.json({
      code: 200,
      message: '上传成功',
      data: attachment
    });
  });
});

router.get('/:id/audit', (req, res) => {
  const { id } = req.params;

  const record = db.prepare('SELECT * FROM examination_records WHERE id = ?').get(id);
  if (!record) {
    return res.status(404).json({ code: 404, message: '记录不存在' });
  }

  const processingRecords = db.prepare(`
    SELECT pr.*, u.name as operator_name 
    FROM processing_records pr 
    LEFT JOIN users u ON pr.operator_id = u.id 
    WHERE pr.record_id = ? 
    ORDER BY pr.id ASC
  `).all(id);

  const auditNotes = db.prepare(`
    SELECT an.*, u.name as operator_name 
    FROM audit_notes an 
    LEFT JOIN users u ON an.operator_id = u.id 
    WHERE an.record_id = ? 
    ORDER BY an.id ASC
  `).all(id);

  res.json({
    code: 200,
    message: '获取成功',
    data: {
      record,
      processingHistory: processingRecords,
      auditNotes
    }
  });
});

router.post('/:id/audit', (req, res) => {
  const { id } = req.params;
  const { note } = req.body;

  if (!note) {
    return res.status(400).json({ code: 400, message: '备注内容不能为空' });
  }

  const record = db.prepare('SELECT * FROM examination_records WHERE id = ?').get(id);
  if (!record) {
    return res.status(404).json({ code: 404, message: '记录不存在' });
  }

  const info = db.prepare(`
    INSERT INTO audit_notes (record_id, note, operator_id, operator_role)
    VALUES (?, ?, ?, ?)
  `).run(id, note, req.user.id, req.user.role);

  const auditNote = db.prepare(`
    SELECT an.*, u.name as operator_name 
    FROM audit_notes an 
    LEFT JOIN users u ON an.operator_id = u.id 
    WHERE an.id = ?
  `).get(info.lastInsertRowid);

  res.json({
    code: 200,
    message: '添加成功',
    data: auditNote
  });
});

module.exports = router;
