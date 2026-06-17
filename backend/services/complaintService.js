const { db } = require('../db/init');

const STATUS_MAP = {
  pending_correction: '待补正',
  under_review: '复核中',
  pending_archive: '待归档',
  completed: '办结',
};

const PHASE_MAP = {
  analysis: '客诉分析',
  '8d_correction': '8D整改',
  recurrence_verification: '复发验证',
};

function rowToComplaint(row) {
  if (!row) return null;
  const today = new Date();
  const dueDate = row.due_date ? new Date(row.due_date) : null;
  const isOverdue = dueDate ? dueDate < today : false;

  return {
    id: row.id,
    complaintNo: row.complaint_no,
    productModel: row.product_model,
    complaintType: row.complaint_type,
    status: row.status,
    statusName: STATUS_MAP[row.status] || row.status,
    phase: row.phase,
    phaseName: PHASE_MAP[row.phase] || row.phase,
    currentHandler: row.current_handler,
    handlerRole: row.handler_role,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    dueDate: row.due_date,
    isOverdue,
    complaintSource: row.complaint_source,
    problemDescription: row.problem_description,
    preliminaryAnalysis: row.preliminary_analysis,
    d1Team: row.d1_team,
    d2Problem: row.d2_problem,
    d3Containment: row.d3_containment,
    d4RootCause: row.d4_root_cause,
    d5Corrective: row.d5_corrective,
    d6Verification: row.d6_verification,
    d7Prevention: row.d7_prevention,
    d8Closure: row.d8_closure,
    verificationCycle: row.verification_cycle,
    verificationResult: row.verification_result,
    verificationConclusion: row.verification_conclusion,
    batchNo: row.batch_no,
    sourceType: row.source_type,
    originalText: row.original_text,
    difference: row.difference,
    duplicateBlocked: row.duplicate_blocked === 1,
  };
}

function getComplaintsByRole(role, userName, filters = {}) {
  let query = 'SELECT * FROM complaints WHERE 1=1';
  const params = [];

  if (role === 'registrar') {
    query += ' AND status = ?';
    params.push('pending_correction');
  } else if (role === 'supervisor') {
    query += ' AND status = ?';
    params.push('under_review');
  } else if (role === 'manager') {
    query += ' AND status = ?';
    params.push('pending_archive');
  } else if (role === 'material') {
    query += ' AND handler_role = ?';
    params.push('material');
  } else if (role === 'quality') {
    query += ' AND handler_role = ?';
    params.push('quality');
  } else if (role === 'production') {
    query += ' AND handler_role = ?';
    params.push('production');
  }

  if (filters.status) {
    query += ' AND status = ?';
    params.push(filters.status);
  }

  if (filters.search) {
    query += ' AND (complaint_no LIKE ? OR product_model LIKE ?)';
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }

  if (filters.batchNo) {
    query += ' AND batch_no = ?';
    params.push(filters.batchNo);
  }

  query += ' ORDER BY created_at DESC';

  const rows = db.prepare(query).all(...params);
  return rows.map(rowToComplaint);
}

function getComplaintById(id) {
  const row = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  return rowToComplaint(row);
}

function validateEvidence(complaint, phase) {
  const errors = [];

  if (phase === 'analysis' || phase === '8d_correction') {
    if (!complaint.complaintSource || complaint.complaintSource.trim() === '') {
      errors.push('客诉来源不能为空');
    }
    if (!complaint.problemDescription || complaint.problemDescription.trim() === '') {
      errors.push('问题描述不能为空');
    }
    if (!complaint.preliminaryAnalysis || complaint.preliminaryAnalysis.trim() === '') {
      errors.push('初步分析不能为空');
    }
  }

  if (phase === '8d_correction') {
    if (!complaint.d1Team || complaint.d1Team.trim() === '') errors.push('D1团队组成不能为空');
    if (!complaint.d2Problem || complaint.d2Problem.trim() === '') errors.push('D2问题描述不能为空');
    if (!complaint.d3Containment || complaint.d3Containment.trim() === '') errors.push('D3围堵措施不能为空');
    if (!complaint.d4RootCause || complaint.d4RootCause.trim() === '') errors.push('D4根本原因不能为空');
    if (!complaint.d5Corrective || complaint.d5Corrective.trim() === '') errors.push('D5纠正措施不能为空');
    if (!complaint.d6Verification || complaint.d6Verification.trim() === '') errors.push('D6效果验证不能为空');
    if (!complaint.d7Prevention || complaint.d7Prevention.trim() === '') errors.push('D7预防措施不能为空');
    if (!complaint.d8Closure || complaint.d8Closure.trim() === '') errors.push('D8闭环确认不能为空');
  }

  if (phase === 'recurrence_verification') {
    if (!complaint.verificationCycle || complaint.verificationCycle.trim() === '') {
      errors.push('验证周期不能为空');
    }
    if (!complaint.verificationResult || complaint.verificationResult.trim() === '') {
      errors.push('验证结果不能为空');
    }
    if (!complaint.verificationConclusion || complaint.verificationConclusion.trim() === '') {
      errors.push('验证结论不能为空');
    }
  }

  return errors;
}

