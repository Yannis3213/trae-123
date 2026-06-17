import { db } from '../db/index.js'
import type { Complaint, ComplaintFilters, Attachment, ProcessRecord, AuditNote, CreateComplaintData, CreateAttachmentData, CreateProcessRecordData, CreateAuditNoteRecordData, UpdateLiabilityDeterminationData, UpdateReturnVisitData } from '../types/index.js'
import { v4 as uuid } from 'uuid'

function mapComplaint(row: any): Complaint {
  return {
    id: row.id,
    complaintNo: row.complaint_no,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    complaintContent: row.complaint_content,
    stage: row.stage,
    status: row.status,
    currentHandlerId: row.current_handler_id,
    overdue: !!row.overdue,
    version: row.version,
    exceptionReason: row.exception_reason,
    responsiblePerson: row.responsible_person,
    responsibilityResult: row.responsibility_result,
    rectificationPlan: row.rectification_plan,
    visitResult: row.visit_result,
    visitSatisfaction: row.visit_satisfaction,
    auditRemark: row.audit_remark,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function findAll(filters?: ComplaintFilters): Complaint[] {
  let sql = 'SELECT * FROM complaints WHERE 1=1'
  const params: any[] = []

  if (filters) {
    if (filters.status) {
      sql += ' AND status = ?'
      params.push(filters.status)
    }
    if (filters.stage) {
      sql += ' AND stage = ?'
      params.push(filters.stage)
    }
    if (filters.overdue !== undefined) {
      sql += ' AND overdue = ?'
      params.push(filters.overdue ? 1 : 0)
    }
    if (filters.currentHandlerId) {
      sql += ' AND current_handler_id = ?'
      params.push(filters.currentHandlerId)
    }
    if (filters.keyword) {
      sql += ' AND (customer_name LIKE ? OR complaint_no LIKE ? OR complaint_content LIKE ?)'
      const kw = `%${filters.keyword}%`
      params.push(kw, kw, kw)
    }
    if (filters.startDate) {
      sql += ' AND created_at >= ?'
      params.push(filters.startDate)
    }
    if (filters.endDate) {
      sql += ' AND created_at <= ?'
      params.push(filters.endDate)
    }
  }

  sql += ' ORDER BY created_at DESC'

  const rows = db.prepare(sql).all(...params) as any[]
  return rows.map(mapComplaint)
}

export function findById(id: string): Complaint | undefined {
  const row = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as any
  if (!row) return undefined
  return mapComplaint(row)
}

export function create(data: CreateComplaintData & { currentHandlerId: string }): Complaint {
  const id = uuid()
  const complaintNo = `TS-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9999)).padStart(4, '0')}`
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.prepare(`
    INSERT INTO complaints (id, complaint_no, customer_name, customer_phone, complaint_content, stage, status, current_handler_id, overdue, version, exception_reason, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'complaint_acceptance', 'pending_submit', ?, 0, 1, NULL, ?, ?)
  `).run(id, complaintNo, data.customerName, data.customerPhone, data.complaintContent, data.currentHandlerId, now, now)

  return findById(id)!
}

export function updateStatus(id: string, data: { stage?: string; status?: string; overdue?: boolean; exceptionReason?: string | null; currentHandlerId?: string }, version: number): Complaint | null {
  const complaint = findById(id)
  if (!complaint) return null
  if (complaint.version !== version) return null

  const sets: string[] = []
  const params: any[] = []

  if (data.stage !== undefined) {
    sets.push('stage = ?')
    params.push(data.stage)
  }
  if (data.status !== undefined) {
    sets.push('status = ?')
    params.push(data.status)
  }
  if (data.overdue !== undefined) {
    sets.push('overdue = ?')
    params.push(data.overdue ? 1 : 0)
  }
  if (data.exceptionReason !== undefined) {
    sets.push('exception_reason = ?')
    params.push(data.exceptionReason)
  }
  if (data.currentHandlerId !== undefined) {
    sets.push('current_handler_id = ?')
    params.push(data.currentHandlerId)
  }

  sets.push('version = version + 1')
  sets.push("updated_at = datetime('now')")

  params.push(id)
  params.push(version)

  const result = db.prepare(`
    UPDATE complaints SET ${sets.join(', ')} WHERE id = ? AND version = ?
  `).run(...params)

  if (result.changes === 0) return null

  return findById(id) ?? null
}

export function findAttachments(complaintId: string): Attachment[] {
  const rows = db.prepare('SELECT * FROM attachments WHERE complaint_id = ? ORDER BY uploaded_at DESC').all(complaintId) as any[]
  return rows.map((row: any) => ({
    id: row.id,
    complaintId: row.complaint_id,
    fileName: row.file_name,
    fileSize: row.file_size,
    fileType: row.file_type,
    filePath: row.file_path,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
  }))
}

export function createAttachment(data: CreateAttachmentData): Attachment {
  const id = uuid()
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.prepare(`
    INSERT INTO attachments (id, complaint_id, file_name, file_size, file_type, file_path, uploaded_by, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, data.complaintId, data.fileName, data.fileSize, data.fileType, data.filePath, data.uploadedBy, now)

  const row = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as any
  return {
    id: row.id,
    complaintId: row.complaint_id,
    fileName: row.file_name,
    fileSize: row.file_size,
    fileType: row.file_type,
    filePath: row.file_path,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
  }
}

export function deleteAttachment(id: string): boolean {
  const result = db.prepare('DELETE FROM attachments WHERE id = ?').run(id)
  return result.changes > 0
}

export function findAttachmentById(id: string): Attachment | undefined {
  const row = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as any
  if (!row) return undefined
  return {
    id: row.id,
    complaintId: row.complaint_id,
    fileName: row.file_name,
    fileSize: row.file_size,
    fileType: row.file_type,
    filePath: row.file_path,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at,
  }
}

export function findProcessRecords(complaintId: string): ProcessRecord[] {
  const rows = db.prepare(`
    SELECT pr.*, u.name as operator_name, u.role as operator_role
    FROM process_records pr
    JOIN users u ON pr.operator_id = u.id
    WHERE pr.complaint_id = ?
    ORDER BY pr.created_at ASC
  `).all(complaintId) as any[]
  return rows.map((row: any) => ({
    id: row.id,
    complaintId: row.complaint_id,
    operatorId: row.operator_id,
    operatorName: row.operator_name,
    operatorRole: row.operator_role,
    action: row.action,
    fromStage: row.from_stage,
    toStage: row.to_stage,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    comment: row.comment,
    createdAt: row.created_at,
  }))
}

export function createProcessRecord(data: CreateProcessRecordData): ProcessRecord {
  const id = uuid()
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.prepare(`
    INSERT INTO process_records (id, complaint_id, operator_id, action, from_stage, to_stage, from_status, to_status, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, data.complaintId, data.operatorId, data.action, data.fromStage ?? null, data.toStage ?? null, data.fromStatus ?? null, data.toStatus ?? null, data.comment ?? null, now)

  const row = db.prepare(`
    SELECT pr.*, u.name as operator_name, u.role as operator_role
    FROM process_records pr
    JOIN users u ON pr.operator_id = u.id
    WHERE pr.id = ?
  `).get(id) as any

  return {
    id: row.id,
    complaintId: row.complaint_id,
    operatorId: row.operator_id,
    operatorName: row.operator_name,
    operatorRole: row.operator_role,
    action: row.action,
    fromStage: row.from_stage,
    toStage: row.to_stage,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    comment: row.comment,
    createdAt: row.created_at,
  }
}

export function findAuditNotes(complaintId: string): AuditNote[] {
  const rows = db.prepare(`
    SELECT an.*, u.name as author_name, u.role as author_role
    FROM audit_notes an
    JOIN users u ON an.author_id = u.id
    WHERE an.complaint_id = ?
    ORDER BY an.created_at ASC
  `).all(complaintId) as any[]
  return rows.map((row: any) => ({
    id: row.id,
    complaintId: row.complaint_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorRole: row.author_role,
    content: row.content,
    createdAt: row.created_at,
  }))
}

export function createAuditNote(data: CreateAuditNoteRecordData): AuditNote {
  const id = uuid()
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.prepare(`
    INSERT INTO audit_notes (id, complaint_id, author_id, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, data.complaintId, data.authorId, data.content, now)

  const row = db.prepare(`
    SELECT an.*, u.name as author_name, u.role as author_role
    FROM audit_notes an
    JOIN users u ON an.author_id = u.id
    WHERE an.id = ?
  `).get(id) as any

  return {
    id: row.id,
    complaintId: row.complaint_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorRole: row.author_role,
    content: row.content,
    createdAt: row.created_at,
  }
}

export function updateLiabilityDetermination(id: string, data: UpdateLiabilityDeterminationData, version: number): Complaint | null {
  const complaint = findById(id)
  if (!complaint) return null
  if (complaint.version !== version) return null

  const result = db.prepare(`
    UPDATE complaints SET
      responsible_person = ?,
      responsibility_result = ?,
      rectification_plan = ?,
      version = version + 1,
      updated_at = datetime('now')
    WHERE id = ? AND version = ?
  `).run(data.responsiblePerson, data.responsibilityResult, data.rectificationPlan, id, version)

  if (result.changes === 0) return null

  return findById(id) ?? null
}

export function updateReturnVisit(id: string, data: UpdateReturnVisitData, version: number): Complaint | null {
  const complaint = findById(id)
  if (!complaint) return null
  if (complaint.version !== version) return null

  const result = db.prepare(`
    UPDATE complaints SET
      visit_result = ?,
      visit_satisfaction = ?,
      version = version + 1,
      updated_at = datetime('now')
    WHERE id = ? AND version = ?
  `).run(data.visitResult, data.visitSatisfaction, id, version)

  if (result.changes === 0) return null

  return findById(id) ?? null
}
