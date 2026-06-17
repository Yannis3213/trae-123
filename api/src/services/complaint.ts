import { db } from '../db/index.js'
import * as complaintRepo from '../repositories/complaint.js'
import type { Complaint, ComplaintDetail, ComplaintFilters, CreateComplaintData, User, UserRole, UpdateLiabilityDeterminationData, UpdateReturnVisitData } from '../types/index.js'

function toDetail(complaint: Complaint): ComplaintDetail {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(complaint.currentHandlerId) as any
  return {
    ...complaint,
    currentHandlerName: user?.name ?? '',
    currentHandlerRole: user?.role ?? 'customer_manager',
    attachments: complaintRepo.findAttachments(complaint.id),
    processRecords: complaintRepo.findProcessRecords(complaint.id),
    auditNotes: complaintRepo.findAuditNotes(complaint.id),
  }
}

export function getComplaints(filters?: ComplaintFilters): Complaint[] {
  return complaintRepo.findAll(filters)
}

export function getComplaintDetail(id: string): ComplaintDetail | null {
  const complaint = complaintRepo.findById(id)
  if (!complaint) return null
  return toDetail(complaint)
}

export function createComplaint(data: CreateComplaintData, userId: string): Complaint {
  const complaint = complaintRepo.create({
    ...data,
    currentHandlerId: userId,
  })

  complaintRepo.createProcessRecord({
    complaintId: complaint.id,
    operatorId: userId,
    action: 'create',
    fromStage: null,
    toStage: 'complaint_acceptance',
    fromStatus: null,
    toStatus: 'pending_submit',
    comment: '创建投诉单',
  })

  return complaint
}

export function submitComplaint(id: string, userId: string): ComplaintDetail {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')
  if (complaint.status !== 'pending_submit' && complaint.status !== 'returned') {
    throw new Error('当前状态不允许提交')
  }
  if (complaint.currentHandlerId !== userId) {
    throw new Error('仅当前处理人可提交')
  }

  const attachments = complaintRepo.findAttachments(id)
  if (attachments.length === 0) {
    const updated = complaintRepo.updateStatus(id, {
      exceptionReason: '投诉受理阶段缺少附件材料',
    }, complaint.version)
    if (!updated) throw new Error('提交失败，数据已被修改，请刷新后重试')
    throw new Error('投诉受理阶段缺少附件材料，请先上传附件')
  }

  const fromStatus = complaint.status
  const toStatus: 'resubmitted' | 'submitted' = fromStatus === 'returned' ? 'resubmitted' : 'submitted'

  let newHandlerId = userId
  if (fromStatus === 'returned') {
    if (complaint.stage === 'liability_determination') {
      const rec = db.prepare(`
        SELECT operator_id FROM process_records
        WHERE complaint_id = ? AND action = 'approve' AND to_stage = 'liability_determination'
        ORDER BY created_at DESC LIMIT 1
      `).get(id) as any
      if (rec) newHandlerId = rec.operator_id
    } else if (complaint.stage === 'return_visit_closure') {
      const rec = db.prepare(`
        SELECT operator_id FROM process_records
        WHERE complaint_id = ? AND action = 'approve' AND to_stage = 'return_visit_closure'
        ORDER BY created_at DESC LIMIT 1
      `).get(id) as any
      if (rec) newHandlerId = rec.operator_id
    }
  }

  const updated = complaintRepo.updateStatus(id, {
    status: toStatus,
    exceptionReason: null,
    currentHandlerId: newHandlerId,
  }, complaint.version)

  if (!updated) throw new Error('提交失败，数据已被修改，请刷新后重试')

  complaintRepo.createProcessRecord({
    complaintId: id,
    operatorId: userId,
    action: 'submit',
    fromStage: complaint.stage,
    toStage: complaint.stage,
    fromStatus,
    toStatus,
    comment: fromStatus === 'returned' ? '重新提交审核' : '提交审核',
  })

  return toDetail(updated)
}

export function returnComplaint(id: string, userId: string, reason: string): ComplaintDetail {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any
  if (!user) throw new Error('用户不存在')

  if (complaint.stage === 'complaint_acceptance') {
    if (user.role !== 'operations_supervisor') {
      throw new Error('仅运营主管可退回投诉受理阶段')
    }
  } else if (complaint.stage === 'liability_determination') {
    if (user.role !== 'operations_supervisor' && user.role !== 'branch_manager') {
      throw new Error('仅运营主管或支行行长可退回责任认定阶段')
    }
  } else if (complaint.stage === 'return_visit_closure') {
    if (user.role !== 'branch_manager') {
      throw new Error('仅支行行长可退回回访销项阶段')
    }
  }

  if (complaint.status !== 'submitted' && complaint.status !== 'resubmitted') {
    throw new Error('仅已提交或重新提交的投诉单可退回')
  }

  const creatorId = db.prepare("SELECT operator_id FROM process_records WHERE complaint_id = ? AND action = 'create' ORDER BY created_at ASC LIMIT 1").get(id)?.operator_id ?? complaint.currentHandlerId

  const fromStatus = complaint.status
  const updated = complaintRepo.updateStatus(id, {
    status: 'returned',
    currentHandlerId: creatorId,
  }, complaint.version)

  if (!updated) throw new Error('退回失败，数据已被修改，请刷新后重试')

  complaintRepo.createProcessRecord({
    complaintId: id,
    operatorId: userId,
    action: 'return',
    fromStage: complaint.stage,
    toStage: complaint.stage,
    fromStatus,
    toStatus: 'returned',
    comment: reason,
  })

  return toDetail(updated)
}