function updateComplaint(id, data, user) {
  const existing = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  if (!existing) {
    throw new Error('客诉整改单不存在');
  }

  if (existing.version !== data.version) {
    throw new Error('状态冲突：该单据已被其他用户修改，请刷新后重试');
  }

  const errors = validateEvidence(data, existing.phase);
  if (errors.length > 0) {
    throw new Error('证据不完整：' + errors.join('；'));
  }

  const stmt = db.prepare(`
    UPDATE complaints SET
      complaint_source = ?, problem_description = ?, preliminary_analysis = ?,
      d1_team = ?, d2_problem = ?, d3_containment = ?, d4_root_cause = ?,
      d5_corrective = ?, d6_verification = ?, d7_prevention = ?, d8_closure = ?,
      verification_cycle = ?, verification_result = ?, verification_conclusion = ?,
      version = version + 1, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND version = ?
  `);

  const result = stmt.run(
    data.complaintSource || existing.complaint_source,
    data.problemDescription || existing.problem_description,
    data.preliminaryAnalysis || existing.preliminary_analysis,
    data.d1Team || existing.d1_team,
    data.d2Problem || existing.d2_problem,
    data.d3Containment || existing.d3_containment,
    data.d4RootCause || existing.d4_root_cause,
    data.d5Corrective || existing.d5_corrective,
    data.d6Verification || existing.d6_verification,
    data.d7Prevention || existing.d7_prevention,
    data.d8Closure || existing.d8_closure,
    data.verificationCycle || existing.verification_cycle,
    data.verificationResult || existing.verification_result,
    data.verificationConclusion || existing.verification_conclusion,
    id,
    data.version
  );

  if (result.changes === 0) {
    throw new Error('更新失败，版本号不匹配');
  }

  addAuditLog(id, user.name, user.role, '更新内容', existing.status, existing.status, data.remark || '更新了整改单内容');

  return getComplaintById(id);
}

function submitForReview(id, user) {
  const existing = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  if (!existing) throw new Error('客诉整改单不存在');
  if (existing.status !== 'pending_correction') throw new Error('当前状态不允许提交审核');

  const data = rowToComplaint(existing);
  const errors = validateEvidence(data, '8d_correction');
  if (errors.length > 0) {
    throw new Error('证据不完整：' + errors.join('；'));
  }

  const stmt = db.prepare(`
    UPDATE complaints SET
      status = 'under_review',
      phase = '8d_correction',
      current_handler = '李主管',
      handler_role = 'supervisor',
      version = version + 1,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = ?
  `);

  const result = stmt.run(id, 'pending_correction');
  if (result.changes === 0) throw new Error('提交失败');

  addAuditLog(id, user.name, user.role, '提交审核', 'pending_correction', 'under_review', '提交审核');

  return getComplaintById(id);
}

function approveComplaint(id, user, remark) {
  const existing = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  if (!existing) throw new Error('客诉整改单不存在');
  if (existing.status !== 'under_review') throw new Error('当前状态不允许审核通过');

  const data = rowToComplaint(existing);
  const errors = validateEvidence(data, '8d_correction');
  if (errors.length > 0) {
    throw new Error('证据不完整：' + errors.join('；'));
  }

  const stmt = db.prepare(`
    UPDATE complaints SET
      status = 'pending_archive',
      phase = 'recurrence_verification',
      current_handler = '王经理',
      handler_role = 'manager',
      version = version + 1,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = ?
  `);

  const result = stmt.run(id, 'under_review');
  if (result.changes === 0) throw new Error('审核失败');

  addAuditLog(id, user.name, user.role, '审核通过', 'under_review', 'pending_archive', remark || '审核通过');

  return getComplaintById(id);
}

