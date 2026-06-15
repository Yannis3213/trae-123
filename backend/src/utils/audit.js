import { getDb } from '../db/schema.js';

export function logAudit(claimId, user, action, module, oldValue, newValue, batchNo = null, ip = null) {
  const db = getDb();
  return db.prepare(`
    INSERT INTO audit_logs (claim_id, user_id, user_name, action, module, old_value, new_value, ip, batch_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    claimId,
    user?.id || null,
    user?.name || '系统',
    action,
    module,
    oldValue ? JSON.stringify(oldValue) : null,
    newValue ? JSON.stringify(newValue) : null,
    ip,
    batchNo
  );
}

export function addProcessingRecord(params) {
  const db = getDb();
  const {
    claim_id, module, handler_id, handler_name, handler_role,
    action, from_status, to_status, opinion, remark,
    correction_reason, return_reason, has_evidence, evidence_missing, version
  } = params;

  return db.prepare(`
    INSERT INTO processing_records (
      claim_id, module, handler_id, handler_name, handler_role,
      action, from_status, to_status, opinion, remark,
      correction_reason, return_reason, has_evidence, evidence_missing, version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    claim_id, module, handler_id, handler_name, handler_role,
    action, from_status, to_status, opinion, remark,
    correction_reason, return_reason, has_evidence ? 1 : 0,
    evidence_missing ? JSON.stringify(evidence_missing) : null,
    version
  );
}

export function addExceptionRecord(claimId, exceptionType, exceptionReason, detectedBy) {
  const db = getDb();
  return db.prepare(`
    INSERT INTO exception_records (claim_id, exception_type, exception_reason, detected_by)
    VALUES (?, ?, ?, ?)
  `).run(claimId, exceptionType, exceptionReason, detectedBy);
}

export function updateClaimStatus(claimId, newStatus, newModule, newHandler, previousHandler, previousOpinion, previousRemark, exceptionReason, exceptionType) {
  const db = getDb();
  const oldClaim = db.prepare('SELECT * FROM policy_claims WHERE id = ?').get(claimId);

  const updates = [];
  const params = [];

  if (newStatus) { updates.push('status = ?'); params.push(newStatus); }
  if (newModule) { updates.push('current_module = ?'); params.push(newModule); }
  if (newHandler !== undefined) { updates.push('current_handler = ?'); params.push(newHandler); }
  if (previousHandler !== undefined) { updates.push('previous_handler = ?'); params.push(previousHandler); }
  if (previousOpinion !== undefined) { updates.push('previous_opinion = ?'); params.push(previousOpinion); }
  if (previousRemark !== undefined) { updates.push('previous_remark = ?'); params.push(previousRemark); }
  if (exceptionReason !== undefined) { updates.push('exception_reason = ?'); params.push(exceptionReason); }
  if (exceptionType !== undefined) { updates.push('exception_type = ?'); params.push(exceptionType); }

  updates.push('version = version + 1');
  updates.push('updated_at = CURRENT_TIMESTAMP');
  params.push(claimId);

  const stmt = db.prepare(`
    UPDATE policy_claims SET ${updates.join(', ')} WHERE id = ?
  `);
  stmt.run(...params);

  return db.prepare('SELECT * FROM policy_claims WHERE id = ?').get(claimId);
}

export function getClaimDetail(claimId) {
  const db = getDb();
  const claim = db.prepare(`
    SELECT pc.*,
           u.name as handler_name,
           u2.name as previous_handler_name,
           b.batch_no,
           b.filename as batch_filename,
           b.source as batch_source
    FROM policy_claims pc
    LEFT JOIN users u ON pc.current_handler = u.id
    LEFT JOIN users u2 ON pc.previous_handler = u2.id
    LEFT JOIN import_batches b ON pc.batch_id = b.id
    WHERE pc.id = ?
  `).get(claimId);

  if (!claim) return null;

  const attachments = db.prepare(`
    SELECT a.*, u.name as uploaded_by_name
    FROM attachments a
    LEFT JOIN users u ON a.uploaded_by = u.id
    WHERE a.claim_id = ?
    ORDER BY a.uploaded_at DESC
  `).all(claimId);

  const processingRecords = db.prepare(`
    SELECT * FROM processing_records
    WHERE claim_id = ?
    ORDER BY created_at DESC
  `).all(claimId);

  const auditLogs = db.prepare(`
    SELECT * FROM audit_logs
    WHERE claim_id = ?
    ORDER BY created_at DESC
  `).all(claimId);

  const exceptions = db.prepare(`
    SELECT e.*, u.name as detected_by_name, u2.name as resolved_by_name
    FROM exception_records e
    LEFT JOIN users u ON e.detected_by = u.id
    LEFT JOIN users u2 ON e.resolved_by = u2.id
    WHERE e.claim_id = ?
    ORDER BY e.detected_at DESC
  `).all(claimId);

  return {
    ...claim,
    attachments,
    processingRecords,
    auditLogs,
    exceptions
  };
}