export function correctComplaint(id: string, userId: string, data: { complaintContent?: string; customerPhone?: string }): ComplaintDetail {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')

  if (complaint.status !== 'returned' && complaint.status !== 'pending_submit') {
    throw new Error('当前状态不允许补正')
  }
  if (complaint.currentHandlerId !== userId) {
    throw new Error('仅当前处理人可补正')
  }

  const sets: string[] = []
  const params: any[] = []

  if (data.complaintContent !== undefined) {
    sets.push('complaint_content = ?')
    params.push(data.complaintContent)
  }
  if (data.customerPhone !== undefined) {
    sets.push('customer_phone = ?')
    params.push(data.customerPhone)
  }

  if (sets.length > 0) {
    sets.push('version = version + 1')
    sets.push("updated_at = datetime('now')")
    params.push(id)
    db.prepare(`UPDATE complaints SET ${sets.join(', ')} WHERE id = ?`).run(...params)
  }

  const updated = complaintRepo.findById(id)!

  complaintRepo.createProcessRecord({
    complaintId: id,
    operatorId: userId,
    action: 'correct',
    fromStage: complaint.stage,
    toStage: complaint.stage,
    fromStatus: complaint.status,
    toStatus: complaint.status,
    comment: '补正投诉单信息',
  })

  return toDetail(updated)
}

export function resubmitComplaint(id: string, userId: string): ComplaintDetail {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')

  if (complaint.status !== 'returned') {
    throw new Error('仅已退回的投诉单可重新提交')
  }
  if (complaint.currentHandlerId !== userId) {
    throw new Error('仅当前处理人可重新提交')
  }

  const attachments = complaintRepo.findAttachments(id)
  if (attachments.length === 0) {
    throw new Error('缺少附件材料，请先上传附件后再重新提交')
  }

  const updated = complaintRepo.updateStatus(id, {
    status: 'resubmitted',
    exceptionReason: null,
  }, complaint.version)

  if (!updated) throw new Error('重新提交失败，数据已被修改，请刷新后重试')

  complaintRepo.createProcessRecord({
    complaintId: id,
    operatorId: userId,
    action: 'resubmit',
    fromStage: complaint.stage,
    toStage: complaint.stage,
    fromStatus: 'returned',
    toStatus: 'resubmitted',
    comment: '重新提交投诉单',
  })

  return toDetail(updated)
}

