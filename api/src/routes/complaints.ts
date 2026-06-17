import { FastifyInstance } from 'fastify';
import db from '../db.js';
import { authMiddleware, requireRoles } from '../middleware/auth.js';

function generateComplaintNo() {
  const now = new Date();
  const dateStr = now.getFullYear().toString().slice(2) +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(Math.random() * 9000) + 1000);
  return `TS${dateStr}${seq}`;
}

function createNotification(userId: number, title: string, content: string, type: string, complaintId?: number) {
  db.prepare(
    `INSERT INTO notifications (user_id, title, content, type, related_complaint_id) VALUES (?, ?, ?, ?, ?)`
  ).run(userId, title, content, type, complaintId ?? null);
}

function createProcessingRecord(complaintId: number, actionType: string, operatorId: number, remark?: string) {
  db.prepare(
    `INSERT INTO processing_records (complaint_id, action_type, operator_id, remark) VALUES (?, ?, ?, ?)`
  ).run(complaintId, actionType, operatorId, remark || null);
}

export default async function complaintRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.get('/', async (request) => {
    const { status, search, page = '1', pageSize = '20' } = request.query as any;
    const user = request.user;
    const pageNum = Math.max(1, parseInt(page));
    const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize)));
    const offset = (pageNum - 1) * pageSizeNum;

    let whereClause = '1=1';
    const params: any[] = [];

    if (status) {
      whereClause += ' AND c.status = ?';
      params.push(status);
    }

    if (search) {
      whereClause += ' AND (c.complaint_no LIKE ? OR c.tourist_name LIKE ? OR c.scenic_spot LIKE ? OR c.complaint_content LIKE ?)';
      const keyword = `%${search}%`;
      params.push(keyword, keyword, keyword, keyword);
    }

    if (user.role === 'ticket_staff') {
      whereClause += ' AND c.created_by = ?';
      params.push(user.id);
    } else if (user.role === 'dispatcher') {
      whereClause += ' AND (c.assigned_to = ? OR c.status = ?)';
      params.push(user.id, 'pending_verify');
    }

    const countRow = db.prepare(`SELECT COUNT(*) as total FROM complaints c WHERE ${whereClause}`).get(...params) as any;
    const total = countRow.total;

    const rows = db.prepare(
      `SELECT c.*, u.display_name as assigned_name, cb.display_name as creator_name
       FROM complaints c
       LEFT JOIN users u ON c.assigned_to = u.id
       LEFT JOIN users cb ON c.created_by = cb.id
       WHERE ${whereClause}
       ORDER BY c.created_at DESC
       LIMIT ? OFFSET ?`
    ).all(...params, pageSizeNum, offset) as any[];

    const complaintIds = rows.map((r: any) => r.id);
    let exceptionReasonsMap: Record<number, string[]> = {};

    if (complaintIds.length > 0) {
      const placeholders = complaintIds.map(() => '?').join(',');
      const exceptionReasons = db.prepare(
        `SELECT complaint_id, reason_type FROM exception_reasons WHERE complaint_id IN (${placeholders})`
      ).all(...complaintIds) as any[];

      for (const er of exceptionReasons) {
        if (!exceptionReasonsMap[er.complaint_id]) {
          exceptionReasonsMap[er.complaint_id] = [];
        }
        if (!exceptionReasonsMap[er.complaint_id].includes(er.reason_type)) {
          exceptionReasonsMap[er.complaint_id].push(er.reason_type);
        }
      }
    }

    const data = rows.map((row: any) => ({
      ...row,
      exception_reasons: exceptionReasonsMap[row.id] || [],
    }));

    return { data, total, page: pageNum, pageSize: pageSizeNum };
  });

  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const complaint = db.prepare(
      `SELECT c.*, u.display_name as assigned_name, cb.display_name as creator_name
       FROM complaints c
       LEFT JOIN users u ON c.assigned_to = u.id
       LEFT JOIN users cb ON c.created_by = cb.id
       WHERE c.id = ?`
    ).get(id) as any;

    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }

    const processingRecords = db.prepare(
      'SELECT pr.*, u.display_name as operator_name FROM processing_records pr LEFT JOIN users u ON pr.operator_id = u.id WHERE pr.complaint_id = ? ORDER BY pr.created_at'
    ).all(id) as any[];

    const attachments = db.prepare(
      'SELECT a.*, u.display_name as uploader_name FROM attachments a LEFT JOIN users u ON a.uploaded_by = u.id WHERE a.complaint_id = ? ORDER BY a.created_at'
    ).all(id) as any[];

    const auditNotes = db.prepare(
      'SELECT an.*, u.display_name as author_name FROM audit_notes an LEFT JOIN users u ON an.author_id = u.id WHERE an.complaint_id = ? ORDER BY an.created_at'
    ).all(id) as any[];

    const exceptionReasons = db.prepare(
      'SELECT * FROM exception_reasons WHERE complaint_id = ? ORDER BY created_at'
    ).all(id) as any[];

    const uniqueExceptionReasons = [...new Set(exceptionReasons.map((e: any) => e.reason_type))];

    return {
      ...complaint,
      processing_records: processingRecords.map((pr: any) => ({
        id: pr.id,
        action_type: pr.action_type,
        operator_name: pr.operator_name,
        remark: pr.remark,
        created_at: pr.created_at,
      })),
      attachments: attachments.map((a: any) => ({
        id: a.id,
        filename: a.original_name || a.filename,
        size: a.file_size,
        uploader_name: a.uploader_name,
        url: `/api/attachments/${a.id}/download`,
      })),
      audit_notes: auditNotes.map((an: any) => ({
        id: an.id,
        author_name: an.author_name,
        content: an.content,
        created_at: an.created_at,
      })),
      exception_reasons: uniqueExceptionReasons,
    };
  });

  app.post('/', { preHandler: requireRoles('ticket_staff') }, async (request, reply) => {
    const { tourist_name, tourist_phone, scenic_spot, complaint_type, complaint_content, priority } = request.body as any;

    if (!tourist_name || !scenic_spot || !complaint_type || !complaint_content) {
      return reply.code(400).send({ error: '缺少必填字段' });
    }

    const complaint_no = generateComplaintNo();

    const result = db.prepare(
      `INSERT INTO complaints (complaint_no, tourist_name, tourist_phone, scenic_spot, complaint_type, complaint_content, status, priority, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending_verify', ?, ?)`
    ).run(complaint_no, tourist_name, tourist_phone || null, scenic_spot, complaint_type, complaint_content, priority || 'normal', request.user.id);

    const complaintId = result.lastInsertRowid as number;

    createProcessingRecord(complaintId, 'create', request.user.id, '创建投诉工单');
    createNotification(request.user.id, '工单创建成功', `投诉工单 ${complaint_no} 已创建`, 'success', complaintId);

    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(complaintId);
    return reply.code(201).send(complaint);
  });

  app.post('/:id/correct', { preHandler: requireRoles('ticket_staff') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { complaint_content, tourist_phone, version } = request.body as any;

    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as any;
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }
    if (complaint.status !== 'verify_failed') {
      return reply.code(400).send({ error: '只有审核未通过的工单才能补正' });
    }
    if (complaint.version !== version) {
      return reply.code(409).send({ error: '数据已被修改，请刷新后重试' });
    }

    const updates: string[] = [];
    const params: any[] = [];

    if (complaint_content) {
      updates.push('complaint_content = ?');
      params.push(complaint_content);
    }
    if (tourist_phone) {
      updates.push('tourist_phone = ?');
      params.push(tourist_phone);
    }

    updates.push("status = 'pending_verify'", 'version = version + 1', "updated_at = datetime('now', 'localtime')");
    params.push(id);

    db.prepare(`UPDATE complaints SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    createProcessingRecord(Number(id), 'correct', request.user.id, '补正工单');
    createNotification(complaint.created_by, '工单已补正', `投诉工单 ${complaint.complaint_no} 已补正`, 'info', Number(id));

    const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    return updated;
  });

  app.post('/:id/process', { preHandler: requireRoles('dispatcher') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { remark, evidence_complete, version } = request.body as any;

    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as any;
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }
    if (complaint.status !== 'pending_verify') {
      return reply.code(400).send({ error: '只有待审核的工单才能处理' });
    }
    if (complaint.version !== version) {
      return reply.code(409).send({ error: '数据已被修改，请刷新后重试' });
    }

    const newStatus = evidence_complete === false ? 'verify_failed' : 'pending_verify';

    db.prepare(
      `UPDATE complaints SET assigned_to = ?, status = ?, version = version + 1, updated_at = datetime('now', 'localtime') WHERE id = ?`
    ).run(request.user.id, newStatus, id);

    const actionType = evidence_complete === false ? 'review_fail' : 'process';
    createProcessingRecord(Number(id), actionType, request.user.id, remark || (evidence_complete === false ? '证据不足，退回补正' : '处理工单'));

    if (evidence_complete === false) {
      db.prepare(
        `INSERT INTO exception_reasons (complaint_id, reason_type, description) VALUES (?, 'missing_evidence', ?)`
      ).run(Number(id), '证据材料不完整');
      createNotification(complaint.created_by, '工单审核未通过', `投诉工单 ${complaint.complaint_no} 证据不足，需要补正`, 'warning', Number(id));
    } else {
      const managers = db.prepare("SELECT id FROM users WHERE role = 'manager'").all() as any[];
      for (const m of managers) {
        createNotification(m.id, '新工单待复核', `投诉工单 ${complaint.complaint_no} 已处理，待复核`, 'info', Number(id));
      }
    }

    const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    return updated;
  });

  app.post('/:id/review', { preHandler: requireRoles('manager') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { approved, remark, version } = request.body as any;

    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as any;
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }
    if (complaint.status !== 'pending_verify') {
      return reply.code(400).send({ error: '只有待审核的工单才能复核' });
    }
    if (!complaint.assigned_to) {
      return reply.code(400).send({ error: '工单尚未被处理人员处理' });
    }
    if (complaint.version !== version) {
      return reply.code(409).send({ error: '数据已被修改，请刷新后重试' });
    }

    const newStatus = approved ? 'verify_passed' : 'verify_failed';
    const actionType = approved ? 'review_pass' : 'review_fail';

    db.prepare(
      `UPDATE complaints SET status = ?, version = version + 1, updated_at = datetime('now', 'localtime') WHERE id = ?`
    ).run(newStatus, id);

    createProcessingRecord(Number(id), actionType, request.user.id, remark || (approved ? '复核通过' : '复核未通过'));

    if (approved) {
      createNotification(complaint.created_by, '工单审核通过', `投诉工单 ${complaint.complaint_no} 已审核通过`, 'success', Number(id));
      if (complaint.assigned_to) {
        createNotification(complaint.assigned_to, '工单审核通过', `投诉工单 ${complaint.complaint_no} 已审核通过`, 'success', Number(id));
      }
    } else {
      db.prepare(
        `INSERT INTO exception_reasons (complaint_id, reason_type, description) VALUES (?, 'overdue', ?)`
      ).run(Number(id), remark || '复核未通过');
      createNotification(complaint.created_by, '工单审核未通过', `投诉工单 ${complaint.complaint_no} 审核未通过`, 'warning', Number(id));
    }

    const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    return updated;
  });

  app.post('/:id/return', { preHandler: requireRoles('manager') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { remark, version } = request.body as any;

    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as any;
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }
    if (complaint.version !== version) {
      return reply.code(409).send({ error: '数据已被修改，请刷新后重试' });
    }

    db.prepare(
      `UPDATE complaints SET status = 'verify_failed', version = version + 1, updated_at = datetime('now', 'localtime') WHERE id = ?`
    ).run(id);

    createProcessingRecord(Number(id), 'return', request.user.id, remark || '退回工单');
    db.prepare(
      `INSERT INTO exception_reasons (complaint_id, reason_type, description) VALUES (?, 'return', ?)`
    ).run(Number(id), remark || '管理员退回工单');
    createNotification(complaint.created_by, '工单已退回', `投诉工单 ${complaint.complaint_no} 已被退回，请补正`, 'warning', Number(id));

    const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    return updated;
  });

  app.post('/:id/visit', { preHandler: requireRoles('manager') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { visit_result, remark, version } = request.body as any;

    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as any;
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }
    if (complaint.status !== 'verify_passed') {
      return reply.code(400).send({ error: '只有审核通过的工单才能进行闭环回访' });
    }
    if (complaint.version !== version) {
      return reply.code(409).send({ error: '数据已被修改，请刷新后重试' });
    }

    createProcessingRecord(Number(id), 'visit', request.user.id, remark || visit_result || '闭环回访完成');
    createNotification(complaint.created_by, '工单已闭环', `投诉工单 ${complaint.complaint_no} 闭环回访已完成`, 'success', Number(id));

    return { message: '闭环回访已记录' };
  });

  app.post('/:id/notes', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { content } = request.body as any;

    if (!content) {
      return reply.code(400).send({ error: '批注内容不能为空' });
    }

    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as any;
    if (!complaint) {
      return reply.code(404).send({ error: '投诉工单不存在' });
    }

    db.prepare(
      `INSERT INTO audit_notes (complaint_id, author_id, content) VALUES (?, ?, ?)`
    ).run(Number(id), request.user.id, content);

    return reply.code(201).send({ message: '批注已添加' });
  });
}