function rejectComplaint(id, user, remark) {
  const existing = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  if (!existing) throw new Error('客诉整改单不存在');

  let newStatus, newHandler, newHandlerRole;
  if (existing.status === 'under_review') {
    newStatus = 'pending_correction';
    newHandler = '张登记';
    newHandlerRole = 'registrar';
  } else if (existing.status === 'pending_archive') {
    newStatus = 'under_review';
    newHandler = '李主管';
    newHandlerRole = 'supervisor';
  } else {
    throw new Error('当前状态不允许退回');
  }

  const stmt = db.prepare(`
    UPDATE complaints SET
      status = ?,
      current_handler = ?,
      handler_role = ?,
      version = version + 1,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = ?
  `);

  const result = stmt.run(newStatus, newHandler, newHandlerRole, id, existing.status);
  if (result.changes === 0) throw new Error('退回失败');

  addAuditLog(id, user.name, user.role, '退回补正', existing.status, newStatus, remark || '请补充完善后重新提交');

  return getComplaintById(id);
}

function archiveComplaint(id, user, remark) {
  const existing = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  if (!existing) throw new Error('客诉整改单不存在');
  if (existing.status !== 'pending_archive') throw new Error('当前状态不允许归档');

  const data = rowToComplaint(existing);
  const errors = validateEvidence(data, 'recurrence_verification');
  if (errors.length > 0) {
    throw new Error('证据不完整：' + errors.join('；'));
  }

  const stmt = db.prepare(`
    UPDATE complaints SET
      status = 'completed',
      phase = 'recurrence_verification',
      version = version + 1,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = ?
  `);

  const result = stmt.run(id, 'pending_archive');
  if (result.changes === 0) throw new Error('归档失败');

  addAuditLog(id, user.name, user.role, '归档办结', 'pending_archive', 'completed', remark || '整改有效，同意办结');

  return getComplaintById(id);
}

