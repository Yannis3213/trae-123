import { Hono } from 'hono'
import { authMiddleware } from '../middleware/auth.js'
import * as complaintService from '../services/complaint.js'
import * as complaintRepo from '../repositories/complaint.js'
import { db } from '../db/index.js'
import { mkdirSync, writeFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import type { ComplaintFilters, CreateComplaintData, BatchOperationRequest } from '../types/index.js'

const complaints = new Hono()

const __dirname = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(__dirname, '../../..')
const uploadsDir = resolve(projectRoot, 'uploads')

complaints.get('/', authMiddleware, (c) => {
  const status = c.req.query('status') as ComplaintFilters['status']
  const stage = c.req.query('stage') as ComplaintFilters['stage']
  const overdue = c.req.query('overdue')
  const keyword = c.req.query('keyword')
  const startDate = c.req.query('startDate')
  const endDate = c.req.query('endDate')
  const page = parseInt(c.req.query('page') || '1', 10)
  const pageSize = parseInt(c.req.query('page_size') || '10', 10)

  const filters: ComplaintFilters = {}
  if (status) filters.status = status
  if (stage) filters.stage = stage
  if (overdue !== undefined) filters.overdue = overdue === 'true'
  if (keyword) filters.keyword = keyword
  if (startDate) filters.startDate = startDate
  if (endDate) filters.endDate = endDate

  const list = complaintService.getComplaints(filters)
  const total = list.length
  const items = list.slice((page - 1) * pageSize, page * pageSize)

  const enriched = items.map((complaint) => {
    const user = db.prepare('SELECT name, role FROM users WHERE id = ?').get(complaint.currentHandlerId) as any
    return {
      ...complaint,
      currentHandlerName: user?.name ?? '',
      currentHandlerRole: user?.role ?? 'customer_manager',
    }
  })

  return c.json({ items: enriched, total })
})

complaints.get('/:id', authMiddleware, (c) => {
  const id = c.req.param('id')
  const detail = complaintService.getComplaintDetail(id)
  if (!detail) {
    return c.json({ error: '投诉单不存在' }, 404)
  }
  return c.json(detail)
})

complaints.post('/', authMiddleware, (c) => {
  const user = c.get('user')
  return c.req.json().then((data: CreateComplaintData) => {
    const complaint = complaintService.createComplaint(data, user.id)
    return c.json(complaint, 201)
  })
})

complaints.patch('/:id/status', authMiddleware, async (c) => {
  const id = c.req.param('id')
  const user = c.get('user')
  const body = await c.req.json()
  const action = body.action as string

  try {
    let result
    switch (action) {
      case 'submit':
        result = complaintService.submitComplaint(id, user.id)
        break
      case 'approve':
        result = complaintService.approveToNextStage(id, user.id)
        break
      case 'complete':
        result = complaintService.completeComplaint(id, user.id)
        break
      default:
        return c.json({ error: `不支持的操作: ${action}` }, 400)
    }
    return c.json(result)
  } catch (err: any) {
    if (err.message.includes('数据已被修改')) {
      return c.json({ error: err.message }, 409)
    }
    return c.json({ error: err.message }, 400)
  }
})

complaints.post('/:id/correct', authMiddleware, async (c) => {
  const id = c.req.param('id')
  const user = c.get('user')
  const body = await c.req.json()

  try {
    const result = complaintService.correctComplaint(id, user.id, {
      complaintContent: body.complaintContent,
      customerPhone: body.customerPhone,
    })
    return c.json(result)
  } catch (err: any) {
    return c.json({ error: err.message }, 400)
  }
})

complaints.post('/:id/return', authMiddleware, async (c) => {
  const id = c.req.param('id')
  const user = c.get('user')
  const body = await c.req.json()

  try {
    const result = complaintService.returnComplaint(id, user.id, body.reason || '未提供退回原因')
    return c.json(result)
  } catch (err: any) {
    return c.json({ error: err.message }, 400)
  }
})

complaints.post('/:id/liability-determination', authMiddleware, async (c) => {
  const id = c.req.param('id')
  const user = c.get('user')
  const body = await c.req.json()

  try {
    const result = complaintService.updateLiabilityDetermination(id, user.id, {
      responsiblePerson: body.responsiblePerson,
      responsibilityResult: body.responsibilityResult,
      rectificationPlan: body.rectificationPlan,
    })
    return c.json(result)
  } catch (err: any) {
    if (err.message.includes('数据已被修改')) {
      return c.json({ error: err.message }, 409)
    }
    return c.json({ error: err.message }, 400)
  }
})

complaints.post('/:id/return-visit', authMiddleware, async (c) => {
  const id = c.req.param('id')
  const user = c.get('user')
  const body = await c.req.json()

  try {
    const result = complaintService.updateReturnVisit(id, user.id, {
      visitResult: body.visitResult,
      visitSatisfaction: body.visitSatisfaction,
    })
    return c.json(result)
  } catch (err: any) {
    if (err.message.includes('数据已被修改')) {
      return c.json({ error: err.message }, 409)
    }
    return c.json({ error: err.message }, 400)
  }
})

complaints.post('/:id/audit-notes', authMiddleware, async (c) => {
  const id = c.req.param('id')
  const user = c.get('user')
  const body = await c.req.json()

  try {
    const result = complaintService.addAuditNote(id, user.id, body.content || '')
    return c.json(result, 201)
  } catch (err: any) {
    return c.json({ error: err.message }, 400)
  }
})

complaints.post('/batch', authMiddleware, async (c) => {
  const user = c.get('user')
  const body = await c.req.json() as BatchOperationRequest

  try {
    const result = complaintService.batchOperation(body.ids, body.action, user.id, body.reason)
    return c.json(result)
  } catch (err: any) {
    return c.json({ error: err.message }, 400)
  }
})

complaints.post('/:id/attachments', authMiddleware, async (c) => {
  const id = c.req.param('id')
  const user = c.get('user')

  const complaint = complaintRepo.findById(id)
  if (!complaint) {
    return c.json({ error: '投诉单不存在' }, 404)
  }

  const formData = await c.req.parseBody()
  const file = formData['file']

  if (!file || !(file instanceof File)) {
    return c.json({ error: '请上传文件' }, 400)
  }

  mkdirSync(uploadsDir, { recursive: true })

  const fileName = file.name
  const buffer = Buffer.from(await file.arrayBuffer())
  const filePath = resolve(uploadsDir, `${id}-${Date.now()}-${fileName}`)
  writeFileSync(filePath, buffer)

  const attachment = complaintRepo.createAttachment({
    complaintId: id,
    fileName,
    fileSize: file.size,
    fileType: file.type || 'application/octet-stream',
    filePath,
    uploadedBy: user.id,
  })

  return c.json(attachment, 201)
})

const attachments = new Hono()

attachments.delete('/:id', authMiddleware, (c) => {
  const id = c.req.param('id')
  const attachment = complaintRepo.findAttachmentById(id)
  if (!attachment) {
    return c.json({ error: '附件不存在' }, 404)
  }

  complaintRepo.deleteAttachment(id)
  return c.json({ ok: true })
})

export { complaints, attachments }