export function approveToNextStage(id: string, userId: string): ComplaintDetail {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')

  if (complaint.status !== 'submitted' && complaint.status !== 'resubmitted') {
    throw new Error('仅已提交或重新提交的投诉单可推进')
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any

  if (complaint.stage === 'complaint_acceptance') {
    if (user.role !== 'operations_supervisor') {
      throw new Error('仅运营主管可审核通过投诉受理阶段')
    }
    const updated = complaintRepo.updateStatus(id, {
      stage: 'liability_determination',
      currentHandlerId: userId,
    }, complaint.version)
    if (!updated) throw new Error('推进失败，数据已被修改，请刷新后重试')

    complaintRepo.createProcessRecord({
      complaintId: id,
      operatorId: userId,
      action: 'approve',
      fromStage: 'complaint_acceptance',
      toStage: 'liability_determination',
      fromStatus: complaint.status,
      toStatus: complaint.status,
      comment: '审核通过，进入责任认定阶段',
    })

    return toDetail(updated)
  }

  if (complaint.stage === 'liability_determination') {
    if (user.role !== 'branch_manager') {
      throw new Error('仅支行行长可复核责任认定阶段')
    }
    if (!complaint.responsiblePerson || !complaint.responsibilityResult || !complaint.rectificationPlan) {
      throw new Error('请先填写责任认定信息')
    }
    const updated = complaintRepo.updateStatus(id, {
      stage: 'return_visit_closure',
      currentHandlerId: userId,
    }, complaint.version)
    if (!updated) throw new Error('推进失败，数据已被修改，请刷新后重试')

    complaintRepo.createProcessRecord({
      complaintId: id,
      operatorId: userId,
      action: 'approve',
      fromStage: 'liability_determination',
      toStage: 'return_visit_closure',
      fromStatus: complaint.status,
      toStatus: complaint.status,
      comment: '审核通过，进入回访销项',
    })

    return toDetail(updated)
  }

  throw new Error('回访销项阶段不可推进，请使用销项完成操作')
}

export function updateLiabilityDetermination(id: string, userId: string, data: UpdateLiabilityDeterminationData): ComplaintDetail {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')

  if (complaint.stage !== 'liability_determination') {
    throw new Error('仅责任认定阶段可填写责任认定信息')
  }
  if (complaint.status !== 'submitted' && complaint.status !== 'resubmitted') {
    throw new Error('仅已提交或重新提交的投诉单可填写责任认定信息')
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any
  if (user.role !== 'operations_supervisor') {
    throw new Error('仅运营主管可填写责任认定信息')
  }
  if (complaint.currentHandlerId !== userId) {
    throw new Error('仅当前处理人可填写责任认定信息')
  }

  const updated = complaintRepo.updateLiabilityDetermination(id, data, complaint.version)
  if (!updated) throw new Error('填写失败，数据已被修改，请刷新后重试')

  complaintRepo.createProcessRecord({
    complaintId: id,
    operatorId: userId,
    action: 'update_liability',
    fromStage: complaint.stage,
    toStage: complaint.stage,
    fromStatus: complaint.status,
    toStatus: complaint.status,
    comment: '填写了责任认定信息',
  })

  return toDetail(updated)
}

export function updateReturnVisit(id: string, userId: string, data: UpdateReturnVisitData): ComplaintDetail {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')

  if (complaint.stage !== 'return_visit_closure') {
    throw new Error('仅回访销项阶段可填写回访信息')
  }
  if (complaint.status !== 'submitted' && complaint.status !== 'resubmitted') {
    throw new Error('仅已提交或重新提交的投诉单可填写回访信息')
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any
  if (user.role !== 'branch_manager') {
    throw new Error('仅支行行长可填写回访信息')
  }
  if (complaint.currentHandlerId !== userId) {
    throw new Error('仅当前处理人可填写回访信息')
  }

  const updated = complaintRepo.updateReturnVisit(id, data, complaint.version)
  if (!updated) throw new Error('填写失败，数据已被修改，请刷新后重试')

  complaintRepo.createProcessRecord({
    complaintId: id,
    operatorId: userId,
    action: 'update_return_visit',
    fromStage: complaint.stage,
    toStage: complaint.stage,
    fromStatus: complaint.status,
    toStatus: complaint.status,
    comment: '填写了回访信息',
  })

  return toDetail(updated)
}

export function addAuditNote(id: string, userId: string, content: string) {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')

  return complaintRepo.createAuditNote({
    complaintId: id,
    authorId: userId,
    content,
  })
}

export function completeComplaint(id: string, userId: string): ComplaintDetail {
  const complaint = complaintRepo.findById(id)
  if (!complaint) throw new Error('投诉单不存在')

  if (complaint.stage !== 'return_visit_closure') {
    throw new Error('仅回访销项阶段可完成销项')
  }
  if (complaint.status !== 'submitted' && complaint.status !== 'resubmitted') {
    throw new Error('仅已提交或重新提交的投诉单可完成销项')
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any
  if (user.role !== 'branch_manager') {
    throw new Error('仅支行行长可完成销项')
  }
  if (complaint.currentHandlerId !== userId) {
    throw new Error('仅当前处理人可完成销项')
  }
  if (!complaint.visitResult || !complaint.visitSatisfaction) {
    throw new Error('请先填写回访信息')
  }

  const updated = complaintRepo.updateStatus(id, {
    status: 'completed',
    overdue: false,
  }, complaint.version)

  if (!updated) throw new Error('销项失败，数据已被修改，请刷新后重试')

  complaintRepo.createProcessRecord({
    complaintId: id,
    operatorId: userId,
    action: 'complete',
    fromStage: 'return_visit_closure',
    toStage: 'return_visit_closure',
    fromStatus: complaint.status,
    toStatus: 'completed',
    comment: '回访销项完成',
  })

  return toDetail(updated)
}

export function batchOperation(ids: string[], action: 'submit' | 'return' | 'correct', userId: string, reason?: string): { success: string[]; failed: { id: string; error: string }[] } {
  const success: string[] = []
  const failed: { id: string; error: string }[] = []

  for (const id of ids) {
    try {
      switch (action) {
        case 'submit':
          submitComplaint(id, userId)
          break
        case 'return':
          if (!reason) throw new Error('退回需要提供原因')
          returnComplaint(id, userId, reason)
          break
        case 'correct':
          correctComplaint(id, userId, {})
          break
        default:
          throw new Error(`不支持的操作: ${action}`)
      }
      success.push(id)
    } catch (err: any) {
      failed.push({ id, error: err.message })
    }
  }

  return { success, failed }
}