function addAuditLog(complaintId, operator, operatorRole, action, oldStatus, newStatus, remark) {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (complaint_id, operator, operator_role, action, old_status, new_status, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(complaintId, operator, operatorRole, action, oldStatus, newStatus, remark);
}

function getAuditLogs(complaintId) {
  const rows = db.prepare('SELECT * FROM audit_logs WHERE complaint_id = ? ORDER BY created_at DESC').all(complaintId);
  return rows.map(row => ({
    id: row.id,
    complaintId: row.complaint_id,
    operator: row.operator,
    operatorRole: row.operator_role,
    action: row.action,
    oldStatus: row.old_status,
    oldStatusName: row.old_status ? STATUS_MAP[row.old_status] : null,
    newStatus: row.new_status,
    newStatusName: row.new_status ? STATUS_MAP[row.new_status] : null,
    remark: row.remark,
    createdAt: row.created_at,
  }));
}

function batchImport(records, user) {
  const result = { success: 0, failed: 0, duplicates: 0, details: [] };
  const existingNos = new Set(
    db.prepare('SELECT complaint_no FROM complaints').all().map(r => r.complaint_no)
  );

  const insertStmt = db.prepare(`
    INSERT INTO complaints (
      complaint_no, product_model, complaint_type, status, phase,
      current_handler, handler_role, due_date, complaint_source,
      problem_description, preliminary_analysis, batch_no, source_type,
      original_text, difference, duplicate_blocked
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const auditStmt = db.prepare(`
    INSERT INTO audit_logs (complaint_id, operator, operator_role, action, old_status, new_status, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const ledgerStmt = db.prepare(`
    INSERT INTO ledger (batch_no, source_type, original_text, difference, duplicate_blocked, duplicate_reason, operator, operator_role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    records.forEach((record, index) => {
      const rowNum = index + 1;
      const complaintNo = record.complaintNo || `KS-IMPORT-${Date.now()}-${rowNum}`;
      const productModel = record.productModel || '';
      const batchNo = record.batchNo || `B-IMPORT-${rowNum}`;
      const sourceType = record.sourceType || '批量导入';
      const difference = record.difference || '';
      const originalText = record.originalText || JSON.stringify(record);

      if (existingNos.has(complaintNo)) {
        const duplicateReason = `客诉编号 ${complaintNo} 已存在，与历史记录重复`;
        result.duplicates++;
        result.details.push({
          row: rowNum,
          complaintNo,
          productModel,
          batchNo,
          sourceType,
          difference,
          duplicateReason,
          status: 'duplicate',
          message: duplicateReason,
        });
        ledgerStmt.run(batchNo, sourceType, originalText, difference, 1, duplicateReason, user.name, user.roleName || user.role);
        return;
      }

      if (!record.productModel || !record.complaintType) {
        const failedReason = '产品型号和客诉类型不能为空';
        result.failed++;
        result.details.push({
          row: rowNum,
          complaintNo,
          productModel,
          batchNo,
          sourceType,
          difference,
          duplicateReason: '',
          status: 'failed',
          message: failedReason,
        });
        ledgerStmt.run(batchNo, sourceType, originalText, difference, 0, failedReason, user.name, user.roleName || user.role);
        return;
      }

      try {
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 7);

        const info = insertStmt.run(
          complaintNo,
          productModel,
          record.complaintType,
          'pending_correction',
          'analysis',
          user.name,
          user.role,
          dueDate.toISOString(),
          record.complaintSource || '',
          record.problemDescription || '',
          record.preliminaryAnalysis || '',
          batchNo,
          sourceType,
          originalText,
          difference,
          0
        );

        ledgerStmt.run(batchNo, sourceType, originalText, difference, 0, '', user.name, user.roleName || user.role);

        try {
          auditStmt.run(
            info.lastInsertRowid,
            user.name,
            user.roleName || user.role,
            '批量导入创建',
            null,
            'pending_correction',
            `批量导入客诉${complaintNo}，来源${sourceType}${difference ? '，差异：' + difference : ''}`
          );
        } catch (_auditErr) {
          /* 单据内审计写入失败不影响主流程 */
        }

        existingNos.add(complaintNo);
        result.success++;
        result.details.push({
          row: rowNum,
          complaintNo,
          productModel,
          batchNo,
          sourceType,
          difference,
          duplicateReason: '',
          status: 'success',
          message: '导入成功',
        });
      } catch (err) {
        result.failed++;
        result.details.push({
          row: rowNum,
          complaintNo,
          productModel,
          batchNo,
          sourceType,
          difference,
          duplicateReason: '',
          status: 'failed',
          message: err.message,
        });
        ledgerStmt.run(batchNo, sourceType, originalText, difference, 0, err.message, user.name, user.roleName || user.role);
      }
    });
  });

  try {
    tx();
  } catch (err) {
    throw new Error('批量导入事务失败：' + err.message);
  }

  const summary = `成功${result.success}条，失败${result.failed}条，重复拦截${result.duplicates}条`;
  try {
    addAuditLog(null, user.name, user.roleName || user.role, '批量导入', null, null, summary);
  } catch (_err) {
    /* 汇总审计写入失败不影响结果返回 */
  }

  return result;
}

function getLedger() {
  const rows = db.prepare('SELECT * FROM ledger ORDER BY import_time DESC').all();
  return rows.map(row => ({
    id: row.id,
    batchNo: row.batch_no,
    sourceType: row.source_type,
    originalText: row.original_text,
    difference: row.difference,
    duplicateBlocked: row.duplicate_blocked === 1,
    duplicateReason: row.duplicate_reason || '',
    operator: row.operator || '',
    operatorRole: row.operator_role || '',
    importTime: row.import_time,
  }));
}

module.exports = {
  getComplaintsByRole,
  getComplaintById,
  updateComplaint,
  submitForReview,
  approveComplaint,
  rejectComplaint,
  archiveComplaint,
  getAuditLogs,
  batchImport,
  getLedger,
  addAuditLog,
  STATUS_MAP,
  PHASE_MAP,
};
